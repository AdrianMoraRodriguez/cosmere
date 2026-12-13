// Línea temporal de la campaña. Solo servidor.

import { HttpError, db, check } from './api';
import { canViewPage, contentForRole, normalizeSlug } from './wiki';
import { imageVersion } from './media';

export const EVENT_SELECT =
  'id, campaign_id, title, date_label, sort_key, era, tags, description, image, page_slugs, visibility, allowed_users, revealed_at, created_at, updated_at';

export function eventPayload(e, member) {
  const isDM = member.role === 'dm';
  return {
    id: e.id,
    title: e.title,
    dateLabel: e.date_label || '',
    sortKey: e.sort_key,
    era: e.era || '',
    tags: e.tags || [],
    description: contentForRole(e.description || '', member.role),
    imageUrl: e.image
      ? `/api/campaigns/${encodeURIComponent(e.campaign_id)}/timeline/${e.id}/image?v=${imageVersion(e.image)}`
      : null,
    pageSlugs: e.page_slugs || [],
    visibility: e.visibility,
    ...(isDM ? { allowedUsers: e.allowed_users || [] } : {}),
  };
}

export async function requireEvent(member, id, { dm = false } = {}) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Evento no encontrado');
  const e = check(
    await db().from('timeline_events').select(EVENT_SELECT).eq('id', id).eq('campaign_id', member.campaignId).maybeSingle()
  );
  if (!e || !canViewPage(e, member) || (dm && member.role !== 'dm')) throw new HttpError(404, 'Evento no encontrado');
  return e;
}

const text = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);

export async function parseEventInput(body, campaignId) {
  const title = text(body?.title, 120);
  if (!title) throw new HttpError(400, 'Ponle un título al evento');
  const sortRaw = body?.sortKey;
  const sortKey = sortRaw === '' || sortRaw === null || sortRaw === undefined ? null : Number(sortRaw);
  if (sortKey !== null && !Number.isFinite(sortKey)) throw new HttpError(400, 'El orden tiene que ser un número');
  const visibility = ['all', 'dm', 'players'].includes(body?.visibility) ? body.visibility : 'all';

  let allowed = [];
  if (visibility === 'players' && Array.isArray(body?.allowedUsers)) {
    const members = check(
      await db().from('campaign_members').select('username').eq('campaign_id', campaignId)
    ).map(m => m.username);
    allowed = [...new Set(body.allowedUsers.map(String))].filter(u => members.includes(u));
  }
  const tags = Array.isArray(body?.tags)
    ? [...new Set(body.tags.map(t => text(t, 30)).filter(Boolean))].slice(0, 12)
    : [];
  const pageSlugs = Array.isArray(body?.pageSlugs)
    ? [...new Set(body.pageSlugs.map(s => normalizeSlug(s)).filter(Boolean))].slice(0, 20)
    : [];

  return {
    title,
    date_label: text(body?.dateLabel, 80) || null,
    sort_key: sortKey,
    era: text(body?.era, 60) || null,
    tags,
    description: text(body?.description, 20000) || null,
    page_slugs: pageSlugs,
    visibility,
    allowed_users: visibility === 'players' ? allowed : [],
  };
}
