// «Enseñar ahora»: utilidades compartidas. Solo servidor.

// Con duración, pasado ese tiempo (y un margen por si el móvil tarda en
// enterarse) ya no se puede ver: «se acabó el tiempo».
export const GRACE_SECONDS = 30;

export function isExpired(row, nowMs = Date.now()) {
  if (!row.duration_seconds) return false;
  return nowMs > new Date(row.created_at).getTime() + (row.duration_seconds + GRACE_SECONDS) * 1000;
}
