// Mapas de combate.
//   GET          → DM: todos sus mapas · jugador: solo el del combate en curso
//   POST (DM) { name } → crea un combate nuevo con su mapa (como POST /encounters)

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { MAP_COLUMNS, createEncounterMap, mapPayload } from '../../../../../lib/maps';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const c = check(await db().from('campaigns').select('active_map_id').eq('id', member.campaignId).single());
    let q = db().from('battle_maps').select(MAP_COLUMNS).eq('campaign_id', member.campaignId).order('updated_at', { ascending: false });
    if (member.role !== 'dm') {
      if (!c.active_map_id) return res.status(200).json({ maps: [], activeMapId: null });
      q = q.eq('id', c.active_map_id);
    }
    const rows = check(await q);
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ maps: rows.map(m => mapPayload(m, member)), activeMapId: c.active_map_id });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const name = String(req.body?.name || '').trim().slice(0, 120);
    if (!name) throw new HttpError(400, 'Ponle un nombre al mapa');
    const e = check(await db().from('encounters').insert({ campaign_id: member.campaignId, name, created_by: member.username }).select('id').single());
    const map = await createEncounterMap(member.campaignId, e.id, name);
    res.status(201).json({ id: map.id, encounterId: e.id });
  },
});
