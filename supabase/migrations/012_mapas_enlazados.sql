-- 012 · Mapas enlazados
--
-- Una chincheta del mapa del mundo puede llevar a otro mapa (Roshar →
-- Kholinar → el palacio…). Si se borra el mapa de destino, la chincheta se
-- queda, solo pierde el enlace.
--
-- Se puede ejecutar varias veces sin problema.

alter table world_pins add column if not exists target_map_id uuid references world_maps(id) on delete set null;
create index if not exists world_pins_target_idx on world_pins (target_map_id);
