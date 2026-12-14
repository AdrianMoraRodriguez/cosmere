// Chinchetas de un mapa del mundo.
//   POST (DM) → { x, y, label, icon, color, pageSlug, note, hidden, notify }

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../../lib/api';
import { broadcast } from '../../../../../../../lib/liveServer';
import { PIN_COLUMNS, checkTarget, notifyPin, viewableWorlds, parsePinInput, pinPayload, requireWorld } from '../../../../../../../lib/world';

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireWorld(member, req.query.id);
    const body = req.body || {};
    const input = parsePinInput(body);
    await checkTarget(member, map, input.target_map_id);
    const count = check(await db().from('world_pins').select('id').eq('map_id', map.id)).length;
    if (count >= 1000) throw new HttpError(400, 'Como mucho 1000 chinchetas por mapa');
    const pin = check(
      await db().from('world_pins').insert({ ...input, map_id: map.id, campaign_id: member.campaignId })
        .select(PIN_COLUMNS).single()
    );
    if (!pin.hidden && body.notify === true) await notifyPin(member, map, pin);
    await broadcast(member.campaignId, 'world', { mapId: map.id });
    res.status(201).json({ pin: pinPayload(pin, member, new Set(), await viewableWorlds(member)) });
  },
});

