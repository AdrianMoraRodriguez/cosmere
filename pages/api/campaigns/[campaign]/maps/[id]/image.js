// Imagen del mapa.
//   GET              → la imagen (quien pueda ver el mapa)
//   POST (DM)        → sube una nueva (X-Filename + bytes)

import { apiHandler, requireMember, db, check } from '../../../../../../lib/api';
import { releaseMapImage, requireMap } from '../../../../../../lib/maps';
import { removeImage, sendImage, uploadImage } from '../../../../../../lib/media';
import { broadcast } from '../../../../../../lib/liveServer';
import { HttpError } from '../../../../../../lib/api';

export const config = { api: { bodyParser: false } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    if (!map.image_path) throw new HttpError(404, 'El mapa no tiene imagen');
    await sendImage(res, map.image_path, { raw: req.query.raw === '1' });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireMap(member, req.query.id);
    const path = await uploadImage(req, `${member.campaignId}/_mapas/${map.id}`);
    check(await db().from('battle_maps').update({ image_path: path, updated_at: new Date().toISOString() }).eq('id', map.id));
    await releaseMapImage(map.image_path, removeImage);
    await broadcast(member.campaignId, 'map', { mapId: map.id });
    res.status(200).json({ ok: true });
  },
});
