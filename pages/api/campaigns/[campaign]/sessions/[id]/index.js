// Una sesión.
//   GET          → la sesión con sus fechas y votos
//   PATCH (DM)   → { title, number, location, durationMin, summary, dmNotes, pageSlugs,
//                    addSlots: [fechas], removeSlots: [ids], schedule: slotId | fecha,
//                    scheduledAt (solo jugadas/canceladas, sin avisar),
//                    status: 'poll'|'scheduled'|'done'|'cancelled', notify, tz }
//   DELETE (DM)

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { broadcast } from '../../../../../../lib/liveServer';
import {
  MAX_SLOTS, SESSION_COLUMNS, STATUSES, dateLabel, loadSlots, notifyPlayers, parseCommon, parseDate, parseSlots,
  requireSession, sessionName, sessionPayload,
} from '../../../../../../lib/sessions';

const UUID_RE = /^[0-9a-f-]{36}$/i;

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const s = await requireSession(member, req.query.id);
    const slots = await loadSlots([s.id]);
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ session: sessionPayload(s, member, slots.get(s.id) || []) });
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const s = await requireSession(member, req.query.id);
    const body = req.body || {};
    const update = parseCommon(body);
    const wantNotify = body.notify !== false;
    let message = null;

    // Fechas de la votación.
    const removeIds = Array.isArray(body.removeSlots) ? body.removeSlots.map(String).filter(id => UUID_RE.test(id)) : [];
    if (removeIds.length) check(await db().from('session_slots').delete().eq('session_id', s.id).in('id', removeIds));
    const add = parseSlots(body.addSlots);
    if (add.length) {
      const have = check(await db().from('session_slots').select('starts_at').eq('session_id', s.id));
      const known = new Set(have.map(h => new Date(h.starts_at).toISOString()));
      const fresh = add.filter(a => !known.has(a));
      if (have.length + fresh.length > MAX_SLOTS) throw new HttpError(400, `Como mucho ${MAX_SLOTS} fechas por votación`);
      if (fresh.length) check(await db().from('session_slots').insert(fresh.map(starts_at => ({ session_id: s.id, starts_at }))));
      if (fresh.length && s.status === 'poll') {
        message = { title: `🗳️ Nuevas fechas para votar · ${sessionName({ ...s, ...update })}`, body: `${fresh.length} ${fresh.length === 1 ? 'fecha nueva' : 'fechas nuevas'}` };
      }
    }

    // Corregir la fecha de una sesión ya jugada o cancelada (sin avisos).
    if (body.scheduledAt !== undefined && ['done', 'cancelled'].includes(s.status)) {
      update.scheduled_at = parseDate(body.scheduledAt);
    }

    // Fijar la fecha (una de las votadas o una cualquiera).
    if (body.schedule !== undefined && body.schedule !== null) {
      let when = null;
      if (UUID_RE.test(String(body.schedule))) {
        const slot = check(await db().from('session_slots').select('starts_at').eq('id', String(body.schedule)).eq('session_id', s.id).maybeSingle());
        if (!slot) throw new HttpError(400, 'Esa fecha no es de esta sesión');
        when = new Date(slot.starts_at).toISOString();
      } else when = parseDate(body.schedule);
      if (!when) throw new HttpError(400, 'Falta la fecha');
      const changed = s.status !== 'scheduled' || new Date(s.scheduled_at || 0).toISOString() !== when;
      update.scheduled_at = when;
      update.status = 'scheduled';
      if (changed) {
        message = {
          title: s.status === 'scheduled' ? `📅 Cambio de fecha · ${sessionName({ ...s, ...update })}` : `📅 ¡Fecha fijada! ${sessionName({ ...s, ...update })}`,
          body: dateLabel(when, body.tz) + (update.location ?? s.location ? ` · ${update.location ?? s.location}` : ''),
        };
      }
    }

    if (body.status !== undefined && body.schedule === undefined) {
      if (!STATUSES.includes(body.status)) throw new HttpError(400, 'Estado no válido');
      if (body.status === 'scheduled' && !s.scheduled_at) throw new HttpError(400, 'Para fijarla hace falta una fecha');
      if (body.status !== s.status) {
        update.status = body.status;
        const name = sessionName({ ...s, ...update });
        if (body.status === 'cancelled') message = { title: `❌ Se cancela ${name}`, body: '' };
        if (body.status === 'done') {
          const summary = update.summary ?? s.summary;
          if (summary) message = { title: `📖 Resumen de ${name}`, body: 'Ya está el diario de la sesión' };
        }
      }
    }
    // Resumen escrito después de marcarla como jugada.
    if (!message && update.summary && !s.summary && (update.status ?? s.status) === 'done') {
      message = { title: `📖 Resumen de ${sessionName({ ...s, ...update })}`, body: 'Ya está el diario de la sesión' };
    }

    let saved = s;
    if (Object.keys(update).length) {
      update.updated_at = new Date().toISOString();
      saved = check(await db().from('game_sessions').update(update).eq('id', s.id).select(SESSION_COLUMNS).single());
    }
    if (message && wantNotify) await notifyPlayers(member.campaignId, saved, message);
    await broadcast(member.campaignId, 'sessions', { id: s.id });
    const slots = await loadSlots([s.id]);
    res.status(200).json({ session: sessionPayload(saved, member, slots.get(s.id) || []) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const s = await requireSession(member, req.query.id);
    check(await db().from('game_sessions').delete().eq('id', s.id));
    await broadcast(member.campaignId, 'sessions', { id: s.id });
    res.status(200).json({ ok: true });
  },
});
