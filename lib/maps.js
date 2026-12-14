// Mapas de combate: validación y respuestas. Solo servidor.

import crypto from 'crypto';
import { HttpError, db, check } from './api';
import { loadMembers } from './members';
import { colorByKey } from './enemies';
import { contentForRole, firstImageName } from './wiki';

export const MAP_COLUMNS = 'id, campaign_id, name, image_path, grid, fog, encounter_id, updated_at';
export const TOKEN_COLUMNS = 'id, map_id, kind, label, color, image, owner, combatant_id, x, y, size, hidden, defeated, updated_at';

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

export function normalizeFog(raw, prev = {}) {
  const f = { ...prev, ...(raw && typeof raw === 'object' ? raw : {}) };
  const rects = Array.isArray(f.revealed) ? f.revealed : [];
  return {
    enabled: f.enabled === true,
    revealed: rects.slice(0, 400).map(r => ({
      x: num(r?.x, -100000, 100000, 0),
      y: num(r?.y, -100000, 100000, 0),
      w: num(r?.w, 0, 100000, 0),
      h: num(r?.h, 0, 100000, 0),
    })).filter(r => r.w > 0 && r.h > 0),
  };
}

// La versión depende solo de la imagen: cambiar la niebla o la cuadrícula no
// debe hacer que el navegador vuelva a cargarla.
export function mapImageUrl(map) {
  if (!map.image_path) return null;
  const v = crypto.createHash('sha1').update(map.image_path).digest('hex').slice(0, 10);
  return `/api/campaigns/${encodeURIComponent(map.campaign_id)}/maps/${map.id}/image?v=${v}`;
}

export function mapPayload(map, member) {
  return {
    id: map.id,
    name: map.name,
    imageUrl: mapImageUrl(map),
    grid: normalizeGrid(map.grid),
    fog: normalizeFog(map.fog),
    encounterId: member.role === 'dm' ? map.encounter_id : undefined,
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
  };
}

// Los jugadores no reciben las fichas ocultas.
export const visibleTokens = (tokens, member) =>
  (member.role === 'dm' ? tokens : tokens.filter(t => !t.hidden)).map(t => tokenPayload(t, member.campaignId));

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
  return missing
    .map((m, i) => ({
      map_id: map.id,
      kind: 'pc',
      owner: m.username,
      label: m.mainCharacter?.name || m.username,
      image: m.mainCharacter?.imageUrl || m.avatarUrl || null,
      color: null,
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
      map_id: map.id, kind: 'enemy', combatant_id: c.id, label: c.name, color: c.color,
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
  if (copyFrom) Object.assign(row, { image_path: copyFrom.image_path, grid: copyFrom.grid, fog: copyFrom.fog });
  return check(await db().from('battle_maps').insert(row).select(MAP_COLUMNS).single());
}

// Borra la imagen de un mapa solo si ningún otro mapa la usa.
export async function releaseMapImage(path, removeFn) {
  if (!path || /^https?:/.test(path)) return;
  const others = check(await db().from('battle_maps').select('id').eq('image_path', path));
  if (!others.length) await removeFn(path).catch(() => {});
}
