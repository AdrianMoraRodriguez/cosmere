// Votar las fechas de una sesión.
//   PUT { votes: { <slotId>: 'yes' | 'maybe' | 'no' | null } }
// Cuando ya han votado todos los jugadores, se avisa al DM.

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { broadcast } from '../../../../../../lib/liveServer';
import { notify } from '../../../../../../lib/notify';
import { dms, loadSlots, players, requireSession, sessionName, sessionPayload } from '../../../../../../lib/sessions';

const ANSWERS = ['yes', 'maybe', 'no'];

export default apiHandler({
  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const s = await requireSession(member, req.query.id);
    if (s.status !== 'poll') throw new HttpError(400, 'Esta sesión ya no está votando fecha');
    const votes = req.body?.votes && typeof req.body.votes === 'object' ? req.body.votes : {};
    const slots = check(await db().from('session_slots').select('id').eq('session_id', s.id)).map(x => x.id);

    const before = slots.length
      ? check(await db().from('session_votes').select('slot_id').eq('username', member.username).in('slot_id', slots)).length
      : 0;
    const upserts = [];
    const removes = [];
    for (const [slotId, answer] of Object.entries(votes)) {
      if (!slots.includes(slotId)) continue;
      if (answer === null) removes.push(slotId);
      else if (ANSWERS.includes(answer)) upserts.push({ slot_id: slotId, username: member.username, answer, updated_at: new Date().toISOString() });
    }
    if (upserts.length) check(await db().from('session_votes').upsert(upserts, { onConflict: 'slot_id,username' }));
    if (removes.length) check(await db().from('session_votes').delete().eq('username', member.username).in('slot_id', removes));

    const all = (await loadSlots([s.id])).get(s.id) || [];
    // ¿Este era el último jugador por votar? (se avisa una sola vez)
    if (member.role === 'player' && upserts.length && before === 0) {
      const list = await players(member.campaignId);
      const voted = new Set(all.flatMap(sl => Object.keys(sl.votes)));
      if (list.length && list.every(u => voted.has(u))) {
        const best = all
          .map(sl => ({ sl, yes: Object.values(sl.votes).filter(v => v === 'yes').length, maybe: Object.values(sl.votes).filter(v => v === 'maybe').length }))
          .sort((a, b) => b.yes - a.yes || b.maybe - a.maybe)[0];
        await notify({
          usernames: await dms(member.campaignId), campaignId: member.campaignId, kind: 'session',
          title: `🗳️ Ya han votado todos · ${sessionName(s)}`,
          body: best ? `La fecha con más «sí» tiene ${best.yes} de ${list.length}` : '',
          link: `/c/${encodeURIComponent(member.campaignId)}/sesiones/${s.id}`, ref: `session-votes:${s.id}`,
        });
      }
    }
    await broadcast(member.campaignId, 'sessions', { id: s.id });
    res.status(200).json({ session: sessionPayload(s, member, all) });
  },
});
