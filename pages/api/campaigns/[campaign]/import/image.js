// Subir una imagen de las notas importadas, con su nombre tal cual (como la
// sincronización de Obsidian), para que ![[imagen.png]] funcione.
//   POST ?replace=1 (DM) · X-Filename + bytes
// Si ya hay una imagen con ese nombre, no se toca (salvo con replace=1).

import { apiHandler, HttpError, requireMember, readRawBody } from '../../../../../lib/api';
import { IMAGE_EXTENSIONS, imageBaseName } from '../../../../../lib/wiki';
import { bucket, imagePath, mimeFromName, objectExists } from '../../../../../lib/storage';

export const config = { api: { bodyParser: false } };
const MAX_BYTES = 4 * 1024 * 1024;

export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });
    let name = '';
    try { name = imageBaseName(decodeURIComponent(String(req.headers['x-filename'] || ''))); } catch { /* nombre inválido */ }
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    if (!name || !IMAGE_EXTENSIONS.includes(ext)) throw new HttpError(400, `${name || 'Archivo'}: formato no admitido`);
    const path = imagePath(member.campaignId, name);
    const replace = req.query.replace === '1';
    if (!replace && await objectExists(path)) return res.status(200).json({ name, status: 'kept' });
    const data = await readRawBody(req, MAX_BYTES);
    if (!data.length) throw new HttpError(400, `${name}: archivo vacío`);
    const { error } = await bucket().upload(path, data, { contentType: mimeFromName(name) || 'application/octet-stream', upsert: true });
    if (error) throw new HttpError(502, `${name}: no se pudo guardar (${error.message || 'error'})`);
    res.status(200).json({ name, status: 'uploaded' });
  },
});
