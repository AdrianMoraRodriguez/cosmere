// Un mapa de combate con sus fichas.
//   GET                → { map, tokens, active }
//   PATCH (DM) { name?, grid?, fog?, walls?, lights?, size?, resetExplored?, pings?, imageUrl? }
//   DELETE (DM)  → borra el mapa y su combate

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import {
  MAP_COLUMNS, loadTokens, mapPayload, mapVision, normalizeFog, normalizeGrid, normalizeLights, normalizePings, normalizeSize, normalizeWalls,
  releaseMapImage, requireMap, visibleTokens,
} from '../../../../../../lib/maps';
import { broadcast } from '../../../../../../lib/liveServer';
import { removeImage } from '../../../../../../lib/media';

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireMap(member, req.query.id);
    const [tokens, c] = await Promise.all([
      loadTokens(map.id),
      db().from('campaigns').select('active_map_id').eq('id', member.campaignId).single().then(check),
    ]);
    const vision = await mapVision(map, tokens);
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ map: mapPayload(map, member, vision), tokens: visibleTokens(tokens, member, vision), active: c.active_map_id === map.id });
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireMap(member, req.query.id);
    const b = req.body || {};
    const update = { updated_at: new Date().toISOString() };
    if (b.name !== undefined) {
      const name = String(b.name || '').trim().slice(0, 120);
      if (!name) throw new HttpError(400, 'Ponle un nombre al mapa');
      update.name = name;
    }
    if (b.grid !== undefined) update.grid = normalizeGrid(b.grid, map.grid);
    if (b.fog !== undefined) update.fog = normalizeFog(b.fog, normalizeFog(map.fog));
    if (b.walls !== undefined) update.walls = normalizeWalls(b.walls);
    if (b.lights !== undefined) update.lights = normalizeLights(b.lights);
    if (b.size !== undefined) { const size = normalizeSize(b.size); if (size) update.size = size; }
    if (b.pings !== undefined) update.pings = normalizePings(b.pings, map.pings);
    if (b.resetExplored === true) update.explored = null;
    if (b.imageUrl !== undefined) {
      const url = String(b.imageUrl || '').trim();
      if (!/^https:\/\/[^\s"'<>]+$/i.test(url) || url.length > 2000) throw new HttpError(400, 'El enlace de la imagen tiene que empezar por https://');
      update.image_path = url;
    }
    const saved = check(await db().from('battle_maps').update(update).eq('id', map.id).select(MAP_COLUMNS).single());
    if (update.image_path) await releaseMapImage(map.image_path, removeImage);
    if (update.name) check(await db().from('encounters').update({ name: update.name }).eq('id', map.encounter_id));
    const tokens = await loadTokens(map.id);
    const vision = await mapVision(saved, tokens);
    await broadcast(member.campaignId, 'map', { mapId: map.id });
    res.status(200).json({ map: mapPayload(saved, member, vision), tokens: visibleTokens(tokens, member, vision) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireMap(member, req.query.id);
    const c = check(await db().from('campaigns').select('active_map_id').eq('id', member.campaignId).single());
    check(await db().from('encounters').delete().eq('id', map.encounter_id)); // el mapa va en cascada
    await releaseMapImage(map.image_path, removeImage);
    if (c.active_map_id === map.id) await broadcast(member.campaignId, 'combat', { mapId: null });
    res.status(200).json({ ok: true });
  },
});
