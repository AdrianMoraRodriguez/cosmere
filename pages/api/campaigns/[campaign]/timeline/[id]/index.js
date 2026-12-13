import { apiHandler, requireMember, db, check } from '../../../../../../lib/api';
import { eventPayload, parseEventInput, requireEvent } from '../../../../../../lib/timeline';
import { removeImage } from '../../../../../../lib/media';

export const config = { api: { bodyParser: { sizeLimit: '512kb' } } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    res.status(200).json({ event: eventPayload(await requireEvent(member, req.query.id), member) });
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const event = await requireEvent(member, req.query.id);
    const fields = await parseEventInput(req.body, member.campaignId);
    check(await db().from('timeline_events').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', event.id));
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const event = await requireEvent(member, req.query.id);
    check(await db().from('timeline_events').delete().eq('id', event.id));
    await removeImage(event.image);
    res.status(200).json({ ok: true });
  },
});
