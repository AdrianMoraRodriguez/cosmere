// Imagen del mapa del mundo.
//   GET        → la imagen (quien pueda ver el mapa)
//   POST (DM)  → sube una nueva (X-Filename + bytes)

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { removeImage, sendImage, uploadImage } from '../../../../../../lib/media';
import { broadcast } from '../../../../../../lib/liveServer';
import { requireWorld } from '../../../../../../lib/world';

export const config = { api: { bodyParser: false } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireWorld(member, req.query.id);
    if (!map.image_path) throw new HttpError(404, 'El mapa no tiene imagen');
    await sendImage(res, map.image_path, { raw: req.query.raw === '1' });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireWorld(member, req.query.id);
    const path = await uploadImage(req, `${member.campaignId}/_mundo/${map.id}`);
    check(await db().from('world_maps').update({ image_path: path, updated_at: new Date().toISOString() }).eq('id', map.id));
    await removeImage(map.image_path);
    await broadcast(member.campaignId, 'world', { mapId: map.id });
    res.status(200).json({ ok: true });
  },
});
