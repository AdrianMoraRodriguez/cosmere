// Cliente para las API routes, desde el navegador.

import { fitImage } from './imageFit';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ── Vista de jugador (DM) ───────────────────────────────────────────────────
// Se guarda por pestaña (sessionStorage): una pestaña puede ser «jugador» y
// otra seguir siendo DM. '*' = cualquier jugador (solo lo que es para todos).

const VIEW_KEY = id => `arcanum:view-as:${id}`;
const CAMPAIGN_URL = /^\/api\/campaigns\/([^/?]+)(?:[/?]|$)/;

export function getViewAs(campaignId) {
  try { return sessionStorage.getItem(VIEW_KEY(campaignId)); } catch { return null; }
}
export function setViewAs(campaignId, username) {
  try {
    if (username) sessionStorage.setItem(VIEW_KEY(campaignId), username);
    else sessionStorage.removeItem(VIEW_KEY(campaignId));
  } catch { /* nada */ }
}

function goToLogin() {
  const here = window.location.pathname + window.location.search;
  if (window.location.pathname.startsWith('/login')) return;
  window.location.href = `/login?next=${encodeURIComponent(here)}`;
}

// api('/api/x')                         → GET
// api('/api/x', { method: 'POST', body: {...} })
// api('/api/x', { method: 'POST', file }) → sube un archivo tal cual
// Con { redirectOn401: false } no manda al login si no hay sesión.
export async function api(url, { method = 'GET', body, file, headers = {}, redirectOn401 = true } = {}) {
  const init = { method, headers: { ...headers }, credentials: 'same-origin' };
  const campaignMatch = typeof window !== 'undefined' && url.match(CAMPAIGN_URL);
  const viewAs = campaignMatch ? getViewAs(decodeURIComponent(campaignMatch[1])) : null;
  if (viewAs) {
    if (method !== 'GET') throw new ApiError(423, 'Estás en la vista de jugador: sal de ella para hacer cambios.');
    init.headers['X-View-As'] = encodeURIComponent(viewAs);
  }
  // Los SVG se suben tal cual (son vectoriales; el servidor los limpia).
  const isSvg = file && (String(file.type).startsWith('image/svg') || /\.svg$/i.test(file.name || ''));
  if (file && !isSvg && method === 'POST' && (String(file.type).startsWith('image/') || /\.(heic|heif|png|jpe?g|webp|bmp|avif)$/i.test(file.name || ''))) {
    file = await fitImage(file);
  }
  if (file) {
    init.body = file;
    init.headers['Content-Type'] = file.type || 'application/octet-stream';
    init.headers['X-Filename'] = encodeURIComponent(file.name || 'imagen.png');
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor');
  }

  let data = null;
  try { data = await res.json(); } catch { /* respuesta sin JSON */ }

  if (!res.ok) {
    if (res.status === 401 && redirectOn401 && typeof window !== 'undefined') goToLogin();
    const fallback = res.status === 413
      ? 'El archivo es demasiado grande para subirlo (máximo 4 MB)'
      : `Error ${res.status}`;
    throw new ApiError(res.status, data?.message || fallback);
  }
  return data;
}

export async function logout() {
  try { await api('/api/logout', { method: 'POST', redirectOn401: false }); } catch { /* da igual */ }
  window.location.href = '/login';
}

export function getInitials(username) {
  if (!username) return '?';
  const parts = username.trim().split(/[\s_.-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return username.slice(0, 2).toUpperCase();
}
