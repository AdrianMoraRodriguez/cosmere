// Un combate (solo el DM). Sus enemigos son las fichas de su mapa.
//   GET                                   → { id, name, combatants, mapId, updatedAt }
//                                           (si no tiene mapa, se le crea)
//   PUT { name?, combatants?, spawn? }    → guarda y pone/quita/actualiza las fichas
//                                           (spawn: dónde aparecen las nuevas)
//   DELETE                                → borra el combate y su mapa

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { sanitizeCombatants } from '../../../../../lib/enemies';
import { broadcast } from '../../../../../lib/liveServer';
import { createEncounterMap, releaseMapImage, syncEncounterTokens } from '../../../../../lib/maps';
import { removeImage } from '../../../../../lib/media';

export const config = { api: { bodyParser: { sizeLimit: '512kb' } } };

async function requireEncounter(member, id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Combate no encontrado');
  const e = check(await db().from('encounters').select('id, name, combatants, updated_at')
    .eq('id', id).eq('campaign_id', member.campaignId).maybeSingle());
  if (!e) throw new HttpError(404, 'Combate no encontrado');
  return e;
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const e = await requireEncounter(member, req.query.id);
    let map = check(await db().from('battle_maps').select('id').eq('encounter_id', e.id).maybeSingle());
    // Un combate siempre tiene mapa. Si se quedó sin él (p. ej. falló al crearlo),
    // se le hace ahora con sus enemigos.
    if (!map) {
      map = await createEncounterMap(member.campaignId, e.id, e.name);
      const combatants = sanitizeCombatants(e.combatants);
      if (combatants.length) await syncEncounterTokens(member.campaignId, e.id, combatants, null, null);
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ id: e.id, name: e.name, combatants: sanitizeCombatants(e.combatants), mapId: map?.id || null, updatedAt: e.updated_at });
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const e = await requireEncounter(member, req.query.id);
    const update = { updated_at: new Date().toISOString() };
    if (req.body?.name !== undefined) {
      const name = String(req.body.name || '').trim().slice(0, 120);
      if (!name) throw new HttpError(400, 'Ponle un nombre al combate');
      update.name = name;
    }
    if (req.body?.combatants !== undefined) update.combatants = sanitizeCombatants(req.body.combatants);
    check(await db().from('encounters').update(update).eq('id', e.id));
    if (update.name) {
      const m = check(await db().from('battle_maps').update({ name: update.name }).eq('encounter_id', e.id).select('id'));
      if (m[0]) await broadcast(member.campaignId, 'map', { mapId: m[0].id });
    }
    let tokensChanged = false;
    if (update.combatants) {
      try { tokensChanged = await syncEncounterTokens(member.campaignId, e.id, update.combatants, req.body?.spawn, broadcast); }
      catch (err) { console.error('Fichas del combate:', err); }
    }
    res.status(200).json({ ok: true, updatedAt: update.updated_at, tokensChanged });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const e = await requireEncounter(member, req.query.id);
    const map = check(await db().from('battle_maps').select('id, image_path').eq('encounter_id', e.id).maybeSingle());
    const c = check(await db().from('campaigns').select('active_map_id').eq('id', member.campaignId).single());
    check(await db().from('encounters').delete().eq('id', e.id)); // su mapa y fichas se borran en cascada
    if (map) {
      await releaseMapImage(map.image_path, removeImage);
      if (c.active_map_id === map.id) {
        check(await db().from('campaigns').update({ active_map_id: null }).eq('id', member.campaignId));
        await broadcast(member.campaignId, 'combat', { mapId: null });
      }
    }
    res.status(200).json({ ok: true });
  },
});
