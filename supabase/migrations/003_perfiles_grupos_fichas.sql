-- Fotos de perfil, perfiles por campaña, personaje del DM, grupos de
-- mensajes y fichas configurables. Se puede ejecutar más de una vez.

-- ── Foto de perfil ──────────────────────────────────────────────────────────
alter table users add column if not exists avatar_path text;

-- ── Perfil de cada persona en cada campaña ──────────────────────────────────
alter table campaign_members add column if not exists bio text;
alter table campaign_members add column if not exists main_sheet_id uuid;
-- Personaje que representa al DM en la campaña (Padre Tormenta, Hoid…).
alter table campaign_members add column if not exists persona_name text;
alter table campaign_members add column if not exists persona_bio text;
alter table campaign_members add column if not exists persona_image text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'campaign_members_main_sheet_fkey') then
    alter table campaign_members
      add constraint campaign_members_main_sheet_fkey
      foreign key (main_sheet_id) references character_sheets(id) on delete set null;
  end if;
end $$;

-- ── Fichas configurables ────────────────────────────────────────────────────
-- Plantilla de ficha de cada campaña. Si sheet_template es null se usa el
-- preset de sheet_preset tal cual (ver lib/sheetTemplates.js).
alter table campaigns add column if not exists sheet_preset text not null default 'basica';
alter table campaigns add column if not exists sheet_template jsonb;
update campaigns set sheet_preset = 'cosmere'
  where id in ('archivo', 'mistborn') and sheet_preset = 'basica' and sheet_template is null;

-- Los valores de cada ficha van en "data" ({ idDelCampo: valor }).
alter table character_sheets add column if not exists data jsonb not null default '{}'::jsonb;

-- Pasa las fichas antiguas (columnas fijas del Cosmere RPG) a "data".
-- Las columnas antiguas se quedan como copia de seguridad.
update character_sheets set data = jsonb_strip_nulls(jsonb_build_object(
  'nivel', nivel,
  'caminos', caminos,
  'ascendencia', ascendencia,
  'fuerza', fuerza, 'velocidad', velocidad,
  'intelecto', intelecto, 'voluntad', voluntad,
  'discernimiento', discernimiento, 'presencia', presencia,
  'defensa_fisica', defensa_fisica, 'defensa_cognitiva', defensa_cognitiva, 'defensa_espiritual', defensa_espiritual,
  'salud', jsonb_build_object('current', coalesce(salud_actual, 0), 'max', coalesce(salud_maxima, 0)),
  'concentracion', jsonb_build_object('current', coalesce(concentracion_actual, 0), 'max', coalesce(concentracion_maxima, 0)),
  'investidura', jsonb_build_object('current', coalesce(investidura_actual, 0), 'max', coalesce(investidura_maxima, 0)),
  'desvio', desvio,
  'currency', currency,
  'habilidades', habilidades,
  'potencias', potencias,
  'talentos', talentos,
  'armas', armas,
  'pericias', pericias,
  'metas', metas,
  'aspecto_personaje', aspecto_personaje,
  'notas', notas,
  'conexiones', conexiones
))
where data = '{}'::jsonb;

-- Cambia solo los campos que llegan (de forma atómica: dos cambios a la vez
-- en la misma ficha no se pisan).
create or replace function merge_sheet_data(p_id uuid, p_patch jsonb)
returns jsonb
language sql
as $$
  update character_sheets
     set data = coalesce(data, '{}'::jsonb) || p_patch, updated_at = now()
   where id = p_id
  returning data;
$$;

-- ── Conversaciones (privadas y de grupo) ────────────────────────────────────
create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  campaign_id text not null references campaigns(id) on delete cascade,
  is_group boolean not null default false,
  title text,
  -- En las privadas, "usuarioA|usuarioB" en minúsculas y ordenado: así solo
  -- hay una conversación por pareja y campaña.
  pair_key text,
  created_by text,
  created_at timestamptz not null default now()
);
create unique index if not exists conversations_pair_key
  on conversations (campaign_id, pair_key) where pair_key is not null;

create table if not exists conversation_members (
  conversation_id uuid not null references conversations(id) on delete cascade,
  username text not null,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, username)
);
create index if not exists conversation_members_user on conversation_members (username);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_username text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_time on messages (conversation_id, created_at);

-- Pasa los mensajes antiguos (dm_messages) a conversaciones privadas.
-- Solo se hace una vez: si ya hay conversaciones, no toca nada.
-- La tabla dm_messages se queda como copia de seguridad.
do $$
begin
  if to_regclass('public.dm_messages') is null or exists (select 1 from conversations) then
    return;
  end if;

  create temporary table pairs on commit drop as
  select distinct
    campaign_id,
    least(sender_username, recipient_username) as a,
    greatest(sender_username, recipient_username) as b
  from dm_messages
  where sender_username <> recipient_username;

  alter table pairs add column conv_id uuid default gen_random_uuid();

  insert into conversations (id, campaign_id, is_group, pair_key, created_by, created_at)
  select p.conv_id, p.campaign_id, false,
         lower(least(p.a, p.b)) || '|' || lower(greatest(p.a, p.b)),
         p.a,
         (select min(m.created_at) from dm_messages m
           where m.campaign_id = p.campaign_id
             and least(m.sender_username, m.recipient_username) = p.a
             and greatest(m.sender_username, m.recipient_username) = p.b)
  from pairs p
  on conflict do nothing;

  insert into conversation_members (conversation_id, username, last_read_at)
  select p.conv_id, u.username,
         -- Leído hasta el último mensaje recibido que estaba marcado como leído.
         coalesce(
           (select max(m.created_at) from dm_messages m
             where m.campaign_id = p.campaign_id and m.recipient_username = u.username and m.read
               and m.sender_username = case when u.username = p.a then p.b else p.a end),
           'epoch'::timestamptz
         )
  from pairs p
  cross join lateral (values (p.a), (p.b)) as u(username)
  on conflict do nothing;

  insert into messages (conversation_id, sender_username, body, created_at)
  select p.conv_id, m.sender_username, m.message, m.created_at
  from dm_messages m
  join pairs p
    on p.campaign_id = m.campaign_id
   and p.a = least(m.sender_username, m.recipient_username)
   and p.b = greatest(m.sender_username, m.recipient_username)
  where m.sender_username <> m.recipient_username;
end $$;

-- Resumen de tus conversaciones en una campaña (con mensajes sin leer).
create or replace function conversation_summaries(p_campaign text, p_username text)
returns table (
  id uuid, is_group boolean, title text, members text[],
  last_body text, last_sender text, last_time timestamptz, unread bigint
)
language sql stable
as $$
  select c.id, c.is_group, c.title,
         (select array_agg(cm2.username order by cm2.username)
            from conversation_members cm2 where cm2.conversation_id = c.id),
         lm.body, lm.sender_username, coalesce(lm.created_at, c.created_at),
         (select count(*) from messages m
           where m.conversation_id = c.id and m.sender_username <> p_username and m.created_at > cm.last_read_at)
  from conversations c
  join conversation_members cm on cm.conversation_id = c.id and cm.username = p_username
  left join lateral (
    select m.body, m.sender_username, m.created_at
    from messages m where m.conversation_id = c.id
    order by m.created_at desc limit 1
  ) lm on true
  where c.campaign_id = p_campaign
  order by coalesce(lm.created_at, c.created_at) desc;
$$;

-- Mensajes sin leer por campaña (para la pantalla de campañas).
create or replace function unread_by_campaign(p_username text)
returns table (campaign_id text, unread bigint)
language sql stable
as $$
  select c.campaign_id, count(m.id)
  from conversation_members cm
  join conversations c on c.id = cm.conversation_id
  join messages m on m.conversation_id = c.id
   and m.sender_username <> p_username
   and m.created_at > cm.last_read_at
  where cm.username = p_username
  group by c.campaign_id;
$$;

-- ── Seguridad: igual que el resto, solo el servidor (service_role) entra ────
alter table conversations enable row level security;
alter table conversation_members enable row level security;
alter table messages enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('conversations', 'conversation_members', 'messages')
  loop
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

revoke all on function conversation_summaries(text, text) from public;
revoke all on function unread_by_campaign(text) from public;
revoke all on function merge_sheet_data(uuid, jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function conversation_summaries(text, text) from anon, authenticated;
    revoke all on function unread_by_campaign(text) from anon, authenticated;
    revoke all on function merge_sheet_data(uuid, jsonb) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function conversation_summaries(text, text) to service_role;
    grant execute on function unread_by_campaign(text) to service_role;
    grant execute on function merge_sheet_data(uuid, jsonb) to service_role;
  end if;
end $$;
