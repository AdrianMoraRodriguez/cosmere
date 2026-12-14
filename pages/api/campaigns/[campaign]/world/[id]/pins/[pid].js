// Una chincheta.
//   PATCH (DM)  → cualquier campo de la chincheta (+ notify al revelarla)
//   DELETE (DM)

import { apiHandler, requireMember, db, check } from '../../../../../../../lib/api';
import { broadcast } from '../../../../../../../lib/liveServer';
import { PIN_COLUMNS, checkTarget, notifyPin, viewableWorlds, parsePinInput, pinPayload, requirePin, requireWorld } from '../../../../../../../lib/world';

export default apiHandler({
  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireWorld(member, req.query.id);
    const pin = await requirePin(map, req.query.pid);
    const body = req.body || {};
    const update = parsePinInput(body, { partial: true });
    if (update.target_map_id !== undefined) await checkTarget(member, map, update.target_map_id);
    update.updated_at = new Date().toISOString();
    const saved = check(await db().from('world_pins').update(update).eq('id', pin.id).select(PIN_COLUMNS).single());
    if (pin.hidden && !saved.hidden && body.notify === true) await notifyPin(member, map, saved);
    await broadcast(member.campaignId, 'world', { mapId: map.id });
    res.status(200).json({ pin: pinPayload(saved, member, new Set(), await viewableWorlds(member)) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireWorld(member, req.query.id);
    const pin = await requirePin(map, req.query.pid);
    check(await db().from('world_pins').delete().eq('id', pin.id));
    await broadcast(member.campaignId, 'world', { mapId: map.id });
    res.status(200).json({ ok: true });
  },
});
