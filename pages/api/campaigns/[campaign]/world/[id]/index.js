// Un mapa del mundo.
//   GET          → el mapa y sus chinchetas (las ocultas solo para el DM)
//   PATCH (DM)   → { name, description, visibility, allowedUsers, imageUrl,
//                    party: {x,y,visible} | null, trail: bool, route: [] (borrar ruta),
//                    sortOrder, notify: bool }
//   DELETE (DM)  → lo borra con sus chinchetas

import { apiHandler, HttpError, requireMember, db, check } from '../../../../../../lib/api';
import { removeImage } from '../../../../../../lib/media';
import { broadcast } from '../../../../../../lib/liveServer';
import { notify } from '../../../../../../lib/notify';
import {
  MAX_ROUTE, PIN_COLUMNS, normalizeParty, normalizeRoute, parseVisibility, pinPayload, requireWorld, viewableSlugs, viewableWorlds,
  worldAudience, worldPayload,
} from '../../../../../../lib/world';

const text = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const map = await requireWorld(member, req.query.id);
    let pins = check(await db().from('world_pins').select(PIN_COLUMNS).eq('map_id', map.id).order('created_at', { ascending: true }));
    if (member.role !== 'dm') pins = pins.filter(p => !p.hidden);
    const pages = await viewableSlugs(member, pins.map(p => p.page_slug));
    const worlds = await viewableWorlds(member);
    // Lugares de otros mapas que llevan a este (para el botón de «subir»).
    const parents = check(
      await db().from('world_pins').select('id, map_id, label, hidden').eq('campaign_id', member.campaignId).eq('target_map_id', map.id)
    )
      .filter(p => worlds.has(p.map_id) && p.map_id !== map.id && (member.role === 'dm' || !p.hidden))
      .map(p => ({ mapId: p.map_id, mapName: worlds.get(p.map_id).name, pinId: p.id, label: p.label }));
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({ map: worldPayload(map, member), pins: pins.map(p => pinPayload(p, member, pages, worlds)), parents });
  },

  PATCH: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireWorld(member, req.query.id);
    const body = req.body || {};
    const update = {};

    if (body.name !== undefined) {
      const name = text(body.name, 120);
      if (!name) throw new HttpError(400, 'Ponle nombre al mapa');
      update.name = name;
    }
    if (body.description !== undefined) update.description = text(body.description, 2000) || null;
    if (body.visibility !== undefined) Object.assign(update, await parseVisibility(body, member.campaignId));
    if (body.imageUrl !== undefined) {
      const url = text(body.imageUrl, 2000);
      if (url && !/^https:\/\//i.test(url)) throw new HttpError(400, 'El enlace de la imagen tiene que empezar por https://');
      update.image_path = url || null;
    }
    if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) update.sort_order = Math.round(Number(body.sortOrder));

    if (body.party !== undefined) {
      const prev = normalizeParty(map.party);
      const next = body.party === null ? null : normalizeParty({ ...(prev || {}), ...body.party });
      update.party = next;
      // Al mover al grupo con «dejar rastro», la ruta sigue sus pasos.
      const moved = prev && next && (prev.x !== next.x || prev.y !== next.y);
      if (body.trail === true && moved) {
        const route = normalizeRoute(map.route);
        if (!route.length) route.push({ x: prev.x, y: prev.y });
        route.push({ x: next.x, y: next.y });
        update.route = route.slice(-MAX_ROUTE);
      }
    }
    if (Array.isArray(body.route)) update.route = normalizeRoute(body.route);

    if (!Object.keys(update).length) return res.status(200).json({ map: worldPayload(map, member) });
    update.updated_at = new Date().toISOString();
    const saved = check(await db().from('world_maps').update(update).eq('id', map.id).select('*').single());
    if (update.image_path !== undefined && map.image_path && map.image_path !== update.image_path) await removeImage(map.image_path);

    // Aviso a quien acaba de poder verlo.
    if (body.notify === true && update.visibility !== undefined) {
      const before = new Set(await worldAudience(map));
      const fresh = (await worldAudience(saved)).filter(u => !before.has(u));
      await notify({
        usernames: fresh, campaignId: member.campaignId, kind: 'world',
        title: `🗺️ Nuevo mapa: ${saved.name}`, body: 'El DM ha compartido un mapa contigo.',
        link: `/c/${encodeURIComponent(member.campaignId)}/mundo?mapa=${saved.id}`,
      });
    }
    await broadcast(member.campaignId, 'world', { mapId: map.id });
    res.status(200).json({ map: worldPayload(saved, member) });
  },

  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const map = await requireWorld(member, req.query.id);
    check(await db().from('world_maps').delete().eq('id', map.id));
    await removeImage(map.image_path);
    await broadcast(member.campaignId, 'world', { mapId: map.id, deleted: true });
    res.status(200).json({ ok: true });
  },
});
