import { apiHandler, requireMember, db, check } from '../../../../../../lib/api';
import { requireEvent } from '../../../../../../lib/timeline';
import { removeImage, sendImage, uploadImage } from '../../../../../../lib/media';

export const config = { api: { bodyParser: false } };

export default apiHandler({
  // Imagen del evento (quien puede ver el evento).
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const event = await requireEvent(member, req.query.id);
    await sendImage(res, event.image, { raw: req.query.raw === '1' });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const event = await requireEvent(member, req.query.id);
    const path = await uploadImage(req, `${member.campaignId}/_timeline/${event.id}`);
    check(await db().from('timeline_events').update({ image: path }).eq('id', event.id));
    await removeImage(event.image);
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const event = await requireEvent(member, req.query.id);
    check(await db().from('timeline_events').update({ image: null }).eq('id', event.id));
    await removeImage(event.image);
    res.status(200).json({ ok: true });
  },
});
