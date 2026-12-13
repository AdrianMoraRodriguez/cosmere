import { apiHandler, requireMember, db, check } from '../../../../../lib/api';
import { canViewPage } from '../../../../../lib/wiki';
import { EVENT_SELECT, eventPayload, parseEventInput } from '../../../../../lib/timeline';

export const config = { api: { bodyParser: { sizeLimit: '512kb' } } };

export default apiHandler({
  // Eventos que puedes ver, en orden. Los que no tienen número van al final.
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const rows = check(
      await db().from('timeline_events').select(EVENT_SELECT).eq('campaign_id', member.campaignId)
        .order('created_at', { ascending: true })
    );
    const events = rows
      .filter(e => canViewPage(e, member))
      .sort((a, b) => {
        const ak = a.sort_key ?? Infinity;
        const bk = b.sort_key ?? Infinity;
        return ak === bk ? 0 : ak < bk ? -1 : 1;
      })
      .map(e => eventPayload(e, member));
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ events });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const fields = await parseEventInput(req.body, member.campaignId);
    const row = check(
      await db().from('timeline_events')
        .insert({ ...fields, campaign_id: member.campaignId, created_by: member.username })
        .select('id').single()
    );
    res.status(201).json({ id: row.id });
  },
});
