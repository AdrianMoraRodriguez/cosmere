// Tablas aleatorias de la campaña.
//   GET  → las que puedes ver (el DM todas; los jugadores las marcadas "todos")
//   POST → crear (DM): { name, description, visibility, entries: [{ text, weight }] }

import { apiHandler, requireMember, db, check } from '../../../../../lib/api';
import { parseTable } from '../../../../../lib/tablesServer';

export const config = { api: { bodyParser: { sizeLimit: '512kb' } } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    let q = db().from('random_tables').select('id, name, description, visibility, entries, updated_at').eq('campaign_id', member.campaignId);
    if (member.role !== 'dm') q = q.eq('visibility', 'all');
    const tables = check(await q.order('name', { ascending: true }));
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ tables });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const fields = parseTable(req.body);
    const row = check(
      await db().from('random_tables').insert({ ...fields, campaign_id: member.campaignId, created_by: member.username }).select('id').single()
    );
    res.status(201).json({ id: row.id });
  },
});
