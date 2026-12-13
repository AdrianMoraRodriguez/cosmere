// Tablas aleatorias: formato de las entradas, validación y tiradas.
// Lo usan el servidor (validar) y el navegador (editar y tirar).
//
// En el editor, una entrada por línea:
//   Un mercader perdido          → peso 1
//   3 | Lluvia                   → peso 3 (sale 3 veces más que una de peso 1)
//   1-4 | Nada                   → rango de dado (como en los libros): peso 4
// Dentro del texto:
//   {1d6+2}       → se tira y se pone el resultado
//   {Nombres}     → se tira en otra tabla de la campaña con ese nombre

export const MAX_ENTRIES = 500;

export function parseEntries(text) {
  return String(text || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(0, MAX_ENTRIES)
    .map(line => {
      const m = line.match(/^(\d+)\s*(?:-|–)\s*(\d+)\s*\|\s*(.+)$/);
      if (m) {
        const a = Number(m[1]); const b = Number(m[2]);
        return { text: m[3].trim(), weight: Math.max(1, Math.abs(b - a) + 1) };
      }
      const w = line.match(/^(\d+)\s*\|\s*(.+)$/);
      if (w) return { text: w[2].trim(), weight: Math.max(1, Math.min(1000, Number(w[1]))) };
      return { text: line, weight: 1 };
    });
}

export function entriesToText(entries) {
  return (entries || []).map(e => (e.weight > 1 ? `${e.weight} | ${e.text}` : e.text)).join('\n');
}

export function normalizeEntries(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .slice(0, MAX_ENTRIES)
    .map(e => ({
      text: String(e?.text ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 500),
      weight: Math.max(1, Math.min(1000, Math.trunc(Number(e?.weight) || 1))),
    }))
    .filter(e => e.text);
}

// ── Tiradas ─────────────────────────────────────────────────────────────────

const rand = n => Math.floor(Math.random() * n);

export function rollDice(expr) {
  const m = String(expr).replace(/\s+/g, '').toLowerCase().match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!m) return null;
  const count = Math.min(100, Number(m[1] || 1));
  const sides = Math.min(1000, Number(m[2]));
  if (!count || !sides) return null;
  let total = 0;
  for (let i = 0; i < count; i++) total += rand(sides) + 1;
  return total + Number(m[3] || 0);
}

export function pickEntry(entries) {
  const total = entries.reduce((s, e) => s + (e.weight || 1), 0);
  if (!total) return null;
  let r = rand(total);
  for (const e of entries) {
    r -= e.weight || 1;
    if (r < 0) return e;
  }
  return entries[entries.length - 1];
}

// Tira en una tabla y resuelve los {dados} y las {tablas} anidadas.
//   tables: las tablas que puede usar quien tira (para las anidadas)
export function rollTable(table, tables, depth = 0) {
  const entry = pickEntry(table?.entries || []);
  if (!entry) return '';
  return expand(entry.text, tables, depth);
}

export function expand(text, tables, depth = 0) {
  return String(text).replace(/\{([^{}]{1,80})\}/g, (whole, inner) => {
    const dice = rollDice(inner);
    if (dice !== null) return String(dice);
    if (depth >= 5) return inner;
    const name = inner.trim().toLowerCase();
    const nested = tables.find(t => t.name.trim().toLowerCase() === name);
    return nested ? rollTable(nested, tables, depth + 1) : whole;
  });
}
