// Apariencia de una página índice: icono, subtítulo y sección del menú.
//   GET  ?slug=…          → la imagen del icono (si la página es visible para ti)
//   PUT  ?slug=… (DM)     → { icon: { type, value, tint } | null, subtitle, section }
//                           (type 'image' conserva la imagen ya subida)
//   POST ?slug=… (DM)     → sube una imagen como icono (X-Filename + bytes)
//
// Va aparte del editor para poder cambiarlo sin tocar el contenido (y sin
// crear conflictos con las notas que vienen de Obsidian).

import { apiHandler, HttpError, requireMember, db, check } from '../../../../lib/api';
import { removeImage, streamFromStorage, uploadImage } from '../../../../lib/media';
import { appearancePayload, normalizeAppearance, requireVisiblePage } from '../../../../lib/pages';

export const config = { api: { bodyParser: false } };

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 20000) throw new HttpError(413, 'Demasiado grande');
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw new HttpError(400, 'JSON no válido'); }
}

async function save(member, page, appearance) {
  const clean = normalizeAppearance(appearance);
  check(await db().from('pages').update({ appearance: clean }).eq('id', page.id));
  // La imagen anterior ya no se usa.
  const before = normalizeAppearance(page.appearance)?.icon;
  if (before?.type === 'image' && before.path !== clean?.icon?.path) await removeImage(before.path);
  return appearancePayload({ ...page, appearance: clean }, member.campaignId);
}

export default apiHandler({
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const page = await requireVisiblePage(member, String(req.query.slug || ''));
    const icon = normalizeAppearance(page.appearance)?.icon;
    if (icon?.type !== 'image') throw new HttpError(404, 'Sin imagen');
    // Se sirve directamente (no redirección): así se puede usar como máscara CSS.
    await streamFromStorage(res, icon.path);
  },

  PUT: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const page = await requireVisiblePage(member, String(req.query.slug || ''));
    const body = await readJson(req);
    const current = normalizeAppearance(page.appearance) || {};
    let icon = null;
    if (body.icon?.type === 'image') {
      if (current.icon?.type !== 'image') throw new HttpError(400, 'Primero sube la imagen del icono');
      icon = { ...current.icon, tint: body.icon.tint !== false };
    } else if (body.icon) icon = body.icon;
    const appearance = await save(member, page, { icon, subtitle: body.subtitle, section: body.section });
    res.status(200).json({ appearance });
  },

  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const page = await requireVisiblePage(member, String(req.query.slug || ''));
    const path = await uploadImage(req, `${member.campaignId}/_iconos/${page.id}`);
    const current = normalizeAppearance(page.appearance) || {};
    const tint = req.query.tint === '0' ? false : req.query.tint === '1' ? true : current.icon?.tint !== false;
    const appearance = await save(member, page, { ...current, icon: { type: 'image', path, tint } });
    res.status(200).json({ appearance });
  },
});
