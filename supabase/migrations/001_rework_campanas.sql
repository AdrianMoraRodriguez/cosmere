-- ════════════════════════════════════════════════════════════════════════════
-- Rework campañas: usuarios, campañas con rol por campaña, invitaciones,
-- wiki en base de datos, sincronización con Obsidian y cierre de accesos.
-- ════════════════════════════════════════════════════════════════════════════
-- Ejecutar UNA vez en Supabase → SQL Editor (se puede repetir sin romper nada).
--
-- Modelo de seguridad: TODAS las tablas tienen RLS activado y NINGUNA política.
-- La clave anónima (la que lleva el navegador) no puede leer ni escribir nada.
-- Solo las API routes de Next.js, con la service role key, acceden a los datos,
-- y son ellas las que comprueban quién eres y qué rol tienes en cada campaña.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Usuarios ───────────────────────────────────────────────────────────────
create table if not exists users (
  username       text primary key
                 check (char_length(username) between 2 and 24),
  password_hash  text not null,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- "Salva" y "salva" no pueden ser dos usuarios distintos.
create unique index if not exists users_username_lower_idx on users (lower(username));

-- ─── Campañas ───────────────────────────────────────────────────────────────
-- El id es texto ('archivo', 'mistborn', …): character_sheets.campaign ya guarda
-- ese mismo texto, así que las fichas existentes siguen funcionando.
-- icon_url: ruta pública ('/content/images/x.png') o 'storage:<ruta>' si el
-- icono se subió desde la web.
create table if not exists campaigns (
  id          text primary key
              check (id ~ '^[a-z0-9][a-z0-9-]{1,47}$'),
  name        text not null check (char_length(name) between 1 and 80),
  icon_url    text,
  created_by  text references users(username) on delete set null on update cascade,
  created_at  timestamptz not null default now()
);

insert into campaigns (id, name, icon_url) values
  ('archivo',  'Caminapiedras', '/content/images/archivo.jpg'),
  ('mistborn', 'Legado',        '/content/images/mistborn.png')
on conflict (id) do nothing;

-- ─── Miembros: el rol es POR CAMPAÑA ────────────────────────────────────────
create table if not exists campaign_members (
  campaign_id  text not null references campaigns(id) on delete cascade,
  username     text not null references users(username) on delete cascade on update cascade,
  role         text not null check (role in ('dm', 'player')),
  joined_at    timestamptz not null default now(),
  primary key (campaign_id, username)
);

create index if not exists campaign_members_username_idx on campaign_members (username);

-- ─── Invitaciones ───────────────────────────────────────────────────────────
-- max_uses null = ilimitadas · expires_at null = no caduca.
create table if not exists campaign_invites (
  code         text primary key,
  campaign_id  text not null references campaigns(id) on delete cascade,
  created_by   text references users(username) on delete set null on update cascade,
  role         text not null default 'player' check (role in ('dm', 'player')),
  max_uses     integer check (max_uses is null or max_uses > 0),
  uses         integer not null default 0 check (uses >= 0),
  expires_at   timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists campaign_invites_campaign_idx on campaign_invites (campaign_id);

-- Canjea una invitación de forma atómica (dos personas a la vez no pueden
-- pasarse del máximo de usos). Devuelve el id de la campaña.
-- Si el usuario ya era miembro, no gasta un uso.
create or replace function redeem_invite(p_code text, p_username text)
returns text
language plpgsql
as $$
declare
  v_invite campaign_invites%rowtype;
begin
  select * into v_invite from campaign_invites where code = p_code for update;

  if not found then
    raise exception 'INVITE_NOT_FOUND';
  end if;
  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    raise exception 'INVITE_EXPIRED';
  end if;

  if exists (
    select 1 from campaign_members
    where campaign_id = v_invite.campaign_id and username = p_username
  ) then
    return v_invite.campaign_id;
  end if;

  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
    raise exception 'INVITE_EXHAUSTED';
  end if;

  insert into campaign_members (campaign_id, username, role)
  values (v_invite.campaign_id, p_username, v_invite.role);

  update campaign_invites set uses = uses + 1 where code = p_code;

  return v_invite.campaign_id;
end;
$$;

-- Las funciones de "public" se pueden llamar por RPC con la clave anónima:
-- se quita ese permiso y solo puede usarla el servidor.
revoke all on function redeem_invite(text, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function redeem_invite(text, text) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function redeem_invite(text, text) to service_role';
  end if;
end;
$$;

-- ─── Vinculación con Telegram ───────────────────────────────────────────────
-- Antes cualquiera podía hacer "/register Salva" y recibir los mensajes de
-- Salva. Ahora el código se genera desde la web con la sesión iniciada.
create table if not exists telegram_link_codes (
  code        text primary key,
  username    text not null references users(username) on delete cascade on update cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);

-- ─── Páginas de la wiki ─────────────────────────────────────────────────────
-- content guarda el markdown COMPLETO, igual que en Obsidian: incluye las
-- secciones DM (<!-- DM … --> o <dm-section>…</dm-section>) y las imágenes
-- como ![[archivo.png]]. El servidor quita las secciones DM antes de mandar
-- la página a un jugador.
--
-- visibility:
--   'all'      → todos los miembros de la campaña
--   'dm'       → solo los DM (oculta para todos los jugadores)
--   'players'  → los DM y los jugadores listados en allowed_users
--
-- Sincronización con Obsidian:
--   source         'obsidian' si viene del vault, 'web' si se creó online
--   obsidian_hash  hash del archivo del vault en la última sincronización
--   synced_at      última sincronización desde Obsidian (informativo)
--   web_edited     true si se ha guardado desde la web después de sincronizar
--   Regla: si la nota cambió en el vault y web_edited es true, el script NO
--   sobrescribe la página: guarda la versión del vault en obsidian_pending_*
--   y marca conflict = true para que el DM elija. (Se usa un indicador y no
--   fechas porque el reloj de tu ordenador y el del servidor pueden diferir.)
create table if not exists pages (
  id                        uuid primary key default gen_random_uuid(),
  campaign_id               text not null references campaigns(id) on delete cascade,
  slug                      text not null check (char_length(slug) between 1 and 300),
  title                     text not null check (char_length(title) between 1 and 200),
  content                   text not null default '',
  visibility                text not null default 'all'
                            check (visibility in ('all', 'dm', 'players')),
  allowed_users             text[] not null default '{}',
  spoilers                  boolean not null default false,
  is_index                  boolean not null default false,
  is_subindex               boolean not null default false,
  source                    text not null default 'web'
                            check (source in ('obsidian', 'web')),
  obsidian_hash             text,
  synced_at                 timestamptz,
  web_edited                boolean not null default false,
  conflict                  boolean not null default false,
  obsidian_pending_content  text,
  obsidian_pending_meta     jsonb,
  obsidian_pending_hash     text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  updated_by                text references users(username) on delete set null on update cascade,
  unique (campaign_id, slug)
);

create index if not exists pages_campaign_idx on pages (campaign_id);
alter table pages add column if not exists web_edited boolean not null default false;

-- updated_at se actualiza solo cuando cambia algo visible de la página
-- (contenido, título, ruta o visibilidad), salvo que la sentencia lo fije a
-- mano (la sincronización y la resolución de conflictos lo hacen). Guardar
-- solo la versión pendiente de Obsidian no cuenta como edición.
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at is not distinct from old.updated_at
     and (new.content, new.title, new.slug, new.visibility, new.allowed_users,
          new.spoilers, new.is_index, new.is_subindex)
         is distinct from
         (old.content, old.title, old.slug, old.visibility, old.allowed_users,
          old.spoilers, old.is_index, old.is_subindex)
  then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists pages_set_updated_at on pages;
create trigger pages_set_updated_at
  before update on pages
  for each row execute function set_updated_at();

-- ─── Tablas antiguas: ahora pertenecen a una campaña ────────────────────────
do $$
declare
  r record;
begin
  -- Mensajes: todos los existentes eran de Caminapiedras.
  if to_regclass('public.dm_messages') is not null then
    alter table dm_messages add column if not exists campaign_id text
      references campaigns(id) on delete cascade;
    update dm_messages set campaign_id = 'archivo' where campaign_id is null;
    alter table dm_messages alter column campaign_id set not null;
    create index if not exists dm_messages_inbox_idx
      on dm_messages (campaign_id, recipient_username, read);
  end if;

  -- Notas: una por usuario y campaña (antes una por usuario).
  if to_regclass('public.campaign_notes') is not null then
    alter table campaign_notes add column if not exists campaign_id text
      references campaigns(id) on delete cascade;
    update campaign_notes set campaign_id = 'archivo' where campaign_id is null;
    alter table campaign_notes alter column campaign_id set not null;

    for r in
      select conname from pg_constraint
      where conrelid = 'public.campaign_notes'::regclass and contype = 'u'
    loop
      execute format('alter table campaign_notes drop constraint %I', r.conname);
    end loop;
    for r in
      select i.relname as idxname
      from pg_index x
      join pg_class i on i.oid = x.indexrelid
      where x.indrelid = 'public.campaign_notes'::regclass
        and x.indisunique and not x.indisprimary
        and i.relname <> 'campaign_notes_campaign_page_user_key'
    loop
      execute format('drop index %I', r.idxname);
    end loop;

    create unique index if not exists campaign_notes_campaign_page_user_key
      on campaign_notes (campaign_id, page_slug, username);
  end if;

  -- Fichas: la columna campaign ya existe; se enlaza con campaigns.
  -- NOT VALID: no falla si hubiera alguna ficha antigua con otra campaña.
  if to_regclass('public.character_sheets') is not null then
    if not exists (
      select 1 from pg_constraint where conname = 'character_sheets_campaign_fkey'
    ) then
      alter table character_sheets
        add constraint character_sheets_campaign_fkey
        foreign key (campaign) references campaigns(id) on delete cascade not valid;
    end if;
    create index if not exists character_sheets_campaign_user_idx
      on character_sheets (campaign, username);
  end if;
end;
$$;

-- ─── Renombrado: el usuario "DM" pasa a llamarse "Adri" ─────────────────────
do $$
begin
  if to_regclass('public.dm_messages') is not null then
    update dm_messages set sender_username = 'Adri' where sender_username = 'DM';
    update dm_messages set recipient_username = 'Adri' where recipient_username = 'DM';
  end if;
  if to_regclass('public.character_sheets') is not null then
    update character_sheets set username = 'Adri' where username = 'DM';
  end if;
  if to_regclass('public.campaign_notes') is not null then
    update campaign_notes set username = 'Adri' where username = 'DM';
  end if;
  if to_regclass('public.telegram_users') is not null then
    delete from telegram_users where username = 'DM';
  end if;
end;
$$;

-- ─── RLS: activado en todo y sin políticas ──────────────────────────────────
-- Borra también las políticas "Allow all" de las tablas antiguas.
do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'users', 'campaigns', 'campaign_members', 'campaign_invites',
    'telegram_link_codes', 'pages',
    'dm_messages', 'character_sheets', 'campaign_notes', 'telegram_users'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table %I enable row level security', t);
      for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
        execute format('drop policy %I on %I', p.policyname, t);
      end loop;
    end if;
  end loop;
end;
$$;

-- ─── Storage: imágenes de las campañas ──────────────────────────────────────
-- Bucket PRIVADO: las imágenes las sirve una API route que comprueba que
-- puedes ver alguna página que la use. Una imagen de una página solo-DM no
-- queda accesible aunque se conozca su nombre.
insert into storage.buckets (id, name, public)
values ('campaign-images', 'campaign-images', false)
on conflict (id) do nothing;
