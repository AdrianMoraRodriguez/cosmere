-- 014 · Combate: movimiento y niebla nueva (visión, paredes, luces)
--
-- · map_tokens.movement: cuánto se mueve la ficha por acción (en la unidad de
--   la cuadrícula: metros, pies…). La regla lo usa para decir cuántas acciones
--   hacen falta.
-- · campaign_members.movement: el movimiento de cada PJ, para que su ficha lo
--   traiga puesto en todos los combates.
-- · map_tokens.light: luz que lleva la ficha (antorcha, linterna…).
-- · battle_maps.walls / lights: paredes y puertas que bloquean la visión, y luces
--   fijas del mapa.
-- · battle_maps.explored: lo que ya se ha visto (se ve en penumbra).
-- · battle_maps.size: tamaño de la imagen, para calcular la visión.
--
-- La niebla vieja (zonas rectangulares descubiertas) se convierte sola en
-- formas de «revelar» al cargarla: no hace falta tocar los datos.
--
-- Se puede ejecutar varias veces sin problema.

alter table map_tokens add column if not exists movement numeric check (movement is null or (movement >= 0 and movement <= 10000));
alter table map_tokens add column if not exists light jsonb;
alter table campaign_members add column if not exists movement numeric check (movement is null or (movement >= 0 and movement <= 10000));

alter table battle_maps add column if not exists walls jsonb not null default '[]'::jsonb;
alter table battle_maps add column if not exists lights jsonb not null default '[]'::jsonb;
alter table battle_maps add column if not exists explored jsonb;
alter table battle_maps add column if not exists size jsonb;
