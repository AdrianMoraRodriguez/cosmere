// Retrato de una ficha de enemigo (la primera imagen de su página de la wiki).
// Lo ve quien ve el mapa, aunque la página del enemigo sea secreta.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../../../lib/api';
import { requireMap } from '../../../../../../../../lib/maps';
import { imagePath, signedUrl } from '../../../../../../../../lib/storage';
import { streamFromStorage } from '../../../../../../../../lib/media';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const tid = String(req.query.tid || '');
    if (!/^[0-9a-f-]{36}$/i.test(tid)) throw new HttpError(404, 'Sin imagen');
    const t = check(await db().from('map_tokens').select('image, hidden').eq('id', tid).eq('map_id', map.id).maybeSingle());
    if (!t || !t.image?.startsWith('wiki:') || (t.hidden && member.role !== 'dm')) throw new HttpError(404, 'Sin imagen');
    const path = imagePath(member.campaignId, t.image.slice(5));
    if (req.query.raw === '1') return streamFromStorage(res, path);
    const url = await signedUrl(path, 3600);
    if (!url) throw new HttpError(404, 'Sin imagen');
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.redirect(302, url);
  },
});
