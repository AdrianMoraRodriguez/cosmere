// Temas creados por el DM para la campaña. Los ven y pueden elegir todos los
// miembros (llegan en GET /api/campaigns/[campaign]); aquí solo se editan.

import { randomBytes } from 'crypto';
import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { bucket } from '../../../../lib/storage';
import { MAX_CAMPAIGN_THEMES, normalizeCustomTheme } from '../../../../lib/themes';

async function loadThemes(campaignId) {
  const row = check(await db().from('campaigns').select('themes').eq('id', campaignId).single());
  return Array.isArray(row.themes) ? row.themes : [];
}

async function saveThemes(campaignId, themes) {
  check(await db().from('campaigns').update({ themes }).eq('id', campaignId));
}

function parse(body) {
  try { return normalizeCustomTheme(body); } catch (err) { throw new HttpError(400, err.message); }
}

export default apiHandler({
  // Crear un tema (DM).
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const theme = parse(req.body);
    const themes = await loadThemes(member.campaignId);
    if (themes.length >= MAX_CAMPAIGN_THEMES) throw new HttpError(400, `Máximo ${MAX_CAMPAIGN_THEMES} temas por campaña`);
    const id = randomBytes(5).toString('hex');
    await saveThemes(member.campaignId, [...themes, { id, ...theme }]);
    res.status(201).json({ id });
  },

  // Editar un tema (DM). ?id=
  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const id = String(req.query.id || '');
    const theme = parse(req.body);
    const themes = await loadThemes(member.campaignId);
    const i = themes.findIndex(t => t.id === id);
    if (i === -1) throw new HttpError(404, 'Ese tema ya no existe');
    themes[i] = { id, ...theme, ...(themes[i].image ? { image: themes[i].image } : {}) };
    await saveThemes(member.campaignId, themes);
    res.status(200).json({ ok: true });
  },

  // Borrar un tema (DM). ?id=
  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const id = String(req.query.id || '');
    const themes = await loadThemes(member.campaignId);
    const theme = themes.find(t => t.id === id);
    if (!theme) throw new HttpError(404, 'Ese tema ya no existe');
    await saveThemes(member.campaignId, themes.filter(t => t.id !== id));
    if (theme.image) await bucket().remove([theme.image]);
    res.status(200).json({ ok: true });
  },
});
