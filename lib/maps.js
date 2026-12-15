// Mapas de combate: validación y respuestas. Solo servidor.

import crypto from 'crypto';
import { ANY_PLAYER, HttpError, db, check } from './api';
import { loadMembers } from './members';
import { colorByKey } from './enemies';
import { contentForRole, firstImageName } from './wiki';
import { computeVision, isVisibleAt, markExplored } from './vision';

export const MAP_COLUMNS = 'id, campaign_id, name, image_path, grid, fog, walls, lights, explored, size, pings, encounter_id, updated_at';
export const TOKEN_COLUMNS = 'id, map_id, kind, label, color, image, owner, combatant_id, x, y, size, hidden, defeated, movement, light, updated_at';

const num = (v, lo, hi, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt;
};

export function normalizeGrid(raw, prev = {}) {
  const g = { ...prev, ...(raw && typeof raw === 'object' ? raw : {}) };
  return {
    enabled: g.enabled === true,
    size: num(g.size, 8, 1000, 70),
    offsetX: num(g.offsetX, -1000, 1000, 0),
    offsetY: num(g.offsetY, -1000, 1000, 0),
    unit: num(g.unit, 0, 1000, 1.5),
    unitLabel: String(g.unitLabel ?? 'm').trim().slice(0, 12),
  };
}

const uid = () => Math.random().toString(36).slice(2, 10);
const cleanId = v => String(v || '').replace(/[^\w-]/g, '').slice(0, 20) || uid();
const pt = p => ({ x: num(p?.x, -100000, 100000, 0), y: num(p?.y, -100000, 100000, 0) });

// Forma de la niebla: «revelar» o «tapar» con rectángulo, círculo, polígono o cono.
function normalizeShape(s) {
  if (!s || typeof s !== 'object') return null;
  const op = s.op === 'hide' ? 'hide' : 'reveal';
  const base = { id: cleanId(s.id), op };
  if (s.type === 'circle') {
    const r = num(s.r, 0, 100000, 0);
    return r > 1 ? { ...base, type: 'circle', ...pt(s), r } : null;
  }
  if (s.type === 'cone') {
    const r = num(s.r, 0, 100000, 0);
    return r > 1 ? { ...base, type: 'cone', ...pt(s), r, dir: num(s.dir, -720, 720, 0), angle: num(s.angle, 5, 360, 60) } : null;
  }
  if (s.type === 'poly') {
    const points = (Array.isArray(s.points) ? s.points : []).slice(0, 200).map(pt);
    return points.length >= 3 ? { ...base, type: 'poly', points } : null;
  }
  const w = num(s.w, 0, 200000, 0);
  const h = num(s.h, 0, 200000, 0);
  return w > 1 && h > 1 ? { ...base, type: 'rect', ...pt(s), w, h } : null;
}

// Niebla: activada, visión de los PJ (casillas; 0 = sin límite, «de día»),
// recordar lo explorado, visión compartida (todos ven lo de todos) o individual
// (cada jugador solo lo de su PJ) y las formas que ha puesto el DM.
// (Las zonas rectangulares de la niebla antigua se convierten en «revelar».)
export function normalizeFog(raw, prev = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const f = { ...prev, ...src };
  // Formato antiguo: { revealed: [rectángulos] } → formas «revelar».
  const legacy = !Array.isArray(src.shapes) && Array.isArray(src.revealed)
    ? src.revealed.map(r => ({ ...r, type: 'rect', op: 'reveal' }))
    : null;
  const shapes = legacy || (Array.isArray(f.shapes) ? f.shapes : []);
  return {
    enabled: f.enabled === true,
    pcVision: num(f.pcVision, 0, 200, 6),
    explore: f.explore !== false,
    shared: f.shared !== false,
    shapes: shapes.slice(0, 400).map(normalizeShape).filter(Boolean),
  };
}

// Paredes y puertas: segmentos de a a b.
export function normalizeWalls(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 3000).map(w => ({
    id: cleanId(w?.id), a: pt(w?.a), b: pt(w?.b), door: w?.door === true, open: w?.door === true && w?.open === true,
  })).filter(w => Math.hypot(w.a.x - w.b.x, w.a.y - w.b.y) > 0.5);
}

const COLOR_RE = /^#[0-9a-f]{6}$/i;
function lightFields(l) {
  return {
    radius: num(l?.radius, 0, 100, 4),
    color: COLOR_RE.test(String(l?.color || '')) ? l.color : '#ffcf6e',
    on: l?.on !== false,
    cone: l?.cone === true,
    dir: num(l?.dir, -720, 720, 0),
    angle: num(l?.angle, 10, 360, 60),
  };
}

// Luces fijas del mapa (antorchas, hogueras…). Radio en casillas.
export function normalizeLights(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 300).map(l => ({ id: cleanId(l?.id), ...pt(l), ...lightFields(l) }));
}

// Luz que lleva una ficha (o null).
export function normalizeTokenLight(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const l = lightFields(raw);
  return l.radius > 0 ? l : null;
}

// Pings de los jugadores: normales, desactivados o imprecisos (caen al azar
// dentro de un radio en casillas).
export function normalizePings(raw, prev = {}) {
  const p = { ...(prev && typeof prev === 'object' ? prev : {}), ...(raw && typeof raw === 'object' ? raw : {}) };
  return {
    mode: ['off', 'fuzzy'].includes(p.mode) ? p.mode : 'on',
    radius: num(p.radius, 0.5, 50, 3),
  };
}

export function normalizeSize(raw) {
  const w = num(raw?.w, 0, 50000, 0);
  const h = num(raw?.h, 0, 50000, 0);
  return w >= 16 && h >= 16 ? { w: Math.round(w), h: Math.round(h) } : null;
}

// Mapa con todos sus campos ya limpios (para calcular la visión).
export function normalizedMap(map) {
  return {
    fog: normalizeFog(map.fog), walls: normalizeWalls(map.walls), lights: normalizeLights(map.lights),
    grid: normalizeGrid(map.grid), size: normalizeSize(map.size),
  };
}

// Visión actual del mapa (o null sin niebla): la de todo el grupo junto. Con
// visión individual lleva además, sin salir en el JSON, la de cada jugador
// (vision.byUser) y su explorado propio (explored.users). Si hay que recordar
// lo explorado y ha cambiado, se guarda.
export async function mapVision(map, tokens) {
  const nm = normalizedMap(map);
  const toks = tokens.map(t => ({ ...t, light: normalizeTokenLight(t.light) }));
  const vision = computeVision(nm, toks);
  if (!vision) return null;
  let byUser = null;
  if (!nm.fog.shared) {
    byUser = {};
    const owners = [...new Set(toks.filter(t => t.kind === 'pc' && t.owner).map(t => t.owner))];
    for (const u of owners) byUser[u] = computeVision(nm, toks.filter(t => t.kind !== 'pc' || t.owner === u));
  }
  Object.defineProperty(vision, 'byUser', { value: byUser, enumerable: false });
  if (nm.fog.explore) {
    const raw = map.explored && typeof map.explored === 'object' ? map.explored : null;
    const { explored, changed: changedAll } = markExplored(raw, vision, nm.size, nm.grid);
    let changed = changedAll;
    const users = { ...(raw?.users || {}) };
    for (const [u, v] of Object.entries(byUser || {})) {
      const r = markExplored(raw ? { ...raw, data: users[u] } : null, v, nm.size, nm.grid);
      if (r.changed || users[u] !== r.explored.data) { users[u] = r.explored.data; changed = changed || r.changed; }
    }
    if (changed) {
      const next = Object.keys(users).length ? { ...explored, users } : explored;
      check(await db().from('battle_maps').update({ explored: next }).eq('id', map.id));
      map.explored = next;
    }
  }
  return vision;
}

// La visión que corresponde a cada uno: el DM y la visión compartida ven la de
// todo el grupo; con visión individual, cada jugador la de sus PJ (sin PJ en el
// mapa, solo lo que el DM haya revelado). La vista «como jugador» genérica usa
// la del grupo.
export function visionFor(vision, member) {
  if (!vision || member.role === 'dm' || !vision.byUser || member.username === ANY_PLAYER) return vision;
  return vision.byUser[member.username] || { polygons: [], lit: [], sight: [], reveals: vision.reveals, hides: vision.hides };
}

function exploredFor(map, member) {
  const e = map.explored;
  if (!e || typeof e !== 'object') return null;
  const { users, ...all } = e;
  const fog = normalizeFog(map.fog);
  if (fog.shared || member.role === 'dm' || member.username === ANY_PLAYER) return all;
  return users?.[member.username] ? { ...all, data: users[member.username] } : null;
}

// La versión depende solo de la imagen: cambiar la niebla o la cuadrícula no
// debe hacer que el navegador vuelva a cargarla.
export function mapImageUrl(map) {
  if (!map.image_path) return null;
  const v = crypto.createHash('sha1').update(map.image_path).digest('hex').slice(0, 10);
  return `/api/campaigns/${encodeURIComponent(map.campaign_id)}/maps/${map.id}/image?v=${v}`;
}

// Lo que recibe cada uno. Los jugadores no reciben paredes, luces ni formas:
// solo lo que ya se ve (los polígonos de visión) y lo explorado.
export function mapPayload(map, member, vision = null) {
  const dm = member.role === 'dm';
  const nm = normalizedMap(map);
  return {
    id: map.id,
    name: map.name,
    imageUrl: mapImageUrl(map),
    grid: nm.grid,
    fog: dm ? nm.fog : { enabled: nm.fog.enabled, explore: nm.fog.explore, pcVision: nm.fog.pcVision, shared: nm.fog.shared },
    ...(dm ? { walls: nm.walls, lights: nm.lights } : {}),
    size: nm.size,
    pings: normalizePings(map.pings),
    vision: visionFor(vision, member) || null,
    explored: nm.fog.enabled && nm.fog.explore ? exploredFor(map, member) : null,
    encounterId: dm ? map.encounter_id : undefined,
    updatedAt: map.updated_at,
  };
}

// Las fichas de enemigo usan la imagen de su página de la wiki («wiki:nombre»);
// se sirve por la ficha para que los jugadores la vean aunque la página sea secreta.
export function tokenImageUrl(t, campaignId) {
  if (!t.image) return null;
  if (t.image.startsWith('wiki:')) {
    return `/api/campaigns/${encodeURIComponent(campaignId)}/maps/${t.map_id}/tokens/${t.id}/image`;
  }
  return t.image;
}

export function tokenPayload(t, campaignId) {
  return {
    id: t.id,
    kind: t.kind,
    label: t.label,
    color: t.color,
    image: tokenImageUrl(t, campaignId),
    owner: t.owner,
    combatantId: t.combatant_id,
    x: t.x,
    y: t.y,
    size: t.size,
    hidden: t.hidden,
    defeated: t.defeated,
    movement: t.movement === null || t.movement === undefined ? null : Number(t.movement),
    light: normalizeTokenLight(t.light),
  };
}

// ¿La ven los jugadores? Ocultas nunca; los PJ siempre; el resto, si está a la vista.
export const playersSee = (t, vision) => !t.hidden && (t.kind === 'pc' || isVisibleAt({ x: t.x, y: t.y }, vision));

// Los jugadores no reciben las fichas ocultas ni las que están fuera de la vista.
export const visibleTokens = (tokens, member, vision = null) =>
  (member.role === 'dm' ? tokens : tokens.filter(t => playersSee(t, visionFor(vision, member)))).map(t => tokenPayload(t, member.campaignId));

export async function requireMap(member, id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Mapa no encontrado');
  const map = check(await db().from('battle_maps').select(MAP_COLUMNS).eq('id', id).eq('campaign_id', member.campaignId).maybeSingle());
  if (!map) throw new HttpError(404, 'Mapa no encontrado');
  // Los jugadores solo pueden ver el mapa del combate en curso.
  if (member.role !== 'dm') {
    const c = check(await db().from('campaigns').select('active_map_id').eq('id', member.campaignId).single());
    if (c.active_map_id !== map.id) throw new HttpError(404, 'Ahora no hay combate en este mapa');
  }
  return map;
}

export async function loadTokens(mapId) {
  return check(await db().from('map_tokens').select(TOKEN_COLUMNS).eq('map_id', mapId).order('updated_at', { ascending: true }));
}

export function sanitizeTokenInput(b, { dm }) {
  const out = {};
  if (b.x !== undefined) out.x = num(b.x, -100000, 100000, 0);
  if (b.y !== undefined) out.y = num(b.y, -100000, 100000, 0);
  // Movimiento y luz: el DM y el dueño de la ficha.
  if (b.movement !== undefined) out.movement = b.movement === null || b.movement === '' ? null : num(b.movement, 0, 10000, null);
  if (b.light !== undefined) out.light = normalizeTokenLight(b.light);
  if (!dm) return out;
  if (b.label !== undefined) out.label = String(b.label || '').trim().slice(0, 60);
  if (b.color !== undefined) out.color = colorByKey(b.color) ? b.color : null;
  if (b.image !== undefined) {
    const img = String(b.image || '').trim();
    out.image = /^(https:\/\/|\/api\/)[^\s"'<>]+$/.test(img) && img.length < 2000 ? img : null;
  }
  if (b.size !== undefined) out.size = num(b.size, 0.25, 10, 1);
  if (b.hidden !== undefined) out.hidden = b.hidden === true;
  if (b.defeated !== undefined) out.defeated = b.defeated === true;
  return out;
}

// Centro de la casilla más cercana (si hay cuadrícula).
export function snapPoint(x, y, gridRaw) {
  const g = normalizeGrid(gridRaw);
  if (!g.enabled) return { x, y };
  const snap = (v, off) => off + (Math.floor((v - off) / g.size) + 0.5) * g.size;
  return { x: snap(x, g.offsetX), y: snap(y, g.offsetY) };
}

// Coloca n fichas en filas de 6 a partir de un punto, una por casilla.
export function layout(n, start, gridRaw) {
  const size = normalizeGrid(gridRaw).size;
  return Array.from({ length: n }, (_, i) => snapPoint(start.x + (i % 6) * size, start.y + Math.floor(i / 6) * size, gridRaw));
}

// Fichas de los PJ: una por jugador, con la imagen de su personaje principal
// (o su foto de perfil). Devuelve las que faltan en el mapa.
export async function missingPlayerTokens(map, existing, start = { x: 100, y: 100 }) {
  const members = await loadMembers(map.campaign_id);
  const have = new Set(existing.filter(t => t.kind === 'pc').map(t => t.owner));
  const missing = members.filter(m => m.role === 'player' && !have.has(m.username));
  const spots = layout(missing.length, start, map.grid);
  // El movimiento de cada PJ (el último que puso su jugador).
  const moves = missing.length
    ? Object.fromEntries(check(await db().from('campaign_members').select('username, movement').eq('campaign_id', map.campaign_id))
      .map(r => [r.username, r.movement === null ? null : Number(r.movement)]))
    : {};
  return missing
    .map((m, i) => ({
      map_id: map.id,
      kind: 'pc',
      owner: m.username,
      label: m.mainCharacter?.name || m.username,
      image: m.mainCharacter?.imageUrl || m.avatarUrl || null,
      color: null,
      movement: moves[m.username] ?? null,
      x: spots[i].x,
      y: spots[i].y,
    }));
}

// Retrato de cada enemigo: la primera imagen de su página de la wiki.
export async function enemyImages(campaignId, slugs) {
  const unique = [...new Set(slugs.filter(Boolean))];
  if (!unique.length) return {};
  const pages = check(await db().from('pages').select('slug, content').eq('campaign_id', campaignId).in('slug', unique));
  return Object.fromEntries(pages.map(p => {
    const name = firstImageName(contentForRole(p.content, 'player')) || firstImageName(p.content);
    return [p.slug, name ? `wiki:${name}` : null];
  }));
}

// Los enemigos del combate son las fichas de su mapa. Tras guardar el combate:
//   · enemigo nuevo → ficha nueva (cerca de «spawn», el centro de lo que ve el DM)
//   · enemigo quitado → se quita su ficha
//   · nombre, color o 0 PV → se actualiza la ficha
// Devuelve true si algo cambió (y lo anuncia en tiempo real).
export async function syncEncounterTokens(campaignId, encounterId, combatants, spawn, broadcastFn) {
  const map = check(await db().from('battle_maps').select(MAP_COLUMNS).eq('encounter_id', encounterId).maybeSingle());
  if (!map) return false;
  const tokens = check(await db().from('map_tokens').select(TOKEN_COLUMNS).eq('map_id', map.id));
  const enemyTokens = tokens.filter(t => t.combatant_id);
  const byCombatant = new Map(enemyTokens.map(t => [t.combatant_id, t]));
  const ids = new Set(combatants.map(c => c.id));
  let changed = false;

  // Quitados
  const gone = enemyTokens.filter(t => !ids.has(t.combatant_id)).map(t => t.id);
  if (gone.length) { check(await db().from('map_tokens').delete().in('id', gone)); changed = true; }

  // Nuevos
  const fresh = combatants.filter(c => !byCombatant.has(c.id));
  if (fresh.length) {
    const images = await enemyImages(campaignId, fresh.map(c => c.slug));
    const g = normalizeGrid(map.grid);
    const start = spawn && Number.isFinite(Number(spawn.x)) && Number.isFinite(Number(spawn.y))
      ? { x: Number(spawn.x) - g.size, y: Number(spawn.y) - g.size }
      : { x: g.offsetX + g.size * 3, y: g.offsetY + g.size * 3 };
    const spots = layout(fresh.length, start, map.grid);
    check(await db().from('map_tokens').insert(fresh.map((c, i) => ({
      map_id: map.id, kind: 'enemy', combatant_id: c.id, label: c.name, color: c.color, movement: c.movement ?? null,
      image: c.slug ? images[c.slug] || null : null, defeated: c.hp <= 0, x: spots[i].x, y: spots[i].y,
    }))));
    changed = true;
  }

  // Cambiados
  for (const c of combatants) {
    const t = byCombatant.get(c.id);
    if (!t) continue;
    const patch = {};
    if (t.label !== c.name) patch.label = c.name;
    if ((t.color || null) !== (c.color || null)) patch.color = c.color || null;
    if (t.defeated !== (c.hp <= 0)) patch.defeated = c.hp <= 0;
    const mv = c.movement ?? null;
    if ((t.movement === null || t.movement === undefined ? null : Number(t.movement)) !== mv) patch.movement = mv;
    if (Object.keys(patch).length) {
      check(await db().from('map_tokens').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', t.id));
      changed = true;
    }
  }

  if (changed && broadcastFn) await broadcastFn(campaignId, 'tokens', { mapId: map.id });
  return changed;
}

// Crea el mapa de un combate (vacío o copiando otro).
export async function createEncounterMap(campaignId, encounterId, name, copyFrom = null) {
  const row = { campaign_id: campaignId, encounter_id: encounterId, name };
  if (copyFrom) Object.assign(row, { image_path: copyFrom.image_path, grid: copyFrom.grid, fog: copyFrom.fog, walls: copyFrom.walls || [], lights: copyFrom.lights || [], size: copyFrom.size || null });
  return check(await db().from('battle_maps').insert(row).select(MAP_COLUMNS).single());
}

// Borra la imagen de un mapa solo si ningún otro mapa la usa.
export async function releaseMapImage(path, removeFn) {
  if (!path || /^https?:/.test(path)) return;
  const others = check(await db().from('battle_maps').select('id').eq('image_path', path));
  if (!others.length) await removeFn(path).catch(() => {});
}
