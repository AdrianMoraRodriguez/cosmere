// Plantillas de ficha de personaje.
//
// Cada campaña tiene una plantilla: secciones con campos. Los valores de cada
// ficha se guardan en character_sheets.data como { idDelCampo: valor }.
// Lo usan el servidor (validar) y el navegador (pintar la ficha y el editor).
//
// Tipos de campo:
//   text, textarea, number, checkbox
//   resource  → { current, max } (vida, cordura…)
//   dots      → número de 0 a `max` pintado como círculos (esperanza…)
//   select    → una de `options`
//   table     → filas con `columns` (habilidades, armas, inventario…);
//               `defaultRows` rellena las filas iniciales y `fixedRows` impide
//               añadir o quitar filas (solo se rellenan). Con `layout: 'cards'`
//               cada fila es una tarjeta desplegable (conjuros, rasgos…): en la
//               cabecera va la primera columna y las marcadas con `head`.
// Opciones de cualquier campo:
//   dmOnly  → solo el DM puede cambiarlo
//   quick   → se cambia al momento, sin entrar en modo edición (vida actual…)
//   summary → se muestra en la tarjeta de la lista de fichas

export const FIELD_TYPES = {
  text: 'Texto corto',
  textarea: 'Texto largo',
  number: 'Número',
  resource: 'Barra (actual / máximo)',
  dots: 'Puntos (círculos)',
  checkbox: 'Casilla',
  select: 'Desplegable',
  table: 'Tabla / lista',
};

export const COLUMN_TYPES = {
  text: 'Texto',
  longtext: 'Texto largo',
  number: 'Número',
  checkbox: 'Casilla',
  select: 'Desplegable',
};

// ── Ayudantes para escribir los presets ─────────────────────────────────────

const f = (id, label, type = 'number', extra = {}) => ({ id, label, type, ...extra });
const rows = (col, names, extra = {}) => names.map(n => (typeof n === 'string' ? { [col]: n, ...extra } : { ...n }));
const table = (id, label, columns, extra = {}) => ({ id, label, type: 'table', columns, ...extra });
const col = (id, label, type = 'text', extra = {}) => ({ id, label, type, ...extra });

// ── Presets ─────────────────────────────────────────────────────────────────

const COSMERE_SKILLS = [
  ['Agilidad', 'VEL'], ['Armamento Ligero', 'VEL'], ['Armamento Pesado', 'FUE'], ['Atletismo', 'VEL'], ['Hurto', 'VEL'], ['Sigilo', 'VEL'],
  ['Deducción', 'INT'], ['Disciplina', 'VOL'], ['Intimidación', 'VOL'], ['Manufactura', 'INT'], ['Medicina', 'INT'], ['Saber', 'INT'],
  ['Engaño', 'PRE'], ['Liderazgo', 'PRE'], ['Percepción', 'DIS'], ['Perspicacia', 'DIS'], ['Persuasión', 'PRE'], ['Supervivencia', 'DIS'],
].map(([nombre, base]) => ({ nombre, base, puntos: 0 }));

const DND_SKILLS = [
  ['Acrobacias', 'DES'], ['Arcanos', 'INT'], ['Atletismo', 'FUE'], ['Engaño', 'CAR'], ['Historia', 'INT'], ['Interpretación', 'CAR'],
  ['Intimidación', 'CAR'], ['Investigación', 'INT'], ['Juego de Manos', 'DES'], ['Medicina', 'SAB'], ['Naturaleza', 'INT'],
  ['Percepción', 'SAB'], ['Perspicacia', 'SAB'], ['Persuasión', 'CAR'], ['Religión', 'INT'], ['Sigilo', 'DES'],
  ['Supervivencia', 'SAB'], ['Trato con Animales', 'SAB'],
].map(([habilidad, atributo]) => ({ habilidad, atributo, competente: false, pericia: false, bonificador: 0 }));

const DND_SCHOOLS = ['Abjuración', 'Adivinación', 'Conjuración', 'Encantamiento', 'Evocación', 'Ilusión', 'Nigromancia', 'Transmutación'];

const COC_SKILLS = [
  ['Antropología', 1], ['Arqueología', 1], ['Arte/Artesanía', 5], ['Buscar libros', 20], ['Cerrajería', 1], ['Charlatanería', 5],
  ['Ciencia', 1], ['Ciencias ocultas', 5], ['Combatir (Pelea)', 25], ['Conducir automóvil', 20], ['Conocimiento', 5],
  ['Contabilidad', 5], ['Derecho', 5], ['Disfrazarse', 5], ['Electricidad', 10], ['Encanto', 15], ['Equitación', 5],
  ['Escuchar', 20], ['Esquivar', 0], ['Historia', 5], ['Intimidar', 15], ['Juego de manos', 10], ['Lanzar', 20],
  ['Lengua propia', 0], ['Otras lenguas', 1], ['Mecánica', 10], ['Medicina', 1], ['Mitos de Cthulhu', 0], ['Nadar', 20],
  ['Naturaleza', 10], ['Orientarse', 10], ['Persuasión', 10], ['Pilotar', 1], ['Primeros auxilios', 30], ['Psicoanálisis', 1],
  ['Psicología', 10], ['Saltar', 20], ['Seguir rastros', 10], ['Sigilo', 20], ['Supervivencia', 10], ['Tasación', 5],
  ['Trepar', 20], ['Armas de fuego (Arma corta)', 20], ['Armas de fuego (Fusil/Escopeta)', 25], ['Crédito', 0],
].map(([habilidad, base]) => ({ habilidad, valor: base, usada: false }));

export const SHEET_PRESETS = {
  basica: {
    name: 'Básica',
    description: 'Lo mínimo: concepto, nivel, vida y notas. Úsala como punto de partida.',
    sections: [
      { id: 'general', title: 'Personaje', fields: [
        f('concepto', 'Concepto', 'text', { summary: true }),
        f('nivel', 'Nivel', 'number', { summary: true }),
      ] },
      { id: 'estado', title: 'Estado', fields: [f('vida', 'Vida', 'resource', { quick: true })] },
      { id: 'inventario', title: 'Inventario', fields: [
        table('objetos', 'Objetos', [col('objeto', 'Objeto'), col('cantidad', 'Cantidad', 'number')]),
      ] },
      { id: 'notas', title: 'Notas', fields: [f('descripcion', 'Descripción', 'textarea'), f('notas', 'Notas', 'textarea')] },
    ],
  },

  cosmere: {
    name: 'Cosmere RPG',
    description: 'Atributos, defensas, salud, concentración, investidura, habilidades y potencias.',
    sections: [
      { id: 'general', title: 'Personaje', fields: [
        f('nivel', 'Nivel', 'number', { summary: true }),
        f('caminos', 'Caminos', 'text', { summary: true }),
        f('ascendencia', 'Ascendencia', 'text', { summary: true }),
      ] },
      { id: 'atributos', title: 'Atributos', fields: [
        f('fuerza', 'Fuerza'), f('velocidad', 'Velocidad'),
        f('intelecto', 'Intelecto'), f('voluntad', 'Voluntad'),
        f('discernimiento', 'Discernimiento'), f('presencia', 'Presencia'),
      ] },
      { id: 'defensas', title: '🛡️ Defensas', fields: [
        f('defensa_fisica', 'Defensa Física'), f('defensa_cognitiva', 'Defensa Cognitiva'),
        f('defensa_espiritual', 'Defensa Espiritual'), f('desvio', 'Desvío'),
      ] },
      { id: 'recursos', title: 'Recursos', fields: [
        f('salud', '💚 Salud', 'resource', { quick: true }),
        f('concentracion', '🧠 Concentración', 'resource', { quick: true }),
        f('investidura', '✨ Investidura', 'resource', { quick: true }),
        f('currency', '💰 Monedas/Esferas', 'number', { quick: true }),
      ] },
      { id: 'habilidades', title: 'Habilidades', fields: [
        table('habilidades', 'Habilidades', [col('nombre', 'Habilidad'), col('base', 'Base'), col('puntos', 'Rango', 'number')],
          { defaultRows: COSMERE_SKILLS, fixedRows: true }),
      ] },
      { id: 'potencias', title: '✨ Potencias', fields: [
        table('potencias', 'Potencias', [col('nombre', 'Potencia'), col('base', 'Base'), col('puntos', 'Rango', 'number')]),
      ] },
      { id: 'listas', title: 'Talentos, armas, pericias y metas', fields: [
        table('talentos', 'Talentos', [col('nombre', 'Nombre'), col('descripcion', 'Descripción', 'longtext')]),
        table('armas', 'Armas', [col('nombre', 'Nombre'), col('descripcion', 'Descripción', 'longtext')]),
        table('pericias', 'Pericias', [col('nombre', 'Nombre'), col('nivel', 'Nivel', 'number')]),
        table('metas', 'Metas', [col('descripcion', 'Meta'), col('completada', 'Hecha', 'checkbox')]),
      ] },
      { id: 'notas', title: 'Notas y conexiones', fields: [
        f('aspecto_personaje', 'Aspecto del personaje', 'textarea'),
        f('notas', 'Notas', 'textarea'),
        f('conexiones', 'Conexiones', 'textarea'),
      ] },
    ],
  },

  dnd5e: {
    name: 'D&D 5e',
    description: 'Características, salvaciones, habilidades, combate, conjuros y equipo.',
    sections: [
      { id: 'general', title: 'Personaje', fields: [
        f('clase', 'Clase', 'text', { summary: true }), f('nivel', 'Nivel', 'number', { summary: true }),
        f('especie', 'Especie', 'text', { summary: true }), f('trasfondo', 'Trasfondo', 'text'),
        f('alineamiento', 'Alineamiento', 'select', { options: ['Legal bueno', 'Neutral bueno', 'Caótico bueno', 'Legal neutral', 'Neutral', 'Caótico neutral', 'Legal malvado', 'Neutral malvado', 'Caótico malvado'] }),
        f('experiencia', 'Experiencia', 'number', { quick: true }),
      ] },
      { id: 'caracteristicas', title: 'Características', fields: [
        f('fue', 'Fuerza'), f('des', 'Destreza'), f('con', 'Constitución'),
        f('int', 'Inteligencia'), f('sab', 'Sabiduría'), f('car', 'Carisma'),
        f('competencia', 'Bonificador de competencia'), f('inspiracion', 'Inspiración', 'checkbox', { quick: true }),
      ] },
      { id: 'combate', title: '⚔️ Combate', fields: [
        f('ca', 'Clase de Armadura'), f('iniciativa', 'Iniciativa'), f('velocidad', 'Velocidad (pies)'),
        f('pg', '❤️ Puntos de golpe', 'resource', { quick: true }),
        f('pg_temporales', 'PG temporales', 'number', { quick: true }),
        f('dados_golpe', 'Dados de golpe', 'text'),
        f('exitos_muerte', 'Salvaciones de muerte: éxitos', 'dots', { max: 3, quick: true }),
        f('fallos_muerte', 'Salvaciones de muerte: fallos', 'dots', { max: 3, quick: true }),
      ] },
      { id: 'salvaciones', title: 'Tiradas de salvación', fields: [
        table('salvaciones', 'Salvaciones', [col('atributo', 'Característica'), col('competente', 'Competente', 'checkbox'), col('bonificador', 'Bonif.', 'number')],
          { defaultRows: rows('atributo', ['Fuerza', 'Destreza', 'Constitución', 'Inteligencia', 'Sabiduría', 'Carisma'], { competente: false, bonificador: 0 }), fixedRows: true }),
      ] },
      { id: 'habilidades', title: 'Habilidades', fields: [
        table('habilidades', 'Habilidades', [
          col('habilidad', 'Habilidad'), col('atributo', 'Car.'), col('competente', 'Comp.', 'checkbox'),
          col('pericia', 'Pericia', 'checkbox'), col('bonificador', 'Bonif.', 'number'),
        ], { defaultRows: DND_SKILLS, fixedRows: true }),
        f('percepcion_pasiva', 'Percepción pasiva'),
      ] },
      { id: 'ataques', title: 'Ataques', fields: [
        table('ataques', 'Ataques y conjuros de ataque', [col('nombre', 'Nombre'), col('bonificador', 'Bonif. ataque'), col('dano', 'Daño / tipo')]),
      ] },
      { id: 'conjuros', title: '✨ Conjuros', fields: [
        f('aptitud_magica', 'Característica mágica', 'select', { options: ['INT', 'SAB', 'CAR'] }),
        f('cd_conjuros', 'CD de salvación'), f('ataque_conjuros', 'Bonif. de ataque'),
        table('espacios', 'Espacios de conjuro', [col('nivel', 'Nivel', 'number'), col('total', 'Total', 'number'), col('usados', 'Usados', 'number')],
          { defaultRows: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ nivel: n, total: 0, usados: 0 })), fixedRows: true, quick: true }),
        table('conjuros', 'Conjuros conocidos', [
          col('nombre', 'Conjuro'),
          col('nivel', 'Nivel', 'number', { head: true }),
          col('escuela', 'Escuela', 'select', { head: true, options: DND_SCHOOLS }),
          col('preparado', 'Preparado', 'checkbox', { head: true }),
          col('tiempo', 'Tiempo de lanzamiento'),
          col('alcance', 'Alcance'),
          col('duracion', 'Duración'),
          col('componentes', 'Componentes (V, S, M)'),
          col('salvacion', 'Salvación / ataque'),
          col('concentracion', 'Concentración', 'checkbox'),
          col('ritual', 'Ritual', 'checkbox'),
          col('efecto', 'Efecto', 'longtext'),
        ], { layout: 'cards' }),
      ] },
      { id: 'equipo', title: '🎒 Equipo', fields: [
        f('pc', 'Cobre (pc)', 'number', { quick: true }), f('pp', 'Plata (pp)', 'number', { quick: true }),
        f('pe', 'Electro (pe)', 'number', { quick: true }), f('po', 'Oro (po)', 'number', { quick: true }),
        f('ppt', 'Platino (ppt)', 'number', { quick: true }),
        table('equipo', 'Equipo', [col('objeto', 'Objeto'), col('cantidad', 'Cantidad', 'number'), col('notas', 'Notas')]),
      ] },
      { id: 'rasgos', title: 'Rasgos y personalidad', fields: [
        f('rasgos_personalidad', 'Rasgos de personalidad', 'textarea'), f('ideales', 'Ideales', 'textarea'),
        f('vinculos', 'Vínculos', 'textarea'), f('defectos', 'Defectos', 'textarea'),
        f('rasgos', 'Rasgos y atributos', 'textarea'), f('competencias_idiomas', 'Otras competencias e idiomas', 'textarea'),
        f('notas', 'Notas', 'textarea'),
      ] },
    ],
  },

  daggerheart: {
    name: 'Daggerheart',
    description: 'Rasgos, evasión y armadura, umbrales, PG, estrés, esperanza, experiencias y cartas de dominio.',
    sections: [
      { id: 'general', title: 'Personaje', fields: [
        f('clase', 'Clase', 'text', { summary: true }), f('subclase', 'Subclase', 'text'),
        f('ascendencia', 'Ascendencia', 'text', { summary: true }), f('comunidad', 'Comunidad', 'text'),
        f('nivel', 'Nivel', 'number', { summary: true }),
      ] },
      { id: 'rasgos', title: 'Rasgos', fields: [
        f('agilidad', 'Agilidad'), f('fuerza', 'Fuerza'), f('delicadeza', 'Delicadeza'),
        f('instinto', 'Instinto'), f('presencia', 'Presencia'), f('conocimiento', 'Conocimiento'),
      ] },
      { id: 'defensa', title: '🛡️ Defensa', fields: [
        f('evasion', 'Evasión'),
        f('armadura', 'Ranuras de armadura', 'resource', { quick: true }),
        f('umbral_mayor', 'Umbral de daño mayor'), f('umbral_grave', 'Umbral de daño grave'),
      ] },
      { id: 'estado', title: 'Estado', fields: [
        f('pg', '❤️ Puntos de golpe', 'resource', { quick: true }),
        f('estres', '😣 Estrés', 'resource', { quick: true }),
        f('esperanza', '✨ Esperanza', 'dots', { max: 6, quick: true }),
      ] },
      { id: 'experiencias', title: 'Experiencias', fields: [
        table('experiencias', 'Experiencias', [col('experiencia', 'Experiencia'), col('bonificador', 'Bonif.', 'number')]),
      ] },
      { id: 'armas', title: '⚔️ Armas', fields: [
        f('competencia', 'Competencia'),
        table('armas', 'Armas', [col('nombre', 'Arma'), col('rasgo', 'Rasgo y alcance'), col('dano', 'Daño'), col('especial', 'Característica', 'longtext')]),
      ] },
      { id: 'inventario', title: '🎒 Inventario', fields: [
        f('punados', 'Puñados de oro', 'number', { quick: true }), f('bolsas', 'Bolsas de oro', 'number', { quick: true }),
        f('cofre', 'Cofre', 'checkbox', { quick: true }),
        table('inventario', 'Objetos', [col('objeto', 'Objeto'), col('cantidad', 'Cantidad', 'number')]),
      ] },
      { id: 'dominio', title: '🃏 Cartas de dominio', fields: [
        table('cartas', 'Cartas', [col('carta', 'Carta'), col('dominio', 'Dominio'), col('nivel', 'Nivel', 'number'), col('recuperacion', 'Coste de recuperación', 'number'), col('en_mano', 'En el equipo', 'checkbox')]),
      ] },
      { id: 'historia', title: 'Historia', fields: [
        f('trasfondo', 'Trasfondo', 'textarea'), f('conexiones', 'Conexiones', 'textarea'), f('notas', 'Notas', 'textarea'),
      ] },
    ],
  },

  coc7: {
    name: 'La Llamada de Cthulhu 7ª',
    description: 'Características, PV, cordura, suerte, PM, habilidades porcentuales, armas y trasfondo.',
    sections: [
      { id: 'general', title: 'Investigador', fields: [
        f('ocupacion', 'Ocupación', 'text', { summary: true }), f('edad', 'Edad', 'number', { summary: true }),
        f('genero', 'Género', 'text'), f('residencia', 'Residencia', 'text'), f('lugar_nacimiento', 'Lugar de nacimiento', 'text'),
      ] },
      { id: 'caracteristicas', title: 'Características', fields: [
        f('fue', 'FUE'), f('con', 'CON'), f('tam', 'TAM'), f('des', 'DES'),
        f('apa', 'APA'), f('int', 'INT'), f('pod', 'POD'), f('edu', 'EDU'), f('mov', 'MOV'),
      ] },
      { id: 'estado', title: 'Estado', fields: [
        f('pv', '❤️ Puntos de vida', 'resource', { quick: true }),
        f('cordura', '🧠 Cordura', 'resource', { quick: true }),
        f('pm', '✨ Puntos de magia', 'resource', { quick: true }),
        f('suerte', '🍀 Suerte', 'number', { quick: true }),
        f('herida_grave', 'Herida grave', 'checkbox', { quick: true }),
        f('inconsciente', 'Inconsciente', 'checkbox', { quick: true }),
        f('moribundo', 'Moribundo', 'checkbox', { quick: true }),
        f('locura_temporal', 'Locura temporal', 'checkbox', { quick: true }),
        f('locura_indefinida', 'Locura indefinida', 'checkbox', { quick: true }),
      ] },
      { id: 'habilidades', title: 'Habilidades', fields: [
        table('habilidades', 'Habilidades', [col('habilidad', 'Habilidad'), col('valor', '%', 'number'), col('usada', 'Usada', 'checkbox')],
          { defaultRows: COC_SKILLS }),
      ] },
      { id: 'combate', title: '⚔️ Combate', fields: [
        f('bonificacion_dano', 'Bonificación al daño', 'text'), f('corpulencia', 'Corpulencia'),
        table('armas', 'Armas', [
          col('arma', 'Arma'), col('habilidad', '%', 'number'), col('dano', 'Daño'), col('alcance', 'Alcance'),
          col('ataques', 'Ataques'), col('municion', 'Munición'), col('averia', 'Avería'),
        ], { defaultRows: [{ arma: 'Desarmado', habilidad: 25, dano: '1D3 + BD', alcance: '—', ataques: '1', municion: '—', averia: '—' }] }),
      ] },
      { id: 'trasfondo', title: 'Trasfondo', fields: [
        f('descripcion', 'Descripción personal', 'textarea'), f('ideologia', 'Ideología / creencias', 'textarea'),
        f('allegados', 'Allegados', 'textarea'), f('lugares', 'Lugares significativos', 'textarea'),
        f('posesiones', 'Posesiones preciadas', 'textarea'), f('rasgos', 'Rasgos', 'textarea'),
        f('heridas', 'Heridas y cicatrices', 'textarea'), f('fobias', 'Fobias y manías', 'textarea'),
        f('tomos', 'Tomos arcanos, hechizos y artefactos', 'textarea'), f('encuentros', 'Encuentros con entidades extrañas', 'textarea'),
      ] },
      { id: 'equipo', title: '🎒 Equipo y dinero', fields: [
        f('nivel_gasto', 'Nivel de gasto', 'text'), f('efectivo', 'Dinero en efectivo', 'text'),
        f('propiedades', 'Propiedades', 'textarea'), f('equipo', 'Equipo y posesiones', 'textarea'),
      ] },
    ],
  },
};

export const DEFAULT_SHEET_PRESET = 'basica';

export function presetTemplate(key) {
  const preset = SHEET_PRESETS[key] || SHEET_PRESETS[DEFAULT_SHEET_PRESET];
  return { preset: SHEET_PRESETS[key] ? key : DEFAULT_SHEET_PRESET, sections: JSON.parse(JSON.stringify(preset.sections)) };
}

// Plantilla efectiva de una campaña (fila de la tabla campaigns).
export function campaignTemplate(campaign) {
  if (campaign?.sheet_template?.sections) return campaign.sheet_template;
  return presetTemplate(campaign?.sheet_preset);
}

export function allFields(template) {
  return (template?.sections || []).flatMap(s => s.fields || []);
}

// Valores iniciales de una ficha nueva (filas por defecto de las tablas).
export function defaultData(template) {
  const out = {};
  for (const field of allFields(template)) {
    if (field.type === 'table' && field.defaultRows?.length) out[field.id] = JSON.parse(JSON.stringify(field.defaultRows));
  }
  return out;
}

// Valores para mostrar una ficha: las tablas con filas por defecto que estén
// vacías se rellenan, y en las de filas fijas se añaden las filas que falten
// (por ejemplo, si el DM añadió una habilidad nueva a la plantilla).
export function withDefaults(template, data) {
  const out = { ...(data || {}) };
  for (const field of allFields(template)) {
    if (field.type !== 'table' || !field.defaultRows?.length) continue;
    const rows = Array.isArray(out[field.id]) ? out[field.id] : [];
    if (!rows.length) { out[field.id] = JSON.parse(JSON.stringify(field.defaultRows)); continue; }
    if (field.fixedRows) {
      const key = field.columns?.[0]?.id;
      const have = new Set(rows.map(r => String(r?.[key] ?? '')));
      const missing = field.defaultRows.filter(r => !have.has(String(r?.[key] ?? '')));
      if (missing.length) out[field.id] = [...rows, ...JSON.parse(JSON.stringify(missing))];
    }
  }
  return out;
}

// ── Validación de la plantilla (la manda el DM) ─────────────────────────────

const ID_RE = /^[a-z0-9_]{1,40}$/;

function cleanText(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

function fail(msg) { throw new Error(msg); }

function cleanOptions(options) {
  if (!Array.isArray(options)) return [];
  return [...new Set(options.map(o => cleanText(o, 40)).filter(Boolean))].slice(0, 50);
}

export function normalizeTemplate(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.sections)) fail('Plantilla no válida');
  if (input.sections.length > 30) fail('Máximo 30 secciones');
  const ids = new Set();
  const sectionIds = new Set();
  const sections = input.sections.map((s, si) => {
    const title = cleanText(s?.title, 60) || `Sección ${si + 1}`;
    let sid = String(s?.id || '');
    if (!ID_RE.test(sid) || sectionIds.has(sid)) sid = `seccion_${si + 1}`;
    sectionIds.add(sid);
    const fieldsIn = Array.isArray(s?.fields) ? s.fields : [];
    if (fieldsIn.length > 60) fail(`La sección "${title}" tiene demasiados campos (máx. 60)`);
    const fields = fieldsIn.map(fi => {
      const id = String(fi?.id || '');
      if (!ID_RE.test(id)) fail(`Identificador de campo no válido: "${id}"`);
      if (ids.has(id)) fail(`Hay dos campos con el mismo identificador: "${id}"`);
      ids.add(id);
      const type = FIELD_TYPES[fi.type] ? fi.type : 'text';
      const out = { id, label: cleanText(fi.label, 60) || id, type };
      if (fi.dmOnly) out.dmOnly = true;
      if (fi.quick) out.quick = true;
      if (fi.summary) out.summary = true;
      if (type === 'dots') out.max = Math.max(1, Math.min(10, Math.trunc(Number(fi.max) || 5)));
      if (type === 'select') out.options = cleanOptions(fi.options);
      if (type === 'table') {
        const colIds = new Set();
        const cols = (Array.isArray(fi.columns) ? fi.columns : []).slice(0, 16).map((c, ci) => {
          let cid = String(c?.id || '');
          if (!ID_RE.test(cid) || colIds.has(cid)) cid = `col_${ci + 1}`;
          colIds.add(cid);
          const ctype = COLUMN_TYPES[c?.type] ? c.type : 'text';
          const cout = { id: cid, label: cleanText(c?.label, 40) || cid, type: ctype };
          if (ctype === 'select') cout.options = cleanOptions(c.options);
          if (c?.head && ci > 0) cout.head = true;
          return cout;
        });
        if (!cols.length) fail(`La tabla "${out.label}" necesita al menos una columna`);
        out.columns = cols;
        if (fi.fixedRows) out.fixedRows = true;
        if (fi.layout === 'cards') out.layout = 'cards';
        if (Array.isArray(fi.defaultRows) && fi.defaultRows.length) {
          out.defaultRows = fi.defaultRows.slice(0, 100).map(r => sanitizeRow(cols, r));
        }
      }
      return out;
    });
    return { id: sid, title, fields };
  });
  const preset = SHEET_PRESETS[input.preset] ? input.preset : 'custom';
  return { preset, sections };
}

// ── Validación de los valores de una ficha ──────────────────────────────────

function num(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-1e6, Math.min(1e6, Math.round(n * 100) / 100));
}

function sanitizeCell(column, v) {
  switch (column.type) {
    case 'number': return num(v);
    case 'checkbox': return Boolean(v);
    case 'select': return column.options?.includes(v) ? v : '';
    case 'longtext': return String(v ?? '').slice(0, 4000);
    default: return String(v ?? '').slice(0, 300);
  }
}

function sanitizeRow(columns, row) {
  const out = {};
  for (const c of columns) out[c.id] = sanitizeCell(c, row?.[c.id]);
  return out;
}

export function sanitizeValue(field, v) {
  switch (field.type) {
    case 'number': return v === '' || v === null || v === undefined ? null : num(v);
    case 'checkbox': return Boolean(v);
    case 'dots': return Math.max(0, Math.min(field.max || 5, Math.trunc(num(v))));
    case 'select': return field.options?.includes(v) ? v : '';
    case 'resource': return { current: num(v?.current), max: num(v?.max) };
    case 'textarea': return String(v ?? '').slice(0, 20000);
    case 'table': {
      if (!Array.isArray(v)) return [];
      return v.slice(0, 200).map(r => sanitizeRow(field.columns || [], r));
    }
    default: return String(v ?? '').slice(0, 2000);
  }
}

// Cambios que manda alguien para una ficha: solo campos de la plantilla, y
// los marcados "solo DM" únicamente si es el DM.
export function sanitizeDataPatch(template, patch, { isDM }) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return {};
  const byId = Object.fromEntries(allFields(template).map(fl => [fl.id, fl]));
  const out = {};
  for (const [key, value] of Object.entries(patch)) {
    const field = byId[key];
    if (!field) continue;
    if (field.dmOnly && !isDM) continue;
    out[key] = sanitizeValue(field, value);
  }
  return out;
}

// Datos para la tarjeta de la lista: los campos marcados "summary", como
// [{ label, value }]. Los números se muestran aparte (en una fila) y los
// textos uno por línea.
export function sheetSummaryItems(template, data) {
  return allFields(template)
    .filter(fl => fl.summary)
    .map(fl => {
      const v = data?.[fl.id];
      if (v === null || v === undefined || v === '') return null;
      if (fl.type === 'resource') return { label: fl.label, value: `${v.current}/${v.max}`, short: true };
      if (fl.type === 'checkbox') return v ? { label: fl.label, value: '✓', short: true } : null;
      if (fl.type === 'number' || fl.type === 'dots') return { label: fl.label, value: String(v), short: true };
      if (fl.type === 'table' || fl.type === 'textarea') return null;
      return { label: fl.label, value: String(v), short: false };
    })
    .filter(Boolean);
}

// Texto corto para la tarjeta de la lista: los campos marcados "summary".
export function sheetSummary(template, data) {
  return allFields(template)
    .filter(fl => fl.summary)
    .map(fl => {
      const v = data?.[fl.id];
      if (v === null || v === undefined || v === '') return null;
      if (fl.type === 'resource') return `${fl.label} ${v.current}/${v.max}`;
      if (fl.type === 'checkbox') return v ? fl.label : null;
      if (fl.type === 'number' || fl.type === 'dots') return `${fl.label} ${v}`;
      return String(v);
    })
    .filter(Boolean)
    .join(' · ');
}

// Identificador para un campo nuevo a partir de su etiqueta.
export function makeFieldId(label, taken) {
  const base = String(label || 'campo')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'campo';
  let id = base;
  let n = 2;
  while (taken.has(id)) id = `${base}_${n++}`;
  return id;
}
