-- 007 · Enemigos, control de combate y «Enseñar ahora»
--
-- · pages.kind: 'page' (normal) o 'enemy'. Las páginas de enemigo guardan en
--   pages.enemy sus datos de combate: { "hpMin": 20, "hpMax": 30, "notes": "…" }.
--   En Obsidian van en el frontmatter: tipo: enemigo · pv: 20-30 · combate: "…".
-- · encounters: combates que prepara el DM (solo los ve el DM).
-- · showings: lo que el DM enseña a los jugadores (imagen, texto o página).
--
-- Se puede ejecutar varias veces sin problema.

alter table pages add column if not exists kind text not null default 'page';
alter table pages add column if not exists enemy jsonb not null default '{}'::jsonb;
do $$ begin
  alter table pages add constraint pages_kind_check check (kind in ('page', 'enemy'));
exception when duplicate_object then null; end $$;
create index if not exists pages_campaign_kind_idx on pages (campaign_id, kind);

create table if not exists encounters (
  id          uuid primary key default gen_random_uuid(),
  campaign_id text not null references campaigns(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  combatants  jsonb not null default '[]'::jsonb,
  created_by  text references users(username) on delete set null on update cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists encounters_campaign_idx on encounters (campaign_id, updated_at desc);

create table if not exists showings (
  id          uuid primary key default gen_random_uuid(),
  campaign_id text not null references campaigns(id) on delete cascade,
  created_by  text references users(username) on delete set null on update cascade,
  kind        text not null check (kind in ('image', 'text', 'page')),
  title       text not null default '',
  body        text not null default '',
  image_path  text,
  page_slug   text,
  recipients  text[] not null default '{}',   -- vacío = todos los jugadores
  created_at  timestamptz not null default now()
);
create index if not exists showings_campaign_idx on showings (campaign_id, created_at desc);
-- Segundos que se ve en pantalla (null = hasta que el jugador lo cierre).
alter table showings add column if not exists duration_seconds integer
  check (duration_seconds is null or duration_seconds between 3 and 600);

alter table encounters enable row level security;
alter table showings enable row level security;
grant all on encounters, showings to service_role;
