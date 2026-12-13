-- Tablas aleatorias del DM y páginas favoritas. Se puede ejecutar más de una vez.

create table if not exists random_tables (
  id uuid primary key default gen_random_uuid(),
  campaign_id text not null references campaigns(id) on delete cascade,
  name text not null,
  description text,
  -- 'dm': solo el DM la ve y tira; 'all': todos los miembros.
  visibility text not null default 'dm' check (visibility in ('dm', 'all')),
  -- [{ "text": "Un mercader perdido", "weight": 1 }, …]
  entries jsonb not null default '[]'::jsonb,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists random_tables_campaign on random_tables (campaign_id, name);

create table if not exists favorites (
  username text not null,
  campaign_id text not null references campaigns(id) on delete cascade,
  slug text not null,
  created_at timestamptz not null default now(),
  primary key (username, campaign_id, slug)
);

alter table random_tables enable row level security;
alter table favorites enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('random_tables', 'favorites')
  loop
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;
