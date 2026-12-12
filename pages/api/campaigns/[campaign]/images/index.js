import { apiHandler, HttpError, requireMember, readRawBody } from '../../../../../lib/api';
import { imageBaseName, IMAGE_EXTENSIONS } from '../../../../../lib/wiki';
import { bucket, imagePath, mimeFromName, objectExists } from '../../../../../lib/storage';

// Vercel limita el cuerpo de las peticiones a ~4,5 MB.
const MAX_BYTES = 4 * 1024 * 1024;

export const config = { api: { bodyParser: false } };

// Subir una imagen desde el editor (DM). El cuerpo es el archivo tal cual y
// el nombre va en la cabecera X-Filename. Si ya existe una imagen con ese
// nombre se añade un sufijo, para no sobrescribir la de otra página.
export default apiHandler({
  POST: async (req, res) => {
    const member = await requireMember(req, req.query.campaign, { dm: true });

    let original = '';
    try { original = decodeURIComponent(String(req.headers['x-filename'] || '')); } catch { /* nombre inválido */ }
    original = imageBaseName(original).replace(/[[\]|#^]/g, '').trim();
    const dot = original.lastIndexOf('.');
    const ext = dot > 0 ? original.slice(dot + 1).toLowerCase() : '';
    if (!IMAGE_EXTENSIONS.includes(ext)) {
      throw new HttpError(400, `Formato no admitido. Usa: ${IMAGE_EXTENSIONS.join(', ')}`);
    }
    const stem = original.slice(0, dot).slice(0, 80) || 'imagen';

    const body = await readRawBody(req, MAX_BYTES);
    if (body.length === 0) throw new HttpError(400, 'El archivo está vacío');

    let name = `${stem}.${ext}`;
    for (let i = 2; await objectExists(imagePath(member.campaignId, name)); i++) {
      name = `${stem} ${i}.${ext}`;
      if (i > 200) throw new HttpError(409, 'Demasiadas imágenes con el mismo nombre');
    }

    const { error } = await bucket().upload(imagePath(member.campaignId, name), body, {
      contentType: mimeFromName(name),
      upsert: false,
    });
    if (error) throw error;

    res.status(201).json({ name, markdown: `![[${name}]]` });
  },
});
