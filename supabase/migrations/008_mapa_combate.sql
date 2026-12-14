-- 008 · Mapa de combate en tiempo real
--
-- · battle_maps: mapas que prepara el DM (imagen, cuadrícula, niebla de guerra
--   y el combate del que salen los enemigos).
-- · map_tokens: fichas del mapa (PJ, enemigos y fichas sueltas). Una fila por
--   ficha para que dos personas puedan mover la suya a la vez sin pisarse.
-- · campaigns.active_map_id: el mapa del combate en curso (null = no hay
--   combate). Mientras hay uno, los jugadores ven la pestaña «Mapa».
-- · campaigns.realtime_key: parte secreta del nombre del canal de Supabase
--   Realtime de la campaña (solo se da a sus miembros).
--
-- Se puede ejecutar varias veces sin problema.

create table if not exists battle_maps (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  text not null references campaigns(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 120),
  image_path   text,                                   -- ruta en Storage o enlace https
  grid         jsonb not null default '{"enabled": false, "size": 70, "offsetX": 0, "offsetY": 0, "unit": 1.5, "unitLabel": "m"}'::jsonb,
  fog          jsonb not null default '{"enabled": false, "revealed": []}'::jsonb,
  encounter_id uuid references encounters(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists battle_maps_campaign_idx on battle_maps (campaign_id, updated_at desc);

create table if not exists map_tokens (
  id           uuid primary key default gen_random_uuid(),
  map_id       uuid not null references battle_maps(id) on delete cascade,
  kind         text not null check (kind in ('pc', 'enemy', 'npc')),
  label        text not null default '',
  color        text,
  image        text,                                   -- URL que se pinta en la ficha
  owner        text references users(username) on delete cascade on update cascade,
  combatant_id text,                                   -- id dentro del combate (enemigos)
  x            double precision not null default 0,
  y            double precision not null default 0,
  size         double precision not null default 1 check (size between 0.25 and 10),
  hidden       boolean not null default false,         -- solo la ve el DM
  defeated     boolean not null default false,
  updated_at   timestamptz not null default now()
);
create index if not exists map_tokens_map_idx on map_tokens (map_id);

alter table campaigns add column if not exists active_map_id uuid references battle_maps(id) on delete set null;
alter table campaigns add column if not exists realtime_key text;
update campaigns set realtime_key = replace(gen_random_uuid()::text, '-', '') where realtime_key is null;

alter table battle_maps enable row level security;
alter table map_tokens enable row level security;
grant all on battle_maps, map_tokens to service_role;
