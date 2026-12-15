-- 017 · Fichas de D&D: conjuros con todos sus datos
--
-- Los conjuros de la plantilla de D&D 5e pasan de una tabla de 3 columnas
-- (conjuro, nivel, preparado) a tarjetas desplegables con escuela, tiempo de
-- lanzamiento, alcance, duración, componentes, salvación, concentración, ritual
-- y efecto.
--
-- Las campañas que usan el preset tal cual ya lo tienen sin hacer nada. Esto
-- actualiza las que tienen la plantilla editada, solo si su tabla «conjuros»
-- sigue siendo la original (no toca una que hayas cambiado a mano). Los
-- conjuros ya apuntados en las fichas se conservan.
-- Se puede ejecutar varias veces sin problema.

do $$
declare
  c record;
  tpl jsonb;
  si int;
  fi int;
  nuevo jsonb := '{"id":"conjuros","label":"Conjuros conocidos","type":"table","columns":[{"id":"nombre","label":"Conjuro","type":"text"},{"id":"nivel","label":"Nivel","type":"number","head":true},{"id":"escuela","label":"Escuela","type":"select","options":["Abjuración","Adivinación","Conjuración","Encantamiento","Evocación","Ilusión","Nigromancia","Transmutación"],"head":true},{"id":"preparado","label":"Preparado","type":"checkbox","head":true},{"id":"tiempo","label":"Tiempo de lanzamiento","type":"text"},{"id":"alcance","label":"Alcance","type":"text"},{"id":"duracion","label":"Duración","type":"text"},{"id":"componentes","label":"Componentes (V, S, M)","type":"text"},{"id":"salvacion","label":"Salvación / ataque","type":"text"},{"id":"concentracion","label":"Concentración","type":"checkbox"},{"id":"ritual","label":"Ritual","type":"checkbox"},{"id":"efecto","label":"Efecto","type":"longtext"}],"layout":"cards"}'::jsonb;
begin
  for c in select id, sheet_template from campaigns where sheet_template is not null loop
    tpl := c.sheet_template;
    for si in 0 .. coalesce(jsonb_array_length(tpl->'sections'), 0) - 1 loop
      for fi in 0 .. coalesce(jsonb_array_length(tpl->'sections'->si->'fields'), 0) - 1 loop
        if tpl->'sections'->si->'fields'->fi->>'id' = 'conjuros'
           and tpl->'sections'->si->'fields'->fi->>'type' = 'table'
           and (select array_agg(x->>'id' order by n) from jsonb_array_elements(tpl->'sections'->si->'fields'->fi->'columns') with ordinality as t(x, n))
               = array['nombre', 'nivel', 'preparado'] then
          tpl := jsonb_set(tpl, array['sections', si::text, 'fields', fi::text],
            nuevo || jsonb_build_object('label', tpl->'sections'->si->'fields'->fi->'label'));
        end if;
      end loop;
    end loop;
    if tpl is distinct from c.sheet_template then
      update campaigns set sheet_template = tpl where id = c.id;
    end if;
  end loop;
end $$;
