// Lógica de páginas compartida por las API routes. Solo servidor.

import { HttpError, db, check } from './api';
import { canViewPage, contentForRole, firstImageName, imageUrl, normalizeSlug } from './wiki';
import { normalizeEnemy } from './enemies';

export const PAGE_META_COLUMNS =
  'id, slug, title, visibility, allowed_users, spoilers, is_index, is_subindex, kind, enemy, source, conflict, updated_at, updated_by';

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
