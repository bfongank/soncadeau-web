-- Scores du jeu « La Tournée Son Cadeau » (ouvert depuis le cadeau 3D de l'accueil).
-- Chaque partie terminée est enregistrée par la fonction serveur `game-score` :
-- un client connecté joue sous son nom, un visiteur sous un nom tiré au hasard.
create table public.game_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  player_name text not null,
  location text not null default '',
  score integer not null check (score >= 0),
  delivered integer not null default 0 check (delivered >= 0),
  level integer not null default 1,
  created_at timestamptz not null default now()
);
create index game_scores_score_idx on public.game_scores (score desc);

-- Lecture réservée aux administrateurs ; l'écriture ne passe que par le serveur
grant select, delete on public.game_scores to authenticated;
grant all on public.game_scores to service_role;
alter table public.game_scores enable row level security;
create policy "scores du jeu : lecture et suppression par les admins" on public.game_scores
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
