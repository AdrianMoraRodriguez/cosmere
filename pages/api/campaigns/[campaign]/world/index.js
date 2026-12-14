// Mapas del mundo de la campaña.
//   GET               → los mapas que puedes ver (el DM, todos)
//   GET ?page=<slug>  → chinchetas (visibles para ti) que enlazan a esa página
//   POST (DM)         → crea uno: { name, description, visibility, allowedUsers, imageUrl }

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../lib/api';
import { normalizeSlug } from '../../../../../lib/wiki';
import { WORLD_COLUMNS, canViewWorld, parseVisibility, worldPayload } from '../../../../../lib/world';

const text = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const maps = check(
      await db().from('world_maps').select(WORLD_COLUMNS).eq('campaign_id', member.campaignId)
        .order('sort_order', { ascending: true }).order('created_at', { ascending: true })
    ).filter(m => canViewWorld(m, member));
    res.setHeader('Cache-Control', 'private, no-store');

    if (typeof req.query.page === 'string') {
      const slug = normalizeSlug(req.query.page);
      if (!slug || !maps.length) return res.status(200).json({ pins: [] });
      const q = db().from('world_pins').select('id, map_id, label, hidden').eq('campaign_id', member.campaignId).eq('page_slug', slug);
      const rows = check(await q);
      const byId = new Map(maps.map(m => [m.id, m]));
      const pins = rows
        .filter(p => byId.has(p.map_id) && (member.role === 'dm' || !p.hidden))
        .map(p => ({ id: p.id, mapId: p.map_id, mapName: byId.get(p.map_id).name, label: p.label }));
      return res.status(200).json({ pins });
    }

    const counts = new Map();
    if (maps.length) {
      const q = db().from('world_pins').select('map_id, hidden').in('map_id', maps.map(m => m.id));
      for (const p of check(await q)) {
        if (member.role !== 'dm' && p.hidden) continue;
        counts.set(p.map_id, (counts.get(p.map_id) || 0) + 1);
      }
    }
    res.status(200).json({ maps: maps.map(m => worldPayload(m, member, { pinCount: counts.get(m.id) || 0 })) });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const body = req.body || {};
    const name = text(body.name, 120);
    if (!name) throw new HttpError(400, 'Ponle nombre al mapa');
    const imageUrl = text(body.imageUrl, 2000);
    if (imageUrl && !/^https:\/\//i.test(imageUrl)) throw new HttpError(400, 'El enlace de la imagen tiene que empezar por https://');
    const count = check(await db().from('world_maps').select('id').eq('campaign_id', member.campaignId)).length;
    if (count >= 50) throw new HttpError(400, 'Como mucho 50 mapas por campaña');
    const row = check(
      await db().from('world_maps').insert({
        campaign_id: member.campaignId,
        name,
        description: text(body.description, 2000) || null,
        image_path: imageUrl || null,
        sort_order: count,
        ...(await parseVisibility(body, member.campaignId)),
      }).select('id').single()
    );
    res.status(201).json({ id: row.id });
  },
});
