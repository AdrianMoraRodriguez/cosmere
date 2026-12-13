// Prepara una imagen en el navegador antes de subirla.
//
// Las fotos del móvil suelen pasar de 4 MB (y Vercel corta las peticiones a
// ~4,5 MB) o venir en HEIC. Si la imagen ya es pequeña y de un formato
// admitido se sube tal cual; si no, se reduce a un lado máximo de 2400 px y
// se recomprime (JPEG, o WebP/PNG si tiene transparencia).

const ACCEPTED = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const SAFE_BYTES = 3.5 * 1024 * 1024;
const MAX_SIDE = 2400;

function extOf(name) {
  const dot = String(name || '').lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

function stemOf(name) {
  const dot = String(name || '').lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name) || 'imagen';
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* probar con <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas, type, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

export async function fitImage(file) {
  if (typeof window === 'undefined' || !file) return file;
  const ext = extOf(file.name);
  const accepted = ACCEPTED.includes(ext);
  // Los GIF se dejan tal cual (perderían la animación).
  if (ext === 'gif') return file;

  let image;
  try { image = await decode(file); } catch { return file; } // el servidor dirá qué pasa
  const w = image.width || image.naturalWidth;
  const h = image.height || image.naturalHeight;
  if (!w || !h) return file;
  if (accepted && file.size <= SAFE_BYTES && Math.max(w, h) <= MAX_SIDE) return file;

  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();

  const keepAlpha = ext === 'png' || ext === 'webp';
  let blob = null;
  for (const quality of [0.86, 0.75, 0.6]) {
    blob = keepAlpha ? await toBlob(canvas, 'image/webp', quality) : await toBlob(canvas, 'image/jpeg', quality);
    if (keepAlpha && blob && blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/png');
    if (!blob || blob.size <= SAFE_BYTES) break;
  }
  if (!blob) return file;

  const outExt = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  return new File([blob], `${stemOf(file.name)}.${outExt}`, { type: blob.type });
}
