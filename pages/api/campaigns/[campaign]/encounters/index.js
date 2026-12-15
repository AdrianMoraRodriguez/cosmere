// Combates (solo el DM). Cada combate tiene su mapa.
//   GET            → lista: { id, name, mapId, hasImage, count, alive }
//   POST { name }  → crea uno vacío con su mapa (o copia otro con { copyOf })

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { createEncounterMap, MAP_COLUMNS, syncEncounterTokens } from '../../../../../lib/maps';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const [rows, maps] = await Promise.all([
      db().from('encounters').select('id, name, combatants, updated_at').eq('campaign_id', member.campaignId).order('updated_at', { ascending: false }).then(check),
      db().from('battle_maps').select('id, encounter_id, image_path').eq('campaign_id', member.campaignId).then(check),
    ]);
    const mapOf = Object.fromEntries(maps.map(m => [m.encounter_id, m]));
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      encounters: rows.map(e => ({
        id: e.id, name: e.name, updatedAt: e.updated_at,
        mapId: mapOf[e.id]?.id || null,
        hasImage: Boolean(mapOf[e.id]?.image_path),
        count: (e.combatants || []).length,
        alive: (e.combatants || []).filter(c => c.hp > 0).length,
      })),
    });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const name = String(req.body?.name || '').trim().slice(0, 120);
    if (!name) throw new HttpError(400, 'Ponle un nombre al combate');
    let combatants = [];
    let srcMap = null;
    if (req.body?.copyOf) {
      const src = check(await db().from('encounters').select('id, combatants')
        .eq('id', String(req.body.copyOf)).eq('campaign_id', member.campaignId).maybeSingle());
      if (!src) throw new HttpError(404, 'Combate no encontrado');
      // La copia empieza con todos a tope de PV y sin estados (ids nuevos: fichas nuevas).
      combatants = (src.combatants || []).map(c => ({ ...c, id: Math.random().toString(36).slice(2, 10), hp: c.hpMax, conditions: [] }));
      srcMap = check(await db().from('battle_maps').select(MAP_COLUMNS).eq('encounter_id', src.id).maybeSingle());
    }
    const row = check(await db().from('encounters')
      .insert({ campaign_id: member.campaignId, name, combatants, created_by: member.username })
      .select('id').single());
    let map;
    try {
      map = await createEncounterMap(member.campaignId, row.id, name, srcMap);
    } catch (err) {
      // Sin mapa no hay combate: no dejar uno a medias.
      await db().from('encounters').delete().eq('id', row.id);
      throw err;
    }
    if (combatants.length) await syncEncounterTokens(member.campaignId, row.id, combatants, null, null);
    res.status(201).json({ id: row.id, mapId: map.id });
  },
});
