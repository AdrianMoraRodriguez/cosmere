import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { parseTable } from '../../../../../lib/tablesServer';

export const config = { api: { bodyParser: { sizeLimit: '512kb' } } };

async function requireTable(member, id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Tabla no encontrada');
  const t = check(await db().from('random_tables').select('id').eq('id', id).eq('campaign_id', member.campaignId).maybeSingle());
  if (!t) throw new HttpError(404, 'Tabla no encontrada');
  return t;
}

export default apiHandler({
  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const t = await requireTable(member, req.query.id);
    check(await db().from('random_tables').update({ ...parseTable(req.body), updated_at: new Date().toISOString() }).eq('id', t.id));
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const t = await requireTable(member, req.query.id);
    check(await db().from('random_tables').delete().eq('id', t.id));
    res.status(200).json({ ok: true });
  },
});
