-- Línea temporal, contenido revelado, avisos (campanita) y notificaciones
-- en el móvil. Se puede ejecutar más de una vez.

-- ── Línea temporal ──────────────────────────────────────────────────────────
create table if not exists timeline_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id text not null references campaigns(id) on delete cascade,
  title text not null,
  -- Fecha libre tal cual se muestra ("1173, Primavera", "Hace 4.500 años"…).
  date_label text,
  -- Número para ordenar (por ejemplo, el año). Los eventos sin número van al final.
  sort_key double precision,
  era text,
  tags text[] not null default '{}',
  description text,
  image text,
  page_slugs text[] not null default '{}',
  visibility text not null default 'all' check (visibility in ('all', 'dm', 'players')),
  allowed_users text[] not null default '{}',
  revealed_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists timeline_events_campaign on timeline_events (campaign_id, sort_key);

-- ── Páginas reveladas desde la web ──────────────────────────────────────────
-- Si el DM revela una página que viene de Obsidian, la sincronización no la
-- vuelve a ocultar (se queda con la visibilidad más abierta de las dos).
alter table pages add column if not exists revealed_at timestamptz;

-- ── Avisos (campanita) ──────────────────────────────────────────────────────
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  campaign_id text references campaigns(id) on delete cascade,
  kind text not null,              -- 'message' | 'reveal'
  title text not null,
  body text,
  link text,
  -- Agrupa avisos de lo mismo (p. ej. una conversación): solo queda el último sin leer.
  ref text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on notifications (username, read, created_at desc);

-- ── Notificaciones en el móvil / navegador (Web Push) ───────────────────────
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  username text not null references users(username) on delete cascade on update cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on push_subscriptions (username);

-- ── Seguridad: igual que el resto, solo el servidor (service_role) entra ────
alter table timeline_events enable row level security;
alter table notifications enable row level security;
alter table push_subscriptions enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('timeline_events', 'notifications', 'push_subscriptions')
  loop
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;
