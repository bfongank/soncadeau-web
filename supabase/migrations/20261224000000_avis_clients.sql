-- Avis clients affichés sur la page d'accueil (quatre tirés au hasard).
-- Ils se gèrent dans Administration > Avis : saisie à la main ou import depuis
-- la page Facebook.
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text not null default '',
  comment text not null,
  photo_url text not null default '',
  source text not null default 'facebook',
  -- Identifiant de l'avis chez Facebook : évite les doublons à l'import
  external_id text unique,
  published boolean not null default true,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

grant select on public.reviews to anon, authenticated;
grant insert, update, delete on public.reviews to authenticated;
grant all on public.reviews to service_role;

alter table public.reviews enable row level security;
create policy "avis : lecture publique des avis publiés" on public.reviews
  for select using (published or public.is_admin());
create policy "avis : gestion par les admins" on public.reviews
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Avis déjà présents sur le site
insert into public.reviews (name, location, comment, photo_url, external_id) values
('Jessy Tinanga', 'Paris, France', 'Expérience incroyable 😍 ! Vous êtes superbes ! Vous avez fait tout ce que je voulais dans les moindres détails. Professionnels, disponibles, et à l''écoute de mes besoins. Je suis très heureuse de vous avoir fait confiance et je ne le regrette pas.', 'https://cdn.website-editor.net/dced8da0f897401f8b56afdccef143ab/dms3rep/multi/28059475_1691928197530076_2838968451251281703_n.jpg', 'site-1'),
('Nelly Wandji', 'Douala, Cameroun', 'Je suis émerveillée par la qualité d''exécution et le professionnalisme avec lequel ma prestation a été réalisée. Merci beaucoup Son Cadeau !', 'https://cdn.website-editor.net/dced8da0f897401f8b56afdccef143ab/dms3rep/multi/26685876_10204342617242395_7261026629083803201_o.jpg', 'site-2'),
('Bertrand Motchoffo', 'Seattle, USA', 'Promptitude et patience combinées ! Rapides dans l''exécution avec effet garanti, et patients dans l''écoute des désirs du client. J''ai fait appel à SonCadeau à 3 reprises déjà, et à chaque fois, c''est une nouvelle expérience innovante malgré les délais courts.', 'https://cdn.website-editor.net/dced8da0f897401f8b56afdccef143ab/dms3rep/multi/40406238_1810014545720734_1840733102284996608_n.jpg', 'site-3'),
('Jores de BA', 'Pointe-Noire, Congo', 'Client satisfait par l''enthousiasme et le sérieux des acteurs du projet, par leurs remarques, conseils et assistance. Chaque cadeau a atteint son objectif.', 'https://cdn.website-editor.net/dced8da0f897401f8b56afdccef143ab/dms3rep/multi/24273887_1965839163432286_2192640463953490974_o.jpg', 'site-4')
on conflict (external_id) do nothing;
