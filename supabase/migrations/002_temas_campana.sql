-- Temas creados por el DM para cada campaña. Se puede ejecutar más de una vez.
-- Es una lista: [{ id, name, bg, bg2, glow, glow2, accent, font, style, glass, imageDim, image? }]
alter table campaigns add column if not exists themes jsonb not null default '[]'::jsonb;

-- Por si llegaste a ejecutar la versión anterior de este archivo (un único tema por campaña).
alter table campaigns drop column if exists theme;

-- Los temas de siempre (Cosmere) pasan a ser temas de Caminapiedras.
-- Solo añade los que falten, así que se puede repetir.
update campaigns c
set themes = c.themes || coalesce((
  select jsonb_agg(t)
  from jsonb_array_elements($cosmere$
[
  {
    "id": "caminapiedras",
    "name": "Caminapiedras",
    "bg": "#1e3a8a",
    "glow": "#065f46",
    "bg2": "#581c87",
    "glow2": "#065f46",
    "accent": "#60a5fa",
    "accent2": "#93c5fd",
    "font": "sans",
    "style": "diagonal",
    "glass": "neutral",
    "imageDim": 0.6
  },
  {
    "id": "odium",
    "name": "Odium",
    "bg": "#6b0010",
    "glow": "#2a0040",
    "bg2": "#5a4a00",
    "glow2": "#2a0040",
    "accent": "#d8c41a",
    "accent2": "#f0d840",
    "logo": "#d8c41a",
    "font": "sans",
    "style": "diagonal",
    "glass": "neutral",
    "imageDim": 0.6
  },
  {
    "id": "honor",
    "name": "Honor",
    "bg": "#0d4a60",
    "glow": "#1a7a96",
    "bg2": "#5a4800",
    "glow2": "#1a7a96",
    "accent": "#2a9bbd",
    "accent2": "#c6e3e7",
    "font": "sans",
    "style": "diagonal",
    "glass": "neutral",
    "imageDim": 0.6
  },
  {
    "id": "cultivacion",
    "name": "Cultivación",
    "bg": "#2a3820",
    "glow": "#1a5a56",
    "bg2": "#4a2a18",
    "glow2": "#1a5a56",
    "accent": "#287f79",
    "accent2": "#3db5ae",
    "font": "sans",
    "style": "diagonal",
    "glass": "neutral",
    "imageDim": 0.6
  },
  {
    "id": "sangre-espectral",
    "name": "Sangre Espectral",
    "bg": "#3a0005",
    "glow": "#91040a",
    "bg2": "#4a4a4a",
    "glow2": "#91040a",
    "accent": "#c0202a",
    "accent2": "#e05060",
    "font": "sans",
    "style": "diagonal",
    "glass": "neutral",
    "imageDim": 0.6
  },
  {
    "id": "ojos-de-palah",
    "name": "Ojos de Palah",
    "bg": "#1e4020",
    "glow": "#4a7a4e",
    "bg2": "#6a5530",
    "glow2": "#4a7a4e",
    "accent": "#d0b774",
    "accent2": "#e8d090",
    "logo": "#659b69",
    "font": "sans",
    "style": "diagonal",
    "glass": "neutral",
    "imageDim": 0.6
  }
]

$cosmere$::jsonb) t
  where not exists (select 1 from jsonb_array_elements(c.themes) e where e->>'id' = t->>'id')
), '[]'::jsonb)
where c.id = 'archivo';
