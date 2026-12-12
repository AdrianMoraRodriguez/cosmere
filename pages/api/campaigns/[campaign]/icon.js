import { apiHandler, HttpError, requireMember, readRawBody, db, check } from '../../../../lib/api';
import { bucket, mimeFromName, signedUrl } from '../../../../lib/storage';

const MAX_BYTES = 2 * 1024 * 1024;
const ICON_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'];

export const config = { api: { bodyParser: false } };

export default apiHandler({
  // Icono subido desde la web (solo miembros).
  GET: async (req, res) => {
    const member = await requireMember(req, req.query.campaign);
    const campaign = check(
      await db().from('campaigns').select('icon_url').eq('id', member.campaignId).single()
    );
    if (!campaign.icon_url?.startsWith('storage:')) throw new HttpError(404, 'Sin icono');
    const url = await signedUrl(campaign.icon_url.slice('storage:'.length), 3600);
    if (!url) throw new HttpError(404, 'Sin icono');
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.redirect(302, url);
  },

  // Cambiar el icono (DM). Cuerpo = archivo; nombre en X-Filename.
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    const filename = String(req.headers['x-filename'] || '');
    const ext = filename.split('.').pop().toLowerCase();
    if (!ICON_EXTENSIONS.includes(ext)) {
      throw new HttpError(400, `Formato no admitido. Usa: ${ICON_EXTENSIONS.join(', ')}`);
    }
    const body = await readRawBody(req, MAX_BYTES);
    if (body.length === 0) throw new HttpError(400, 'El archivo está vacío');

    // Nombre con fecha: así el navegador no muestra un icono viejo en caché.
    const path = `${member.campaignId}/_campaign/icon-${Date.now()}.${ext}`;
    const { error } = await bucket().upload(path, body, { contentType: mimeFromName(`x.${ext}`), upsert: true });
    if (error) throw error;

    const previous = check(
      await db().from('campaigns').select('icon_url').eq('id', member.campaignId).single()
    ).icon_url;
    check(await db().from('campaigns').update({ icon_url: `storage:${path}` }).eq('id', member.campaignId));
    if (previous?.startsWith('storage:')) await bucket().remove([previous.slice('storage:'.length)]);

    res.status(200).json({ ok: true });
  },
});
