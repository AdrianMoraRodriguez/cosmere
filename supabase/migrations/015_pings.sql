-- 015 · Combate: control de los pings de los jugadores
--
-- · battle_maps.pings: { mode, radius }
--     mode «on»     → señalan donde tocan (lo normal)
--     mode «off»    → no pueden señalar
--     mode «fuzzy»  → señalan, pero el ping cae en un punto al azar dentro de
--                     un radio (en casillas), para mecánicas de oscuridad,
--                     ceguera, niebla mágica…
--   Vacío = «on». El DM siempre puede señalar con precisión.
--
-- Se puede ejecutar varias veces sin problema.

alter table battle_maps add column if not exists pings jsonb;
