// Copia de seguridad (solo el DM): todo el contenido de la campaña en JSON y
// la lista de imágenes. El navegador descarga las imágenes y monta el zip
// (así no se choca con el límite de tamaño de respuesta de Vercel).

import { worldImageUrl } from '../../../../lib/world';
import { apiHandler, requireMember, db, check } from '../../../../lib/api';
import { listPrefix, nameFromKey } from '../../../../lib/storage';
import { imageUrl } from '../../../../lib/wiki';
import { campaignTemplate } from '../../../../lib/sheetTemplates';
import { publicThemes } from '../../../../lib/themes';
import { loadMembers } from '../../../../lib/members';
import { sheetImageUrl } from '../../../../lib/media';
import { eventPayload } from '../../../../lib/timeline';

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const id = member.campaignId;
    const [campaign, pages, sheets, events, tables, members, files, encounters, sessions, worlds, pins] = await Promise.all([
      db().from('campaigns').select('id, name, icon_url, themes, sheet_preset, sheet_template, created_at').eq('id', id).single(),
      db().from('pages').select('slug, title, content, visibility, allowed_users, spoilers, is_index, is_subindex, kind, enemy, updated_at').eq('campaign_id', id).order('slug'),
      db().from('character_sheets').select('id, username, character_name, data, image_url, created_at, updated_at').eq('campaign', id),
      db().from('timeline_events').select('*').eq('campaign_id', id).order('sort_key', { ascending: true }),
      db().from('random_tables').select('name, description, visibility, entries').eq('campaign_id', id).order('name'),
      loadMembers(id),
      listPrefix(id, { recursive: false }),
      db().from('encounters').select('name, combatants, updated_at').eq('campaign_id', id).order('updated_at', { ascending: false }),
      db().from('game_sessions').select('id, number, title, status, scheduled_at, duration_min, location, summary, dm_notes, page_slugs').eq('campaign_id', id).order('created_at', { ascending: true }),
      db().from('world_maps').select('id, name, description, image_path, visibility, allowed_users, party, route').eq('campaign_id', id).order('sort_order', { ascending: true }),
      db().from('world_pins').select('map_id, x, y, label, icon, color, page_slug, target_map_id, note, hidden').eq('campaign_id', id),
    ]);
    const c = check(campaign);

    // Imágenes: las de la wiki (raíz de la campaña en Storage) y las sueltas.
    const images = files.map(path => {
      const name = nameFromKey(path.slice(id.length + 1));
      return { zipPath: `Wiki/Multimedia/${name}`, url: imageUrl(id, name) };
    });
    const sheetList = check(sheets);
    for (const s of sheetList) {
      if (s.image_url) images.push({ zipPath: `Imágenes/Fichas/${s.character_name} (${s.username})`, url: sheetImageUrl(id, s.id, s.image_url), guessExt: true });
    }
    const eventList = check(events).map(e => eventPayload(e, member));
    for (const e of eventList) {
      if (e.imageUrl) images.push({ zipPath: `Imágenes/Cronología/${e.title}`, url: e.imageUrl, guessExt: true });
    }
    for (const m of members) {
      if (m.persona?.imageUrl) images.push({ zipPath: `Imágenes/Personajes del DM/${m.persona.name}`, url: m.persona.imageUrl, guessExt: true });
    }
    for (const w of worlds.error ? [] : worlds.data) {
      if (w.image_path && !/^https?:/i.test(w.image_path)) images.push({ zipPath: `Imágenes/Mapas del mundo/${w.name}`, url: worldImageUrl({ ...w, campaign_id: id }), guessExt: true });
    }
    const themes = publicThemes(c.themes, id);
    for (const t of themes) {
      if (t.imageUrl) images.push({ zipPath: `Imágenes/Temas/${t.name}`, url: t.imageUrl, guessExt: true });
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      exportedAt: new Date().toISOString(),
      campaign: { id: c.id, name: c.name, createdAt: c.created_at },
      sheetTemplate: campaignTemplate(c),
      themes: themes.map(({ imageUrl: _, ...t }) => t),
      members: members.map(m => ({
        username: m.username, role: m.role, bio: m.bio,
        mainCharacter: m.mainCharacter?.name || null,
        persona: m.persona ? { name: m.persona.name, bio: m.persona.bio } : null,
      })),
      pages: check(pages),
      sheets: sheetList.map(({ image_url: _, ...s }) => s),
      events: eventList.map(({ imageUrl: _, ...e }) => e),
      tables: check(tables),
      encounters: encounters.error ? [] : encounters.data,
      sessions: sessions.error ? [] : sessions.data,
      worldMaps: worlds.error ? [] : worlds.data.map(({ image_path, ...w }) => ({
        ...w,
        image: image_path && /^https?:/i.test(image_path) ? image_path : null,
        pins: (pins.error ? [] : pins.data).filter(p => p.map_id === w.id).map(({ map_id: _, ...p }) => p),
      })),
      images,
    });
  },
});
