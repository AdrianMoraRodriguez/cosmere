// Enemigos y combate: utilidades compartidas por servidor y navegador.

export const PAGE_KINDS = ['page', 'enemy'];

const toInt = v => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : null;
};

// Datos de combate de una página de enemigo: { hpMin, hpMax, notes }.
// Acepta también "20-30" o "25" (como en el frontmatter de Obsidian).
export function normalizeEnemy(raw) {
  let src = raw && typeof raw === 'object' ? raw : {};
  if (typeof raw === 'string' || typeof raw === 'number') src = { hp: raw };
  let hpMin = toInt(src.hpMin);
  let hpMax = toInt(src.hpMax);
  if (hpMin === null && hpMax === null && src.hp !== undefined) {
    const m = String(src.hp).match(/^\s*(\d+)\s*(?:[-–—]\s*(\d+))?\s*$/);
    if (m) { hpMin = Number(m[1]); hpMax = m[2] ? Number(m[2]) : Number(m[1]); }
  }
  if (hpMin === null) hpMin = hpMax;
  if (hpMax === null) hpMax = hpMin;
  hpMin = Math.max(1, Math.min(hpMin ?? 1, 99999));
  hpMax = Math.max(1, Math.min(hpMax ?? hpMin, 99999));
  if (hpMax < hpMin) [hpMin, hpMax] = [hpMax, hpMin];
  const notes = typeof src.notes === 'string' ? src.notes.trim().slice(0, 1000) : '';
  const mv = Number(src.movement);
  const movement = Number.isFinite(mv) && mv > 0 ? Math.min(mv, 10000) : null;
  return { hpMin, hpMax, notes, ...(movement ? { movement } : {}) };
}

export const hpRangeLabel = e => (e.hpMin === e.hpMax ? `${e.hpMin}` : `${e.hpMin}–${e.hpMax}`);

// Colores para distinguir enemigos iguales en la mesa.
export const COMBAT_COLORS = [
  { key: 'rojo', name: 'Rojo', hex: '#ef4444' },
  { key: 'azul', name: 'Azul', hex: '#3b82f6' },
  { key: 'verde', name: 'Verde', hex: '#22c55e' },
  { key: 'amarillo', name: 'Amarillo', hex: '#eab308' },
  { key: 'morado', name: 'Morado', hex: '#a855f7' },
  { key: 'naranja', name: 'Naranja', hex: '#f97316' },
  { key: 'rosa', name: 'Rosa', hex: '#ec4899' },
  { key: 'cian', name: 'Cian', hex: '#06b6d4' },
  { key: 'blanco', name: 'Blanco', hex: '#e5e7eb' },
  { key: 'negro', name: 'Negro', hex: '#1f2937' },
];
export const colorByKey = key => COMBAT_COLORS.find(c => c.key === key) || null;

// Colores libres para un enemigo concreto (los que no usan otros iguales).
export function nextColors(combatants, name, count) {
  const used = new Set(combatants.filter(c => c.name === name).map(c => c.color));
  const free = COMBAT_COLORS.filter(c => !used.has(c.key)).map(c => c.key);
  const out = [];
  for (let i = 0; i < count; i++) out.push(free[i] ?? COMBAT_COLORS[(used.size + i) % COMBAT_COLORS.length].key);
  return out;
}

// Valida la lista de combatientes que guarda el DM.
export function sanitizeCombatants(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 100).map(c => {
    const hpMax = Math.max(0, Math.min(toInt(c?.hpMax) ?? 0, 99999));
    const hp = Math.max(-99999, Math.min(toInt(c?.hp) ?? hpMax, 99999));
    return {
      id: String(c?.id || '').replace(/[^\w-]/g, '').slice(0, 40) || Math.random().toString(36).slice(2, 10),
      name: String(c?.name || 'Enemigo').trim().slice(0, 80) || 'Enemigo',
      slug: typeof c?.slug === 'string' && c.slug ? c.slug.slice(0, 300) : null,
      color: colorByKey(c?.color) ? c.color : null,
      hp,
      hpMax,
      notes: typeof c?.notes === 'string' ? c.notes.slice(0, 1000) : '',
      movement: Number.isFinite(Number(c?.movement)) && Number(c.movement) > 0 && c.movement !== null && c.movement !== '' ? Math.min(Number(c.movement), 10000) : null,
      conditions: Array.isArray(c?.conditions)
        ? c.conditions.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 40)).slice(0, 12)
        : [],
    };
  });
}
