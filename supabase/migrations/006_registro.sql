-- Registro abierto: límite de intentos (registro y login) por IP.
-- La IP se guarda cifrada (hash), nunca en claro. Se puede ejecutar más de una vez.

create table if not exists auth_attempts (
  id bigint generated always as identity primary key,
  key text not null,          -- hash de la IP (y del usuario, en el login)
  kind text not null,         -- 'register' | 'login_fail'
  created_at timestamptz not null default now()
);
create index if not exists auth_attempts_lookup on auth_attempts (kind, key, created_at desc);

alter table auth_attempts enable row level security;
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'auth_attempts'
  loop
    execute format('drop policy %I on auth_attempts', r.policyname);
  end loop;
end $$;
