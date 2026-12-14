// Una ficha del mapa.
//   PATCH { x, y }  → moverla (su jugador o el DM)
//   PATCH (DM) { label?, color?, image?, size?, hidden?, defeated? }
//   DELETE (DM)   (si es un enemigo del combate, también sale del combate)

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../../lib/api';
import { TOKEN_COLUMNS, requireMap, sanitizeTokenInput, tokenPayload } from '../../../../../../../lib/maps';
import { broadcast } from '../../../../../../../lib/liveServer';

async function requireToken(map, tid) {
  if (typeof tid !== 'string' || !/^[0-9a-f-]{36}$/i.test(tid)) throw new HttpError(404, 'Ficha no encontrada');
  const t = check(await db().from('map_tokens').select(TOKEN_COLUMNS).eq('id', tid).eq('map_id', map.id).maybeSingle());
  if (!t) throw new HttpError(404, 'Ficha no encontrada');
  return t;
}

export default apiHandler({
  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const token = await requireToken(map, req.query.tid);
    const dm = member.role === 'dm';
    if (!dm && token.hidden) throw new HttpError(404, 'Ficha no encontrada');
    if (!dm && (token.kind !== 'pc' || token.owner !== member.username)) throw new HttpError(403, 'Solo puedes mover tu ficha');
    const fields = sanitizeTokenInput(req.body || {}, { dm });
    if (!Object.keys(fields).length) throw new HttpError(400, 'Nada que cambiar');
    const saved = check(await db().from('map_tokens').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', token.id).select(TOKEN_COLUMNS).single());
    // Las fichas ocultas no se anuncian (los jugadores no deben saber de ellas).
    if (saved.hidden || token.hidden) await broadcast(member.campaignId, 'tokens', { mapId: map.id });
    else await broadcast(member.campaignId, 'token', { mapId: map.id, token: tokenPayload(saved, member.campaignId) });
    res.status(200).json({ token: tokenPayload(saved, member.campaignId) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireMap(member, req.query.id);
    const token = await requireToken(map, req.query.tid);
    check(await db().from('map_tokens').delete().eq('id', token.id));
    if (token.combatant_id) {
      const e = check(await db().from('encounters').select('id, combatants').eq('id', map.encounter_id).maybeSingle());
      if (e) {
        const combatants = (e.combatants || []).filter(c => c.id !== token.combatant_id);
        check(await db().from('encounters').update({ combatants, updated_at: new Date().toISOString() }).eq('id', e.id));
        await broadcast(member.campaignId, 'encounter', { encounterId: e.id });
      }
    }
    await broadcast(member.campaignId, 'token-del', { mapId: map.id, id: token.id });
    res.status(200).json({ ok: true });
  },
});
