import { apiHandler, HttpError, requireMember, db, check, escapeLike } from '../../../../../lib/api';
import { canViewPage, contentForRole, extractImageNames, imageBaseName } from '../../../../../lib/wiki';
import { imagePath, signedUrl } from '../../../../../lib/storage';
import { streamFromStorage } from '../../../../../lib/media';

// Sirve una imagen del bucket privado. Un DM ve cualquier imagen de su
// campaña; un jugador solo las que aparecen en alguna página que puede ver
// (y fuera de las secciones DM).
async function playerCanSee(member, name) {
  const lower = name.toLowerCase();
  const variants = [...new Set([name, encodeURIComponent(name), name.replace(/ /g, '%20')])];
  // Valores entre comillas: así comas, paréntesis o puntos del nombre no
  // rompen la sintaxis de filtros de PostgREST.
  const quote = v => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  const filter = variants.map(v => `content.ilike.${quote(`%${escapeLike(v)}%`)}`).join(',');

  const candidates = check(
    await db()
      .from('pages')
      .select('visibility, allowed_users, content')
      .eq('campaign_id', member.campaignId)
      .or(filter)
  );

  return candidates.some(page =>
    canViewPage(page, member) &&
    extractImageNames(contentForRole(page.content, member.role)).some(n => n.toLowerCase() === lower)
  );
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const raw = Array.isArray(req.query.name) ? req.query.name.join('/') : String(req.query.name || '');
    const name = imageBaseName(raw);
    if (!name) throw new HttpError(404, 'Imagen no encontrada');

    if (member.role !== 'dm' && !(await playerCanSee(member, name))) {
      throw new HttpError(404, 'Imagen no encontrada');
    }

    if (req.query.raw === '1') return streamFromStorage(res, imagePath(member.campaignId, name));
    const url = await signedUrl(imagePath(member.campaignId, name), 3600);
    if (!url) throw new HttpError(404, 'Imagen no encontrada');

    res.setHeader('Cache-Control', 'private, max-age=600');
    res.redirect(302, url);
  },
});
