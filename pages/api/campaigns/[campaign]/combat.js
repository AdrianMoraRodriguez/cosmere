// Modo combate.
//   GET          → { activeMapId, live } (estado y datos para conectarse en tiempo real)
//   POST (DM) { mapId }      → empieza el combate en ese mapa (aparece la pestaña
//                              «Mapa» a los jugadores y les llega un aviso)
//   POST (DM) { mapId: null } → termina el combate

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { liveConfig, broadcast } from '../../../../lib/liveServer';
import { loadTokens, missingPlayerTokens, requireMap } from '../../../../lib/maps';
import { notify } from '../../../../lib/notify';
import { campaignPlayers } from '../../../../lib/reveal';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const c = check(await db().from('campaigns').select('active_map_id').eq('id', member.campaignId).single());
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ activeMapId: c.active_map_id, live: await liveConfig(member.campaignId) });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const mapId = req.body?.mapId ?? null;
    if (mapId === null) {
      check(await db().from('campaigns').update({ active_map_id: null }).eq('id', member.campaignId));
      await broadcast(member.campaignId, 'combat', { mapId: null });
      return res.status(200).json({ activeMapId: null });
    }
    const map = await requireMap(member, String(mapId));
    if (!map.image_path) throw new HttpError(400, 'Ponle una imagen al mapa antes de empezar');
    // Las fichas de los PJ que falten se colocan solas.
    const g = map.grid || {};
    const missing = await missingPlayerTokens(map, await loadTokens(map.id), { x: (g.offsetX || 0) + (g.size || 70) * 2, y: (g.offsetY || 0) + (g.size || 70) * 2 });
    if (missing.length) check(await db().from('map_tokens').insert(missing));
    check(await db().from('campaigns').update({ active_map_id: map.id }).eq('id', member.campaignId));
    await broadcast(member.campaignId, 'combat', { mapId: map.id });
    const campaign = check(await db().from('campaigns').select('name').eq('id', member.campaignId).single());
    await notify({
      usernames: await campaignPlayers(member.campaignId), campaignId: member.campaignId, kind: 'combat',
      title: `${campaign.name}: ¡combate!`, body: `${map.name}. Entra para mover tu ficha.`,
      link: `/c/${encodeURIComponent(member.campaignId)}/combate`,
    });
    res.status(200).json({ activeMapId: map.id, added: missing.length });
  },
});
