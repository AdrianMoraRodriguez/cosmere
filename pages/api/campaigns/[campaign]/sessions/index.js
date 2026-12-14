// Sesiones de la campaña.
//   GET        → todas, con sus fechas propuestas y votos
//   POST (DM)  → crea una: { title, number, location, durationMin,
//                 scheduledAt (fecha fija) | slots: [fechas] (votación), notify, tz }

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { broadcast } from '../../../../../lib/liveServer';
import {
  SESSION_COLUMNS, dateLabel, loadSlots, nextNumber, notifyPlayers, parseCommon, parseDate, parseSlots, sessionName,
  sessionPayload,
} from '../../../../../lib/sessions';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const rows = check(
      await db().from('game_sessions').select(SESSION_COLUMNS).eq('campaign_id', member.campaignId)
        .order('created_at', { ascending: true })
    );
    const slots = await loadSlots(rows.map(r => r.id));
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ sessions: rows.map(r => sessionPayload(r, member, slots.get(r.id) || [])) });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const body = req.body || {};
    const fields = parseCommon(body);
    const scheduledAt = parseDate(body.scheduledAt);
    const slots = scheduledAt ? [] : parseSlots(body.slots);
    if (!scheduledAt && !slots.length) throw new HttpError(400, 'Pon la fecha de la sesión o al menos una fecha para votar');
    const count = check(await db().from('game_sessions').select('id').eq('campaign_id', member.campaignId)).length;
    if (count >= 2000) throw new HttpError(400, 'Demasiadas sesiones');

    const row = check(
      await db().from('game_sessions').insert({
        number: fields.number === undefined ? await nextNumber(member.campaignId) : fields.number,
        ...fields,
        campaign_id: member.campaignId,
        status: scheduledAt ? 'scheduled' : 'poll',
        scheduled_at: scheduledAt,
      }).select(SESSION_COLUMNS).single()
    );
    if (slots.length) {
      check(await db().from('session_slots').insert(slots.map(starts_at => ({ session_id: row.id, starts_at }))));
    }

    if (body.notify !== false) {
      if (scheduledAt) {
        await notifyPlayers(member.campaignId, row, { title: `📅 ${sessionName(row)}`, body: dateLabel(scheduledAt, body.tz) });
      } else {
        await notifyPlayers(member.campaignId, row, {
          title: `🗳️ ¿Cuándo podéis? ${sessionName(row)}`,
          body: `Vota entre ${slots.length} ${slots.length === 1 ? 'fecha' : 'fechas'}`,
        });
      }
    }
    await broadcast(member.campaignId, 'sessions', {});
    res.status(201).json({ id: row.id });
  },
});
