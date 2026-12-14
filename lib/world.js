// Mapas del mundo (con chinchetas). Solo servidor.
//
// Las posiciones (chinchetas, grupo, ruta) se guardan como fracciones de la
// imagen (0–1): así no dependen de su tamaño y sobreviven a cambiarla por una
// versión con más resolución.

import crypto from 'crypto';
import { HttpError, db, check } from './api';
import { canViewPage, normalizeSlug } from './wiki';
import { notify } from './notify';

export const WORLD_COLUMNS =
  'id, campaign_id, name, description, image_path, visibility, allowed_users, party, route, sort_order, created_at, updated_at';
export const PIN_COLUMNS = 'id, map_id, campaign_id, x, y, label, icon, color, page_slug, target_map_id, note, hidden, updated_at';

const UUID_RE = /^[0-9a-f-]{36}$/i;
const frac = v => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : null;
};
const text = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const COLOR_RE = /^#[0-9a-f]{6}$/i;
export const MAX_ROUTE = 500;

export function worldImageUrl(map) {
  if (!map.image_path) return null;
  const v = crypto.createHash('sha1').update(map.image_path).digest('hex').slice(0, 10);
  return `/api/campaigns/${encodeURIComponent(map.campaign_id)}/world/${map.id}/image?v=${v}`;
}

export function normalizeParty(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = frac(raw.x);
  const y = frac(raw.y);
  if (x === null || y === null) return null;
  return { x, y, visible: raw.visible !== false };
}

export function normalizeRoute(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-MAX_ROUTE).map(p => ({ x: frac(p?.x), y: frac(p?.y) })).filter(p => p.x !== null && p.y !== null);
}

export function canViewWorld(map, member) {
  return canViewPage(map, member);
}

export function worldPayload(map, member, { pinCount } = {}) {
  const isDM = member.role === 'dm';
  const party = normalizeParty(map.party);
  const showParty = party && (isDM || party.visible);
  return {
    id: map.id,
    name: map.name,
    description: map.description || '',
    imageUrl: worldImageUrl(map),
    visibility: map.visibility,
    ...(isDM ? { allowedUsers: map.allowed_users || [] } : {}),
    party: showParty ? party : null,
    route: showParty ? normalizeRoute(map.route) : [],
    ...(pinCount !== undefined ? { pinCount } : {}),
    updatedAt: map.updated_at,
  };
}

// Chincheta para quien la mira. Los enlaces (página, otro mapa) solo si puede
// ver el destino.
export function pinPayload(pin, member, viewablePages, viewableMaps = new Map()) {
  const isDM = member.role === 'dm';
  const linked = pin.page_slug && (isDM || viewablePages.has(pin.page_slug)) ? pin.page_slug : null;
  const target = pin.target_map_id && viewableMaps.get(pin.target_map_id);
  return {
    id: pin.id,
    x: pin.x,
    y: pin.y,
    label: pin.label,
    icon: pin.icon || '📍',
    color: pin.color || null,
    pageSlug: linked,
    targetMap: target ? { id: target.id, name: target.name } : null,
    note: pin.note || '',
    ...(isDM ? { hidden: pin.hidden } : {}),
  };
}

// Páginas de la campaña que puede ver este miembro (solo las que se piden).
export async function viewableSlugs(member, slugs) {
  const wanted = [...new Set(slugs.filter(Boolean))];
  if (!wanted.length) return new Set();
  const rows = check(
    await db().from('pages').select('slug, visibility, allowed_users').eq('campaign_id', member.campaignId).in('slug', wanted)
  );
  return new Set(rows.filter(p => canViewPage(p, member)).map(p => p.slug));
}

export async function requireWorld(member, id) {
  if (typeof id !== 'string' || !UUID_RE.test(id)) throw new HttpError(404, 'Mapa no encontrado');
  const map = check(
    await db().from('world_maps').select(WORLD_COLUMNS).eq('id', id).eq('campaign_id', member.campaignId).maybeSingle()
  );
  if (!map || !canViewWorld(map, member)) throw new HttpError(404, 'Mapa no encontrado');
  return map;
}

export async function requirePin(map, pid) {
  if (typeof pid !== 'string' || !UUID_RE.test(pid)) throw new HttpError(404, 'Chincheta no encontrada');
  const pin = check(await db().from('world_pins').select(PIN_COLUMNS).eq('id', pid).eq('map_id', map.id).maybeSingle());
  if (!pin) throw new HttpError(404, 'Chincheta no encontrada');
  return pin;
}

// Visibilidad del mapa (como la de las páginas).
export async function parseVisibility(body, campaignId) {
  const visibility = ['all', 'dm', 'players'].includes(body?.visibility) ? body.visibility : 'dm';
  let allowed = [];
  if (visibility === 'players' && Array.isArray(body?.allowedUsers)) {
    const members = check(await db().from('campaign_members').select('username').eq('campaign_id', campaignId))
      .map(m => m.username);
    allowed = [...new Set(body.allowedUsers.map(String))].filter(u => members.includes(u));
  }
  return { visibility, allowed_users: visibility === 'players' ? allowed : [] };
}

export function parsePinInput(body, { partial = false } = {}) {
  const out = {};
  if (!partial || body.x !== undefined) {
    const x = frac(body.x);
    if (x === null) throw new HttpError(400, 'Posición no válida');
    out.x = x;
  }
  if (!partial || body.y !== undefined) {
    const y = frac(body.y);
    if (y === null) throw new HttpError(400, 'Posición no válida');
    out.y = y;
  }
  if (!partial || body.label !== undefined) {
    const label = text(body.label, 80);
    if (!label) throw new HttpError(400, 'Ponle nombre al lugar');
    out.label = label;
  }
  if (!partial || body.icon !== undefined) out.icon = text(body.icon, 16) || '📍';
  if (!partial || body.color !== undefined) out.color = COLOR_RE.test(String(body.color || '')) ? body.color : null;
  if (!partial || body.pageSlug !== undefined) out.page_slug = body.pageSlug ? normalizeSlug(body.pageSlug) || null : null;
  if (!partial || body.targetMapId !== undefined) {
    const t = body.targetMapId ? String(body.targetMapId) : null;
    if (t && !UUID_RE.test(t)) throw new HttpError(400, 'Mapa de destino no válido');
    out.target_map_id = t;
  }
  if (!partial || body.note !== undefined) out.note = text(body.note, 2000) || null;
  if (!partial || body.hidden !== undefined) out.hidden = body.hidden === true;
  return out;
}

// Jugadores que pueden ver el mapa (para avisarles).
export async function worldAudience(map) {
  const players = check(
    await db().from('campaign_members').select('username').eq('campaign_id', map.campaign_id).eq('role', 'player')
  ).map(m => m.username);
  if (map.visibility === 'all') return players;
  if (map.visibility === 'players') return players.filter(u => (map.allowed_users || []).includes(u));
  return [];
}

// Aviso de «nuevo lugar» a quien puede ver el mapa (sustituye al anterior sin leer).
export async function notifyPin(member, map, pin) {
  await notify({
    usernames: await worldAudience(map), campaignId: member.campaignId, kind: 'world',
    title: `${pin.icon || '📍'} Nuevo lugar: ${pin.label}`, body: `En el mapa «${map.name}»`,
    link: `/c/${encodeURIComponent(member.campaignId)}/mundo?mapa=${map.id}&lugar=${pin.id}`,
    ref: `world:${map.id}`,
  });
}

// Mapas de la campaña que puede ver este miembro (id → fila).
export async function viewableWorlds(member) {
  const maps = check(await db().from('world_maps').select('id, name, visibility, allowed_users').eq('campaign_id', member.campaignId));
  return new Map(maps.filter(m => canViewWorld(m, member)).map(m => [m.id, m]));
}

// El destino de una chincheta tiene que ser otro mapa de la misma campaña.
export async function checkTarget(member, map, targetId) {
  if (!targetId) return;
  if (targetId === map.id) throw new HttpError(400, 'Un lugar no puede llevar a su propio mapa');
  const t = check(await db().from('world_maps').select('id').eq('id', targetId).eq('campaign_id', member.campaignId).maybeSingle());
  if (!t) throw new HttpError(400, 'Ese mapa no existe');
}
