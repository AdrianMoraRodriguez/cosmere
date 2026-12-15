-- 016 · Menú lateral: sección de las páginas índice
--
-- Antes, una página índice iba a «Páginas índice» solo si su nombre contenía
-- ciertas palabras (asociaciones, personajes, historia, potencias, caminos,
-- información) y si no, a «Más». Ahora todas van a «Páginas índice» salvo que
-- el DM elija «Más» en su apariencia.
--
-- Para que el menú de Caminapiedras se quede como estaba, las que antes caían
-- solas en «Más» (Archivo, Enemigos, Party Principal…) se marcan como «Más».
-- Se puede ejecutar varias veces sin problema.

update pages
set appearance = coalesce(appearance, '{}'::jsonb) || '{"section": "more"}'::jsonb
where campaign_id = 'archivo'
  and is_index
  and coalesce(appearance->>'section', '') = ''
  and lower(title || ' ' || slug) !~ '(asociaciones|personajes|historia|potencias|caminos|informaci)';
