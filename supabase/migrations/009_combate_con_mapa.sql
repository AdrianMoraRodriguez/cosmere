-- 009 · Combate y mapa, una sola cosa
--
-- Cada combate tiene exactamente un mapa (battle_maps.encounter_id único). Los
-- enemigos del combate son las fichas de su mapa: los PV viven en el combate y
-- la posición en la ficha.
--
-- Convierte lo que hubiera de la 007/008:
--   · un mapa sin combate → se le crea un combate con su nombre;
--   · un combate sin mapa → se le crea un mapa vacío (sin imagen);
--   · si un combate tenía varios mapas, el más reciente se queda con él y los
--     demás pasan a ser combates propios.
-- Se puede ejecutar varias veces sin problema.

-- Mapas que comparten combate: todos menos el más reciente se sueltan.
update battle_maps m set encounter_id = null
where encounter_id is not null
  and exists (
    select 1 from battle_maps o
    where o.encounter_id = m.encounter_id and (o.updated_at, o.id) > (m.updated_at, m.id)
  );

-- Mapas sin combate → combate nuevo.
do $$
declare r record; new_id uuid;
begin
  for r in select id, campaign_id, name from battle_maps where encounter_id is null loop
    insert into encounters (campaign_id, name) values (r.campaign_id, r.name) returning id into new_id;
    update battle_maps set encounter_id = new_id where id = r.id;
  end loop;
end $$;

-- Combates sin mapa → mapa vacío.
insert into battle_maps (campaign_id, name, encounter_id)
select e.campaign_id, e.name, e.id
from encounters e
where not exists (select 1 from battle_maps m where m.encounter_id = e.id);

-- Uno a uno, y al borrar el combate se borra su mapa.
create unique index if not exists battle_maps_encounter_unique on battle_maps (encounter_id);
alter table battle_maps drop constraint if exists battle_maps_encounter_id_fkey;
alter table battle_maps add constraint battle_maps_encounter_id_fkey
  foreign key (encounter_id) references encounters(id) on delete cascade;
alter table battle_maps alter column encounter_id set not null;
