// El jugador ha cerrado algo enseñado. Si tenía tiempo, ya no podrá volver a
// verlo (ni desde la notificación).

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const id = String(req.query.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'No encontrado');
    if (member.role === 'dm') return res.status(200).json({ ok: true });
    const row = check(await db().from('showings').select('id, duration_seconds, recipients').eq('id', id).eq('campaign_id', member.campaignId).maybeSingle());
    if (!row || (row.recipients?.length && !row.recipients.includes(member.username))) throw new HttpError(404, 'No encontrado');
    if (!row.duration_seconds) return res.status(200).json({ ok: true });
    const now = new Date().toISOString();
    check(await db().from('showing_views').upsert(
      { showing_id: id, username: member.username, opened_at: now, closed_at: now },
      { onConflict: 'showing_id,username', ignoreDuplicates: true },
    ));
    check(await db().from('showing_views').update({ closed_at: now }).eq('showing_id', id).eq('username', member.username).is('closed_at', null));
    res.status(200).json({ ok: true });
  },
});
