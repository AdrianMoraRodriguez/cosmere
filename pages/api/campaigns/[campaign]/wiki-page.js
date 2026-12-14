import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { normalizeSlug } from '../../../../lib/wiki';
import { loadPage, normalizeAppearance, parsePageInput, requireVisiblePage, viewPayload, pageMeta } from '../../../../lib/pages';
import { removeImage } from '../../../../lib/media';

export const config = { api: { bodyParser: { sizeLimit: '2mb' } } };

function sameInstant(a, b) {
  return a && b && new Date(a).getTime() === new Date(b).getTime();
}

export default apiHandler({
  // ?slug=…          → página filtrada para tu rol (los jugadores no reciben las secciones DM)
  // ?slug=…&raw=1    → contenido original para el editor (solo DM)
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const page = await requireVisiblePage(member, req.query.slug);
    res.setHeader('Cache-Control', 'private, no-store');

    if (req.query.raw === '1') {
      if (member.role !== 'dm') throw new HttpError(403, 'Solo el DM puede editar páginas');
      return res.status(200).json({
        ...pageMeta(page, member),
        content: page.content,
        allowed_users: page.allowed_users,
        conflictData: page.conflict
          ? { content: page.obsidian_pending_content, meta: page.obsidian_pending_meta }
          : null,
      });
    }

    res.status(200).json(viewPayload(page, member));
  },

  // Crear página (DM).
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const slug = normalizeSlug(req.body?.slug);
    if (!slug) throw new HttpError(400, 'La ruta de la página no es válida (no uses [ ] | # ^ \\)');
    const fields = await parsePageInput(req.body || {}, member.campaignId);

    const { data, error } = await db()
      .from('pages')
      .insert({ ...fields, slug, campaign_id: member.campaignId, source: 'web', web_edited: true, updated_by: member.username })
      .select('slug, updated_at')
      .single();
    if (error) {
      if (error.code === '23505') throw new HttpError(409, 'Ya existe una página con esa ruta');
      throw error;
    }
    res.status(201).json(data);
  },

  // Guardar cambios (DM). expectedUpdatedAt evita pisar cambios que otro DM o
  // la sincronización de Obsidian hayan hecho mientras editabas.
  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const slug = normalizeSlug(req.body?.slug);
    if (!slug) throw new HttpError(400, 'Falta la página');

    const current = await loadPage(member.campaignId, slug, 'id, updated_at');
    if (!current) throw new HttpError(404, 'Página no encontrada');
    if (req.body.expectedUpdatedAt && !sameInstant(req.body.expectedUpdatedAt, current.updated_at)) {
      throw new HttpError(
        409,
        'La página ha cambiado desde que empezaste a editarla (otro DM o una sincronización de Obsidian). Copia tus cambios y recarga.'
      );
    }

    const fields = await parsePageInput(req.body, member.campaignId);
    // web_edited: si la nota cambia luego en Obsidian, será un conflicto.
    const update = { ...fields, updated_by: member.username, web_edited: true };

    if (req.body.newSlug !== undefined && req.body.newSlug !== slug) {
      const newSlug = normalizeSlug(req.body.newSlug);
      if (!newSlug) throw new HttpError(400, 'La nueva ruta no es válida (no uses [ ] | # ^ \\)');
      update.slug = newSlug;
    }

    const { data, error } = await db()
      .from('pages')
      .update(update)
      .eq('id', current.id)
      .select('slug, updated_at')
      .single();
    if (error) {
      if (error.code === '23505') throw new HttpError(409, 'Ya existe una página con esa ruta');
      throw error;
    }
    res.status(200).json(data);
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const slug = normalizeSlug(req.query.slug);
    if (!slug) throw new HttpError(400, 'Falta la página');
    const gone = check(await db().from('pages').delete().eq('campaign_id', member.campaignId).eq('slug', slug).select('appearance'));
    // Si tenía un icono subido, también se borra.
    const icon = normalizeAppearance(gone?.[0]?.appearance)?.icon;
    if (icon?.type === 'image') await removeImage(icon.path);
    res.status(200).json({ ok: true });
  },
});
