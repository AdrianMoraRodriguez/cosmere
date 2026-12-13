// Imagen de fondo de un tema de la campaña. ?id=<id del tema>

import { apiHandler, HttpError, requireMember, readRawBody, db, check } from '../../../../lib/api';
import { bucket, mimeFromName, signedUrl } from '../../../../lib/storage';
import { streamFromStorage } from '../../../../lib/media';

const MAX_BYTES = 4 * 1024 * 1024;
const EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];

export const config = { api: { bodyParser: false } };

async function loadThemes(campaignId) {
  const row = check(await db().from('campaigns').select('themes').eq('id', campaignId).single());
  return Array.isArray(row.themes) ? row.themes : [];
}

function findTheme(themes, id) {
  const i = themes.findIndex(t => t.id === String(id || ''));
  if (i === -1) throw new HttpError(404, 'Ese tema ya no existe');
  return i;
}

export default apiHandler({
  // Ver la imagen (miembros).
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const themes = await loadThemes(member.campaignId);
    const theme = themes[findTheme(themes, req.query.id)];
    if (theme.image && req.query.raw === '1') return streamFromStorage(res, theme.image);
    const url = theme.image ? await signedUrl(theme.image, 3600) : null;
    if (!url) throw new HttpError(404, 'Sin imagen de fondo');
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.redirect(302, url);
  },

  // Subir o cambiar la imagen (DM). Cuerpo = archivo; nombre en X-Filename.
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    let filename = '';
    try { filename = decodeURIComponent(String(req.headers['x-filename'] || '')); } catch { /* nombre inválido */ }
    const ext = filename.split('.').pop().toLowerCase();
    if (!EXTENSIONS.includes(ext)) throw new HttpError(400, `Formato no admitido. Usa: ${EXTENSIONS.join(', ')}`);
    const body = await readRawBody(req, MAX_BYTES);
    if (body.length === 0) throw new HttpError(400, 'El archivo está vacío');

    let themes = await loadThemes(member.campaignId);
    let i = findTheme(themes, req.query.id);
    const path = `${member.campaignId}/_campaign/theme-${themes[i].id}-${Date.now()}.${ext}`;
    const { error } = await bucket().upload(path, body, { contentType: mimeFromName(`x.${ext}`), upsert: true });
    if (error) throw error;

    // Se vuelve a leer por si alguien cambió los temas mientras se subía.
    themes = await loadThemes(member.campaignId);
    i = findTheme(themes, req.query.id);
    const previous = themes[i].image;
    themes[i] = { ...themes[i], image: path };
    check(await db().from('campaigns').update({ themes }).eq('id', member.campaignId));
    if (previous) await bucket().remove([previous]);
    res.status(200).json({ ok: true });
  },

  // Quitar la imagen (DM).
  DELETE: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const themes = await loadThemes(member.campaignId);
    const i = findTheme(themes, req.query.id);
    const { image, ...rest } = themes[i];
    if (image) {
      themes[i] = rest;
      check(await db().from('campaigns').update({ themes }).eq('id', member.campaignId));
      await bucket().remove([image]);
    }
    res.status(200).json({ ok: true });
  },
});
