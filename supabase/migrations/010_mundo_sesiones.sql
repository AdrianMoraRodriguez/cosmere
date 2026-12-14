-- 010 · Mapa del mundo y sesiones
--
-- · world_maps: mapas del mundo (Roshar, una ciudad…) que prepara el DM, con
--   quién puede verlos, la posición del grupo y la ruta que ha recorrido.
-- · world_pins: chinchetas del mapa, enlazadas (opcionalmente) a una página de
--   la wiki. Las ocultas solo las ve el DM hasta que las revela.
-- · game_sessions: sesiones de juego. Pasan por «votando fecha» → «fijada» →
--   «jugada» (o «cancelada»). Cada una tiene su resumen (diario) y notas del DM.
-- · session_slots / session_votes: fechas propuestas y lo que vota cada uno.
--
-- Se puede ejecutar varias veces sin problema.

create table if not exists world_maps (
  id            uuid primary key default gen_random_uuid(),
  campaign_id   text not null references campaigns(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  description   text,
  image_path    text,                                   -- ruta en Storage o enlace https
  visibility    text not null default 'dm' check (visibility in ('all', 'dm', 'players')),
  allowed_users text[] not null default '{}',
  party         jsonb,                                  -- {"x":0.5,"y":0.5,"visible":true} (fracciones de la imagen)
  route         jsonb not null default '[]'::jsonb,     -- [{"x":…,"y":…}, …]
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists world_maps_campaign_idx on world_maps (campaign_id, sort_order, created_at);

create table if not exists world_pins (
  id          uuid primary key default gen_random_uuid(),
  map_id      uuid not null references world_maps(id) on delete cascade,
  campaign_id text not null references campaigns(id) on delete cascade,
  x           double precision not null check (x between 0 and 1),
  y           double precision not null check (y between 0 and 1),
  label       text not null check (char_length(label) between 1 and 80),
  icon        text not null default '📍',
  color       text,
  page_slug   text,
  note        text,
  hidden      boolean not null default false,         -- solo lo ve el DM
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists world_pins_map_idx on world_pins (map_id);
create index if not exists world_pins_page_idx on world_pins (campaign_id, page_slug);

create table if not exists game_sessions (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  text not null references campaigns(id) on delete cascade,
  number       integer,
  title        text not null default '' check (char_length(title) <= 120),
  status       text not null default 'poll' check (status in ('poll', 'scheduled', 'done', 'cancelled')),
  scheduled_at timestamptz,
  duration_min integer check (duration_min between 15 and 1440),
  location     text,
  summary      text,                                    -- el diario: lo ven todos
  dm_notes     text,                                    -- solo el DM
  page_slugs   text[] not null default '{}',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists game_sessions_campaign_idx on game_sessions (campaign_id, scheduled_at);

create table if not exists session_slots (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references game_sessions(id) on delete cascade,
  starts_at  timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists session_slots_session_idx on session_slots (session_id, starts_at);

create table if not exists session_votes (
  slot_id    uuid not null references session_slots(id) on delete cascade,
  username   text not null references users(username) on delete cascade on update cascade,
  answer     text not null check (answer in ('yes', 'maybe', 'no')),
  updated_at timestamptz not null default now(),
  primary key (slot_id, username)
);

alter table world_maps enable row level security;
alter table world_pins enable row level security;
alter table game_sessions enable row level security;
alter table session_slots enable row level security;
alter table session_votes enable row level security;
grant all on world_maps, world_pins, game_sessions, session_slots, session_votes to service_role;
