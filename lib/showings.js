// «Enseñar ahora»: utilidades compartidas. Solo servidor.

import { db, check } from './api';

// Con duración, pasado ese tiempo (y un margen por si el móvil tarda en
// enterarse) ya no se puede ver: «se acabó el tiempo».
export const GRACE_SECONDS = 30;
// Margen desde que el jugador lo abre (lo que tarda en cargar la imagen).
export const OPEN_GRACE_SECONDS = 3;

// Momento (ms) a partir del cual este jugador ya no puede verlo, o null si
// no caduca (sin duración). Con duración, cada jugador la tiene UNA vez:
// desde que lo abre; si lo cierra antes, se acabó.
export function deadlineFor(row, view) {
  if (!row.duration_seconds) return null;
  if (view?.closed_at) return new Date(view.closed_at).getTime();
  const fromShow = new Date(row.created_at).getTime() + (row.duration_seconds + GRACE_SECONDS) * 1000;
  if (!view?.opened_at) return fromShow;
  const fromOpen = new Date(view.opened_at).getTime() + (row.duration_seconds + OPEN_GRACE_SECONDS) * 1000;
  return Math.min(fromShow, fromOpen);
}

export function isExpired(row, nowMs = Date.now(), view = null) {
  const end = deadlineFor(row, view);
  return end !== null && nowMs > end;
}

// Lo que ha abierto (y cerrado) este jugador de esas cosas enseñadas.
export async function loadViews(ids, username) {
  if (!ids.length) return new Map();
  const rows = check(await db().from('showing_views').select('showing_id, opened_at, closed_at').eq('username', username).in('showing_id', ids));
  return new Map(rows.map(r => [r.showing_id, r]));
}
