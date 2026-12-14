// Añadir fichas a un mapa (DM).
//   POST { players: true }       → las de los PJ que falten
//   POST { fromEncounter: true } → los enemigos del combate enlazado que falten
//   POST { label, color?, image?, size?, hidden?, x, y, kind? } → una ficha suelta

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../../lib/api';
import { TOKEN_COLUMNS, layout, loadTokens, mapVision, missingPlayerTokens, normalizeGrid, requireMap, sanitizeTokenInput, snapPoint, tokenPayload } from '../../../../../../../lib/maps';
import { broadcast } from '../../../../../../../lib/liveServer';
import { sanitizeCombatants } from '../../../../../../../lib/enemies';
import { contentForRole, firstImageName } from '../../../../../../../lib/wiki';

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireMap(member, req.query.id);
    const b = req.body || {};
    const existing = await loadTokens(map.id);
    const grid = normalizeGrid(map.grid);
    const at = { x: Number(b.x) || grid.size * 1.5, y: Number(b.y) || grid.size * 1.5 };
    let rows = [];

    if (b.players) {
      rows = await missingPlayerTokens(map, existing, at);
    } else if (b.fromEncounter) {
      if (!map.encounter_id) throw new HttpError(400, 'Enlaza primero un combate a este mapa');
      const e = check(await db().from('encounters').select('combatants').eq('id', map.encounter_id).single());
      const have = new Set(existing.map(t => t.combatant_id).filter(Boolean));
      const slugs = [...new Set(sanitizeCombatants(e.combatants).map(c => c.slug).filter(Boolean))];
      const pages = slugs.length
        ? check(await db().from('pages').select('slug, content').eq('campaign_id', member.campaignId).in('slug', slugs))
        : [];
      const imageOf = Object.fromEntries(pages.map(p => [p.slug, firstImageName(contentForRole(p.content, 'player')) || firstImageName(p.content)]));
      const fresh = sanitizeCombatants(e.combatants).filter(c => !have.has(c.id));
      const spots = layout(fresh.length, { x: at.x, y: at.y + grid.size * 2 }, map.grid);
      rows = fresh
        .map((c, i) => ({
          map_id: map.id, kind: 'enemy', label: c.name, color: c.color, combatant_id: c.id,
          // Retrato: la primera imagen de su página de enemigo (la resuelve el navegador).
          image: c.slug && imageOf[c.slug] ? `wiki:${imageOf[c.slug]}` : null,
          defeated: c.hp <= 0, movement: c.movement ?? null,
          x: spots[i].x, y: spots[i].y,
        }));
    } else {
      const fields = sanitizeTokenInput(b, { dm: true });
      if (!fields.label) throw new HttpError(400, 'Ponle un nombre a la ficha');
      rows = [{ map_id: map.id, kind: b.kind === 'enemy' ? 'enemy' : 'npc', ...snapPoint(at.x, at.y, map.grid), ...fields }];
    }

    if (!rows.length) return res.status(200).json({ tokens: [] });
    const saved = check(await db().from('map_tokens').insert(rows).select(TOKEN_COLUMNS));
    await mapVision(map, [...existing, ...saved]); // los PJ nuevos ya ven a su alrededor
    await broadcast(member.campaignId, 'tokens', { mapId: map.id });
    res.status(201).json({ tokens: saved.map(t => tokenPayload(t, member.campaignId)) });
  },
});
