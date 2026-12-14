// Sesiones de juego: quedadas (votar fecha), calendario y diario. Solo servidor.

import { HttpError, db, check } from './api';
import { contentForRole, normalizeSlug } from './wiki';
import { notify } from './notify';

export const SESSION_COLUMNS =
  'id, campaign_id, number, title, status, scheduled_at, duration_min, location, summary, dm_notes, page_slugs, created_at, updated_at';
export const STATUSES = ['poll', 'scheduled', 'done', 'cancelled'];
const UUID_RE = /^[0-9a-f-]{36}$/i;
const text = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
export const MAX_SLOTS = 20;

export function parseDate(v, field = 'la fecha') {
  if (v === null || v === undefined || v === '') return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `${field} no es válida`);
  const y = d.getUTCFullYear();
  if (y < 2000 || y > 2200) throw new HttpError(400, `${field} no es válida`);
  return d.toISOString();
}

// Fecha legible para los avisos, en la zona horaria de quien hace el cambio.
export function dateLabel(iso, tz) {
  const opts = { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' };
  try { return new Date(iso).toLocaleString('es-ES', { ...opts, timeZone: tz || 'Atlantic/Canary' }); }
  catch { return new Date(iso).toLocaleString('es-ES', { ...opts, timeZone: 'UTC' }); }
}

export const sessionName = s => [s.number != null ? `Sesión ${s.number}` : 'Sesión', s.title].filter(Boolean).join(' · ');

export async function requireSession(member, id) {
  if (typeof id !== 'string' || !UUID_RE.test(id)) throw new HttpError(404, 'Sesión no encontrada');
  const s = check(
    await db().from('game_sessions').select(SESSION_COLUMNS).eq('id', id).eq('campaign_id', member.campaignId).maybeSingle()
  );
  if (!s) throw new HttpError(404, 'Sesión no encontrada');
  return s;
}

// Fechas propuestas y votos de varias sesiones.
export async function loadSlots(sessionIds) {
  if (!sessionIds.length) return new Map();
  const slots = check(
    await db().from('session_slots').select('id, session_id, starts_at').in('session_id', sessionIds).order('starts_at', { ascending: true })
  );
  const votes = slots.length
    ? check(await db().from('session_votes').select('slot_id, username, answer').in('slot_id', slots.map(s => s.id)))
    : [];
  const bySlot = new Map();
  for (const v of votes) {
    if (!bySlot.has(v.slot_id)) bySlot.set(v.slot_id, {});
    bySlot.get(v.slot_id)[v.username] = v.answer;
  }
  const out = new Map();
  for (const s of slots) {
    if (!out.has(s.session_id)) out.set(s.session_id, []);
    out.get(s.session_id).push({ id: s.id, startsAt: s.starts_at, votes: bySlot.get(s.id) || {} });
  }
  return out;
}

export function sessionPayload(s, member, slots = []) {
  const isDM = member.role === 'dm';
  return {
    id: s.id,
    number: s.number,
    title: s.title || '',
    status: s.status,
    scheduledAt: s.scheduled_at,
    durationMin: s.duration_min,
    location: s.location || '',
    summary: contentForRole(s.summary || '', member.role),
    ...(isDM ? { dmNotes: s.dm_notes || '' } : {}),
    pageSlugs: s.page_slugs || [],
    slots,
    updatedAt: s.updated_at,
  };
}

export async function nextNumber(campaignId) {
  const rows = check(await db().from('game_sessions').select('number').eq('campaign_id', campaignId));
  return rows.reduce((m, r) => Math.max(m, r.number || 0), 0) + 1;
}

export function parseCommon(body) {
  const out = {};
  if (body.title !== undefined) out.title = text(body.title, 120);
  if (body.number !== undefined) {
    if (body.number === null || body.number === '') out.number = null;
    else {
      const n = Number(body.number);
      if (!Number.isInteger(n) || n < 0 || n > 100000) throw new HttpError(400, 'El número de sesión no es válido');
      out.number = n;
    }
  }
  if (body.location !== undefined) out.location = text(body.location, 200) || null;
  if (body.durationMin !== undefined) {
    if (body.durationMin === null || body.durationMin === '') out.duration_min = null;
    else {
      const n = Math.round(Number(body.durationMin));
      if (!Number.isFinite(n) || n < 15 || n > 1440) throw new HttpError(400, 'La duración tiene que estar entre 15 min y 24 h');
      out.duration_min = n;
    }
  }
  if (body.summary !== undefined) out.summary = text(body.summary, 50000) || null;
  if (body.dmNotes !== undefined) out.dm_notes = text(body.dmNotes, 50000) || null;
  if (body.pageSlugs !== undefined) {
    out.page_slugs = Array.isArray(body.pageSlugs)
      ? [...new Set(body.pageSlugs.map(x => normalizeSlug(String(x))).filter(Boolean))].slice(0, 40)
      : [];
  }
  return out;
}

export function parseSlots(list) {
  if (!Array.isArray(list)) return [];
  const iso = [...new Set(list.map(v => parseDate(v, 'Una de las fechas')).filter(Boolean))];
  if (iso.length > MAX_SLOTS) throw new HttpError(400, `Como mucho ${MAX_SLOTS} fechas por votación`);
  return iso;
}

export async function players(campaignId) {
  return check(
    await db().from('campaign_members').select('username').eq('campaign_id', campaignId).eq('role', 'player')
  ).map(m => m.username);
}

export async function dms(campaignId) {
  return check(
    await db().from('campaign_members').select('username').eq('campaign_id', campaignId).eq('role', 'dm')
  ).map(m => m.username);
}

export async function notifyPlayers(campaignId, s, { title, body = '' }) {
  await notify({
    usernames: await players(campaignId), campaignId, kind: 'session', title, body,
    link: `/c/${encodeURIComponent(campaignId)}/sesiones/${s.id}`, ref: `session:${s.id}`,
  });
}
