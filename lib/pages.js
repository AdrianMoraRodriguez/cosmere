// Lógica de páginas compartida por las API routes. Solo servidor.

import { HttpError, db, check } from './api';
import { canViewPage, contentForRole, firstImageName, imageUrl, normalizeSlug } from './wiki';
import crypto from 'crypto';
import { normalizeEnemy } from './enemies';

export const PAGE_META_COLUMNS =
  'id, slug, title, visibility, allowed_users, spoilers, is_index, is_subindex, kind, enemy, appearance, source, conflict, updated_at, updated_by';

// Metadatos que se mandan al navegador. Los jugadores no ven a quién más se
// le ha dado acceso ni datos de sincronización.
export function pageMeta(page, member, filteredContent) {
  const base = {
    slug: page.slug,
    title: page.title,
    visibility: page.visibility,
    spoilers: page.spoilers,
    is_index: page.is_index,
    is_subindex: page.is_subindex,
    kind: page.kind || 'page',
    updated_at: page.updated_at,
  };
  const look = appearancePayload(page, member.campaignId);
  if (look) base.appearance = look;
  if (filteredContent !== undefined) {
    const img = firstImageName(filteredContent);
    base.image = img ? imageUrl(member.campaignId, img) : null;
  }
  if (member.role === 'dm') {
    Object.assign(base, {
      allowed_users: page.allowed_users,
      source: page.source,
      conflict: page.conflict,
      updated_by: page.updated_by,
    });
    // Los datos de combate de un enemigo solo los ve el DM.
    if (page.kind === 'enemy') base.enemy = normalizeEnemy(page.enemy);
  }
  return base;
}

// ── Apariencia en el índice (icono, subtítulo, sección) ──────────────────────

const ICON_TYPES = ['builtin', 'emoji', 'image'];
export const BUILTIN_ICON_RE = /^[a-z]{2,20}$/;

export function normalizeAppearance(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  const icon = raw.icon;
  if (icon && ICON_TYPES.includes(icon.type)) {
    if (icon.type === 'builtin' && BUILTIN_ICON_RE.test(String(icon.value || ''))) out.icon = { type: 'builtin', value: icon.value };
    if (icon.type === 'emoji') {
      const v = String(icon.value || '').trim().slice(0, 16);
      if (v) out.icon = { type: 'emoji', value: v };
    }
    if (icon.type === 'image' && typeof icon.path === 'string' && icon.path) out.icon = { type: 'image', path: icon.path, tint: icon.tint !== false };
  }
  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (subtitle) out.subtitle = subtitle;
  if (raw.section === 'main' || raw.section === 'more') out.section = raw.section;
  return Object.keys(out).length ? out : null;
}

export function pageIconUrl(campaignId, slug, path) {
  const v = crypto.createHash('sha1').update(path).digest('hex').slice(0, 10);
  return `/api/campaigns/${encodeURIComponent(campaignId)}/page-appearance?slug=${encodeURIComponent(slug)}&v=${v}`;
}

// Lo que llega al navegador (sin la ruta interna de Storage).
export function appearancePayload(page, campaignId) {
  const a = normalizeAppearance(page.appearance);
  if (!a) return null;
  if (a.icon?.type === 'image') a.icon = { type: 'image', url: pageIconUrl(campaignId, page.slug, a.icon.path), tint: a.icon.tint };
  return a;
}

export async function loadPage(campaignId, slug, columns = '*') {
  return check(
    await db().from('pages').select(columns).eq('campaign_id', campaignId).eq('slug', slug).maybeSingle()
  );
}

// Página visible para el miembro, o 404 (también si existe pero no puede verla).
export async function requireVisiblePage(member, slug) {
  const clean = normalizeSlug(slug);
  if (!clean) throw new HttpError(404, 'Página no encontrada');
  const page = await loadPage(member.campaignId, clean);
  if (!page || !canViewPage(page, member)) throw new HttpError(404, 'Página no encontrada');
  return page;
}

export function viewPayload(page, member) {
  const content = contentForRole(page.content, member.role);
  return { ...pageMeta(page, member, content), content };
}

// Valida los campos editables de una página que llegan del editor.
export async function parsePageInput(body, campaignId) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) throw new HttpError(400, 'La página necesita un título');
  if (title.length > 200) throw new HttpError(400, 'El título es demasiado largo');

  const content = typeof body.content === 'string' ? body.content : '';
  if (content.length > 500000) throw new HttpError(400, 'La página es demasiado larga');

  const visibility = ['all', 'dm', 'players'].includes(body.visibility) ? body.visibility : 'all';

  let allowedUsers = [];
  if (visibility === 'players') {
    const requested = Array.isArray(body.allowedUsers) ? body.allowedUsers.filter(u => typeof u === 'string') : [];
    if (requested.length) {
      const members = check(
        await db().from('campaign_members').select('username').eq('campaign_id', campaignId).in('username', requested)
      );
      allowedUsers = members.map(m => m.username);
    }
  }

  return {
    title,
    content,
    visibility,
    allowed_users: allowedUsers,
    spoilers: body.spoilers === true,
    is_index: body.isIndex === true,
    is_subindex: body.isSubindex === true,
    kind: body.kind === 'enemy' ? 'enemy' : 'page',
    enemy: body.kind === 'enemy' ? normalizeEnemy(body.enemy) : {},
  };
}
