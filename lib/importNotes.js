// Subir notas .md desde la web. Mismas reglas que sync_obsidian.py, para que
// una página subida así sea idéntica a la sincronizada:
//   · la ruta del archivo (sin .md) es la dirección de la página
//   · frontmatter: title, visibility (public/private), allowed_users, spoilers,
//     is_index, is_subindex, tipo: enemigo + pv + combate
//   · el contenido es lo que va después del frontmatter
// Solo servidor.

import matter from 'gray-matter';
import { HttpError } from './api';
import { IMAGE_EXTENSIONS, imageBaseName, normalizeSlug } from './wiki';

const EXT = IMAGE_EXTENSIONS.join('|');
const WIKI_IMAGE_RE = new RegExp(`!\\[\\[([^\\]|]+?\\.(?:${EXT}))(?:\\|[^\\]]*)?\\]\\]`, 'gi');
const MD_IMAGE_RE = new RegExp(`!\\[[^\\]]*\\]\\(<?([^)>]+?\\.(?:${EXT}))>?(?:\\s+"[^"]*")?\\)`, 'gi');

// Igual que parse_frontmatter de Python: «---» al principio y el siguiente
// «---» cierra; el cuerpo es lo de después, sin espacios a los lados.
export function splitFrontmatter(text) {
  if (!text.startsWith('---')) return { data: {}, body: text };
  const end = text.indexOf('---', 3);
  if (end === -1) return { data: {}, body: text };
  let data = {};
  try {
    // gray-matter usa js-yaml en modo seguro.
    const parsed = matter(`---\n${text.slice(3, end).trim()}\n---\n`, { excerpt: false }).data;
    data = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return { data: {}, body: text };
  }
  return { data, body: text.slice(end + 3).trim() };
}

function parseAllowedUsers(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(u => String(u).trim()).filter(Boolean);
  return String(value).replace(/^\[|\]$/g, '').split(',').map(u => u.trim()).filter(Boolean);
}

const toBool = v => (typeof v === 'boolean' ? v : ['true', 'yes', 'sí', 'si', '1'].includes(String(v ?? '').trim().toLowerCase()));

function parseEnemy(fm) {
  const tipo = String(fm.tipo ?? fm.type ?? '').trim().toLowerCase();
  if (!['enemigo', 'enemy'].includes(tipo)) return { kind: 'page', enemy: {} };
  const pv = String(fm.pv ?? fm.hp ?? '1').trim();
  const m = pv.match(/^(\d+)\s*(?:[-–—]\s*(\d+))?$/);
  let lo = m ? Number(m[1]) : 1;
  let hi = m ? Number(m[2] || m[1]) : 1;
  lo = Math.max(1, Math.min(lo, 99999));
  hi = Math.max(1, Math.min(hi, 99999));
  if (hi < lo) [lo, hi] = [hi, lo];
  const notes = String(fm.combate ?? fm.notas_combate ?? '').trim().slice(0, 1000);
  const mov = Number(String(fm.movimiento ?? fm.movement ?? '').replace(',', '.').trim());
  return { kind: 'enemy', enemy: { hpMin: lo, hpMax: hi, notes, ...(mov > 0 ? { movement: Math.min(mov, 10000) } : {}) } };
}

// path: ruta relativa con «/» (p. ej. «Caminapiedras/Sesiones/Día 1.md»).
// defaultVisibility: la que se usa si la nota no dice nada ('dm' como en
// Obsidian, o 'all').
export function parseNote(path, text, { defaultVisibility = 'dm' } = {}) {
  const clean = String(path).replace(/\\/g, '/').replace(/^\/+/, '');
  if (!/\.md$/i.test(clean)) throw new HttpError(400, `${clean}: no es un archivo .md`);
  const slug = normalizeSlug(clean.replace(/\.md$/i, ''));
  if (!slug) throw new HttpError(400, `${clean}: el nombre o la carpeta tienen caracteres no permitidos ([ ] | # ^)`);
  const { data: fm, body } = splitFrontmatter(String(text).replace(/^﻿/, ''));

  const allowed = parseAllowedUsers(fm.allowed_users);
  const said = fm.visibility !== undefined && fm.visibility !== null && String(fm.visibility).trim() !== '';
  const vis = String(fm.visibility ?? 'private').trim().toLowerCase();
  let visibility;
  if (said && vis === 'public') visibility = 'all';
  else if (allowed.length) visibility = 'players';
  else if (said) visibility = 'dm';
  else visibility = defaultVisibility === 'all' ? 'all' : 'dm';

  const stem = slug.split('/').pop();
  const title = String(fm.title || stem).slice(0, 200);
  if (body.length > 500000) throw new HttpError(400, `${clean}: la nota es demasiado larga`);

  return {
    slug,
    title,
    content: body,
    visibility,
    allowed_users: visibility === 'players' ? allowed : [],
    spoilers: toBool(fm.spoilers ?? false),
    is_index: toBool(fm.is_index ?? false),
    is_subindex: toBool(fm.is_subindex ?? false),
    ...parseEnemy(fm),
  };
}

// Imágenes que usa la nota (solo las de la wiki, no los enlaces https).
export function imageRefs(content) {
  const names = [];
  for (const m of content.matchAll(WIKI_IMAGE_RE)) names.push(imageBaseName(m[1]));
  for (const m of content.matchAll(MD_IMAGE_RE)) {
    if (!/^(https?:)?\/\//i.test(m[1])) names.push(imageBaseName(m[1]));
  }
  return [...new Set(names)];
}
