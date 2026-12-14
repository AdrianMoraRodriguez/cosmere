-- 013 · «Enseñar ahora» con tiempo: se ve una sola vez
--
-- Se apunta cuándo abre cada jugador lo enseñado y cuándo lo cierra. Si tiene
-- duración, cada jugador la tiene una vez, desde que lo abre: al cerrarlo o al
-- acabarse el tiempo ya no puede volver a verlo (ni desde la notificación).
--
-- Se puede ejecutar varias veces sin problema.

create table if not exists showing_views (
  showing_id uuid not null references showings(id) on delete cascade,
  username   text not null references users(username) on delete cascade on update cascade,
  opened_at  timestamptz not null default now(),
  closed_at  timestamptz,
  primary key (showing_id, username)
);

alter table showing_views enable row level security;
grant all on showing_views to service_role;
