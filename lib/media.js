// Imágenes sueltas: fotos de perfil, del personaje del DM y de las fichas.
// Solo servidor.

import { HttpError, readRawBody } from './api';
import { bucket, mimeFromName, signedUrl, storageKey } from './storage';

// Manda los bytes de un archivo de Storage (en vez de redirigir). Lo usa la
// copia de seguridad cuando el navegador no puede descargar directamente.
export async function streamFromStorage(res, path) {
  const { data, error } = await bucket().download(path);
  if (error || !data) throw new HttpError(404, 'Sin imagen');
  const buf = Buffer.from(await data.arrayBuffer());
  res.setHeader('Content-Type', mimeFromName(path) || data.type || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=600');
  return res.status(200).send(buf);
}

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const MAX_BYTES = 4 * 1024 * 1024;

// Lee el archivo del cuerpo de la petición (nombre en X-Filename) y lo sube
// a `${prefix}-<fecha>.<ext>`. Devuelve la ruta en Storage.
export async function uploadImage(req, prefix) {
  let filename = '';
  try { filename = decodeURIComponent(String(req.headers['x-filename'] || '')); } catch { /* nombre inválido */ }
  const ext = filename.split('.').pop().toLowerCase();
  if (!IMAGE_EXTENSIONS.includes(ext)) throw new HttpError(400, `Formato no admitido. Usa: ${IMAGE_EXTENSIONS.join(', ')}`);
  const body = await readRawBody(req, MAX_BYTES);
  if (body.length === 0) throw new HttpError(400, 'El archivo está vacío');
  const path = `${prefix}-${Date.now()}.${ext}`;
  const { error } = await bucket().upload(path, body, { contentType: mimeFromName(`x.${ext}`), upsert: true });
  if (error) {
    console.error('[uploadImage]', path, error);
    const status = Number(error.statusCode || error.status) === 413 ? 413 : 502;
    throw new HttpError(status, `No se pudo guardar la imagen en el almacenamiento: ${error.message || 'error desconocido'}`);
  }
  return path;
}

export async function removeImage(path) {
  if (path && !path.startsWith('data:') && !/^https?:/i.test(path)) await bucket().remove([path]);
}

// Responde con la imagen: redirige a una URL firmada (Storage), a la URL
// externa, o decodifica una imagen incrustada (data URL, fichas antiguas).
export async function sendImage(res, value, { raw = false } = {}) {
  if (!value) throw new HttpError(404, 'Sin imagen');
  res.setHeader('Cache-Control', 'private, max-age=600');
  if (value.startsWith('data:')) {
    const m = value.match(/^data:(image\/[a-z0-9.+-]+);base64,(.*)$/i);
    if (!m) throw new HttpError(404, 'Sin imagen');
    res.setHeader('Content-Type', m[1]);
    return res.status(200).send(Buffer.from(m[2], 'base64'));
  }
  if (/^https?:\/\//i.test(value)) return res.redirect(302, value);
  if (raw) return streamFromStorage(res, value);
  const url = await signedUrl(value, 3600);
  if (!url) throw new HttpError(404, 'Sin imagen');
  return res.redirect(302, url);
}

// Versión corta para que el navegador no use una imagen vieja de caché.
export function imageVersion(value) {
  if (!value) return '';
  if (value.startsWith('data:')) return String(value.length);
  return encodeURIComponent(value.split('/').pop().slice(-40));
}

export const userKey = username => storageKey(username);

export function avatarUrl(username, avatarPath) {
  return avatarPath ? `/api/users/${encodeURIComponent(username)}/avatar?v=${imageVersion(avatarPath)}` : null;
}

export function sheetImageUrl(campaignId, sheetId, imageValue) {
  return imageValue
    ? `/api/campaigns/${encodeURIComponent(campaignId)}/sheets/${sheetId}/image?v=${imageVersion(imageValue)}`
    : null;
}

export function personaImageUrl(campaignId, username, imagePath) {
  return imagePath
    ? `/api/campaigns/${encodeURIComponent(campaignId)}/persona-image?user=${encodeURIComponent(username)}&v=${imageVersion(imagePath)}`
    : null;
}
