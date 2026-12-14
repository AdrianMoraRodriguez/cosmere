-- 011 · Apariencia de las páginas índice
--
-- pages.appearance (jsonb, opcional):
--   {
--     "icon": { "type": "builtin" | "emoji" | "image", "value": "radiant" | "🔥", "path": "<Storage>", "tint": true },
--     "subtitle": "Facciones y grupos",   -- texto bajo el título en la portada
--     "section": "main" | "more"          -- «Páginas índice» o «Más» en el menú
--   }
-- Si no hay nada, se sigue eligiendo automáticamente por el título, como antes.
--
-- Se puede ejecutar varias veces sin problema.

alter table pages add column if not exists appearance jsonb;
