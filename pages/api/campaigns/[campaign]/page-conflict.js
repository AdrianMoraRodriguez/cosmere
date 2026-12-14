import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { normalizeEnemy } from '../../../../lib/enemies';
import { normalizeSlug } from '../../../../lib/wiki';
import { loadPage } from '../../../../lib/pages';

// Resolver un conflicto de sincronización (DM):
//   keep: 'obsidian' → se queda la versión del vault
//   keep: 'web'      → se queda la versión editada en la web
// En ambos casos se apunta el hash del vault como sincronizado, para que la
// próxima sincronización no vuelva a marcar el mismo conflicto.
export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const slug = normalizeSlug(req.body?.slug);
    const keep = req.body?.keep;
    if (!slug) throw new HttpError(400, 'Falta la página');
    if (keep !== 'obsidian' && keep !== 'web') throw new HttpError(400, 'Elige qué versión mantener');

    const page = await loadPage(member.campaignId, slug);
    if (!page) throw new HttpError(404, 'Página no encontrada');
    if (!page.conflict) throw new HttpError(400, 'Esta página no tiene ningún conflicto');

    const now = new Date().toISOString();
    const update = {
      conflict: false,
      web_edited: false,
      obsidian_hash: page.obsidian_pending_hash,
      obsidian_pending_content: null,
      obsidian_pending_meta: null,
      obsidian_pending_hash: null,
      synced_at: now,
      updated_at: now,
      updated_by: member.username,
    };

    if (keep === 'obsidian') {
      const meta = page.obsidian_pending_meta || {};
      Object.assign(update, {
        source: 'obsidian',
        content: page.obsidian_pending_content ?? page.content,
        ...(meta.title ? { title: meta.title } : {}),
        ...(meta.visibility ? { visibility: meta.visibility } : {}),
        ...(Array.isArray(meta.allowed_users) ? { allowed_users: meta.allowed_users } : {}),
        ...(typeof meta.spoilers === 'boolean' ? { spoilers: meta.spoilers } : {}),
        ...(typeof meta.is_index === 'boolean' ? { is_index: meta.is_index } : {}),
        ...(typeof meta.is_subindex === 'boolean' ? { is_subindex: meta.is_subindex } : {}),
        ...(meta.kind === 'enemy' || meta.kind === 'page' ? { kind: meta.kind, enemy: meta.kind === 'enemy' ? normalizeEnemy(meta.enemy) : {} } : {}),
      });
    }

    // Si el DM la reveló desde la web, no se vuelve a ocultar (igual que en sync_obsidian.py).
    if (keep === 'obsidian' && page.revealed_at && update.visibility) {
      const rank = { dm: 0, players: 1, all: 2 };
      if ((rank[page.visibility] ?? 0) > (rank[update.visibility] ?? 0)) {
        update.visibility = page.visibility;
        update.allowed_users = page.allowed_users || [];
      } else if (page.visibility === 'players' && update.visibility === 'players') {
        update.allowed_users = [...new Set([...(update.allowed_users || []), ...(page.allowed_users || [])])];
      }
    }

    check(await db().from('pages').update(update).eq('id', page.id));
    res.status(200).json({ ok: true });
  },
});
