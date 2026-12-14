// Imagen de algo enseñado (solo para quien la recibió y el DM).

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { sendImage } from '../../../../../../lib/media';
import { isExpired, loadViews } from '../../../../../../lib/showings';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const id = String(req.query.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Sin imagen');
    const row = check(await db().from('showings').select('image_path, recipients, created_at, duration_seconds').eq('id', id).eq('campaign_id', member.campaignId).maybeSingle());
    const view = row && member.role !== 'dm' && row.duration_seconds ? (await loadViews([id], member.username)).get(id) : null;
    const allowed = row && (member.role === 'dm' || ((!row.recipients?.length || row.recipients.includes(member.username)) && !isExpired(row, Date.now(), view)));
    if (!allowed) throw new HttpError(404, 'Sin imagen');
    await sendImage(res, row.image_path, { raw: req.query.raw === '1' });
  },
});
