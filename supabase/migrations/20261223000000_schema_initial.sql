-- Son Cadeau : schéma initial (remplace la Realtime Database de Firebase).
-- À appliquer avec `supabase db push`, ou à coller dans l'éditeur SQL de Supabase.
--
-- Principe de sécurité : chaque table est protégée par des règles (RLS).
-- Un client ne lit que ses propres données ; il ne peut ni créer une commande
-- ni la passer à « Payé » : ces écritures sont faites par les fonctions
-- serveur (netlify/functions) avec la clé secrète, qui ignore les règles.

-- ---------------------------------------------------------------------------
-- Profils (un par compte auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  name text not null default '',
  surname text not null default '',
  birthday text not null default '',
  country text not null default '',
  street text not null default '',
  town text not null default '',
  zip_code text not null default '',
  mobile_number text not null default '',
  role text not null default 'client' check (role in ('client', 'admin')),
  legacy_uid text unique, -- identifiant du compte dans l'ancien projet Firebase
  created_at timestamptz not null default now()
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

-- Crée le profil à l'inscription (e-mail ou Google). Le rôle n'est jamais lu
-- dans les données fournies par l'utilisateur.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  full_name text := trim(coalesce(meta ->> 'full_name', meta ->> 'name', ''));
begin
  insert into public.profiles (id, email, name, surname, birthday, country, street, town, zip_code, mobile_number)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(meta ->> 'first_name', ''), split_part(full_name, ' ', 1), ''),
    coalesce(nullif(meta ->> 'surname', ''), nullif(trim(substr(full_name, length(split_part(full_name, ' ', 1)) + 1)), ''), ''),
    coalesce(meta ->> 'birthday', ''),
    coalesce(meta ->> 'country', ''),
    coalesce(meta ->> 'street', ''),
    coalesce(meta ->> 'town', ''),
    coalesce(meta ->> 'zip_code', ''),
    coalesce(meta ->> 'mobile_number', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Seul un administrateur (ou le serveur) peut changer un rôle.
create function public.protect_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    new.role := old.role;
    new.id := old.id;
    new.legacy_uid := old.legacy_uid;
  end if;
  return new;
end;
$$;

create trigger protect_profile before update on public.profiles
for each row execute function public.protect_profile();

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.categories (
  id bigint generated always as identity primary key,
  category text not null unique,
  title text not null default '',
  pic_url text not null default '',
  position integer not null default 0
);

create table public.countries (
  id bigint generated always as identity primary key,
  country text not null unique,
  url text not null default '',
  position integer not null default 0
);

create table public.products (
  id text primary key default gen_random_uuid()::text, -- les anciens identifiants Firebase sont conservés
  name text not null,
  description text not null default '',
  price integer not null check (price >= 0), -- en francs CFA
  image text not null default '',
  images jsonb not null default '[]'::jsonb,
  video text not null default '',
  country text not null default '',
  category text not null default '',
  starred boolean not null default false,
  favorite boolean not null default false,
  has_date boolean not null default false,
  has_photo boolean not null default false,
  has_size boolean not null default false,
  has_text boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Panier et liste de souhaits
-- ---------------------------------------------------------------------------
create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  quantity integer not null default 1 check (quantity between 1 and 99),
  size text,
  custom_text text,
  custom_date text,
  custom_photo text,
  created_at timestamptz not null default now()
);
create index cart_items_user_idx on public.cart_items (user_id);

create table public.wishlist_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ---------------------------------------------------------------------------
-- Commandes
-- ---------------------------------------------------------------------------
create sequence public.order_number_seq;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint not null unique default nextval('public.order_number_seq'),
  user_id uuid references auth.users (id) on delete set null,
  customer_email text not null default '',
  status text not null default 'En attente de paiement',
  order_date timestamptz not null default now(),
  items jsonb not null default '[]'::jsonb, -- articles figés au moment de la commande
  total integer not null,
  delivery_fee integer not null default 0,
  delivery_type text not null default '',
  delivery_date text not null default '',
  delivery_country text not null default '',
  delivery_name text not null default '',
  delivery_phone text not null default '',
  delivery_street text not null default '',
  delivery_town text not null default '',
  billing_name text not null default '',
  billing_country text not null default '',
  billing_street text not null default '',
  billing_town text not null default '',
  billing_phone text not null default '',
  payment_method text,
  payment_country text,
  payment_country_code text,
  payment_status text not null default 'En attente',
  payment_transaction text,
  payment_amount numeric,
  payment_currency text,
  payment_note text,
  payment_phone text,
  paid_at timestamptz,
  legacy_id text unique -- identifiant de la commande dans l'ancien projet Firebase
);
create index orders_user_idx on public.orders (user_id, order_date desc);

-- Un client ne peut modifier que la date de livraison, et seulement tant que
-- la commande n'est pas partie. Tout le reste est réservé aux administrateurs
-- et au serveur.
create function public.protect_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or public.is_admin() then
    return new;
  end if;
  if old.status not in ('En attente de paiement', 'En traitement')
     or (to_jsonb(new) - 'delivery_date') is distinct from (to_jsonb(old) - 'delivery_date') then
    raise exception 'Modification non autorisée sur cette commande' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger protect_order before update on public.orders
for each row execute function public.protect_order();

-- ---------------------------------------------------------------------------
-- Paiements (écrits par le serveur uniquement)
-- ---------------------------------------------------------------------------
create table public.payments (
  order_id uuid primary key references public.orders (id) on delete cascade,
  user_id uuid,
  method text not null,
  amount numeric not null,
  currency text not null,
  status text not null default 'pending',
  ref text, -- notre référence (Notch Pay) ou le code Interac
  gateway_ref text, -- référence chez le prestataire
  interac_code text unique, -- code SC-XXXXXX attribué à la commande
  interac_amount numeric,
  interac_active boolean not null default false, -- un virement est attendu
  interac_created_at timestamptz,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index payments_ref_idx on public.payments (ref);
create index payments_gateway_ref_idx on public.payments (gateway_ref);

-- Courriels reçus dans la boîte des virements Interac
create table public.interac_inbox (
  id text primary key, -- empreinte du Message-ID : un courriel n'est traité qu'une fois
  status text not null default 'processing', -- processing | review | matched | ignored | dismissed
  kind text, -- suspect | unrecognized | payment
  received_at timestamptz,
  processed_at timestamptz not null default now(),
  from_address text not null default '',
  subject text not null default '',
  excerpt text not null default '',
  reason text,
  amount numeric,
  sender_name text,
  message text,
  interac_ref text,
  order_id uuid references public.orders (id) on delete set null,
  match text,
  suggestions jsonb not null default '[]'::jsonb,
  auth jsonb,
  handled_by text,
  handled_at timestamptz
);

-- Un virement (numéro de référence Interac) ne compte qu'une fois
create table public.interac_deposits (
  interac_ref text primary key,
  inbox_id text,
  created_at timestamptz not null default now()
);

-- État de la relève de la boîte courriel (une seule ligne)
create table public.interac_state (
  id integer primary key default 1 check (id = 1),
  uid_validity text,
  last_uid bigint,
  last_run_at timestamptz,
  last_error text,
  last_error_at timestamptz
);
insert into public.interac_state (id) values (1);

-- ---------------------------------------------------------------------------
-- Droits et règles d'accès
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select on public.categories, public.countries, public.products to anon, authenticated;
grant insert, update, delete on public.categories, public.countries, public.products to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.cart_items, public.wishlist_items to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.payments, public.interac_inbox, public.interac_state to authenticated;
revoke all on public.interac_deposits from anon, authenticated;
revoke execute on function public.handle_new_user(), public.protect_profile(), public.protect_order() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.countries enable row level security;
alter table public.products enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.interac_inbox enable row level security;
alter table public.interac_deposits enable row level security;
alter table public.interac_state enable row level security;

create policy "profil : lecture par soi-même ou un admin" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "profil : modification par soi-même ou un admin" on public.profiles
  for update to authenticated using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

create policy "catégories : lecture publique" on public.categories for select using (true);
create policy "catégories : gestion par les admins" on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "pays : lecture publique" on public.countries for select using (true);
create policy "pays : gestion par les admins" on public.countries
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "produits : lecture publique" on public.products for select using (true);
create policy "produits : gestion par les admins" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "panier : chacun le sien" on public.cart_items
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "souhaits : chacun les siens" on public.wishlist_items
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "souhaits : lecture par les admins" on public.wishlist_items
  for select to authenticated using (public.is_admin());

create policy "commandes : lecture par le client ou un admin" on public.orders
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "commandes : modification encadrée (voir protect_order)" on public.orders
  for update to authenticated using (user_id = (select auth.uid()) or public.is_admin())
  with check (user_id = (select auth.uid()) or public.is_admin());

create policy "paiements : lecture par les admins" on public.payments
  for select to authenticated using (public.is_admin());
create policy "courriels Interac : lecture par les admins" on public.interac_inbox
  for select to authenticated using (public.is_admin());
create policy "relève Interac : lecture par les admins" on public.interac_state
  for select to authenticated using (public.is_admin());

-- Utilisée par le script de migration : les nouvelles commandes reprennent la
-- numérotation après la dernière commande importée.
create function public.set_order_number_floor(floor bigint) returns void
language sql security definer set search_path = '' as $$
  select setval('public.order_number_seq', greatest(floor, (select last_value from public.order_number_seq)), true);
$$;
revoke execute on function public.set_order_number_floor(bigint) from public, anon, authenticated;
grant execute on function public.set_order_number_floor(bigint) to service_role;
