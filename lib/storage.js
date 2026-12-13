// Acceso al bucket privado de imágenes. Solo servidor.
//
// Ruta en Storage: <campaña>/<clave>. La clave es el nombre del archivo en
// minúsculas con los caracteres raros codificados, porque Storage no acepta
// claves con tildes o ñ. sync_obsidian.py usa exactamente la misma regla.

import { db } from './api';

export const BUCKET = 'campaign-images';

export function storageKey(name) {
  return Array.from(String(name).normalize('NFC').toLowerCase())
    .map(ch => (/[a-z0-9 ._()-]/.test(ch) ? ch : `_x${ch.codePointAt(0).toString(16)}_`))
    .join('');
}

export function imagePath(campaignId, name) {
  return `${campaignId}/${storageKey(name)}`;
}

export function bucket() {
  return db().storage.from(BUCKET);
}

export async function signedUrl(path, seconds = 3600) {
  const { data, error } = await bucket().createSignedUrl(path, seconds);
  if (error) return null;
  return data.signedUrl;
}

export async function objectExists(path) {
  const slash = path.lastIndexOf('/');
  const { data, error } = await bucket().list(path.slice(0, slash), {
    search: path.slice(slash + 1),
    limit: 100,
  });
  if (error) throw error;
  return (data || []).some(obj => obj.name === path.slice(slash + 1));
}

// Todas las rutas bajo un prefijo (recorre subcarpetas).
export async function listPrefix(prefix, { recursive = true } = {}) {
  const paths = [];
  const walk = async (dir) => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await bucket().list(dir, { limit: 1000, offset });
      if (error) throw error;
      for (const obj of data || []) {
        const full = `${dir}/${obj.name}`;
        if (obj.id === null) { if (recursive) await walk(full); } else paths.push(full);
      }
      if (!data || data.length < 1000) break;
    }
  };
  await walk(prefix);
  return paths;
}

// Deshace storageKey: "_x00e1_" → "á" (los nombres quedan en minúsculas).
export function nameFromKey(key) {
  return String(key).replace(/_x([0-9a-f]+)_/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

// Borra todo lo que hay bajo un prefijo (al eliminar una campaña).
export async function removePrefix(prefix) {
  const paths = [];
  const walk = async (dir) => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await bucket().list(dir, { limit: 1000, offset });
      if (error) throw error;
      for (const obj of data || []) {
        const full = `${dir}/${obj.name}`;
        if (obj.id === null) await walk(full); // carpeta
        else paths.push(full);
      }
      if (!data || data.length < 1000) break;
    }
  };
  await walk(prefix);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await bucket().remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}

const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
};

export function mimeFromName(name) {
  const ext = String(name).split('.').pop().toLowerCase();
  return MIME_BY_EXT[ext] || null;
}
