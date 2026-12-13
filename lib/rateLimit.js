// Límite de intentos por IP (registro, login fallido). Solo servidor.
// La IP se guarda como hash, nunca en claro.

import { createHash } from 'crypto';
import { HttpError, db, check } from './api';

export function clientKey(req, extra = '') {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'desconocida';
  return createHash('sha256').update(`${process.env.SESSION_SECRET || ''}|${ip}|${extra.toLowerCase()}`).digest('hex').slice(0, 40);
}

async function recent(kind, key, minutes) {
  const since = new Date(Date.now() - minutes * 60000).toISOString();
  return check(
    await db().from('auth_attempts').select('id').eq('kind', kind).eq('key', key).gt('created_at', since).limit(200)
  ).length;
}

export async function assertNotLimited(kind, key, { max, minutes, message }) {
  if (await recent(kind, key, minutes) >= max) throw new HttpError(429, message);
}

export async function recordAttempt(kind, key) {
  check(await db().from('auth_attempts').insert({ kind, key }));
  // Limpieza: lo de hace más de un día ya no sirve.
  if (Math.random() < 0.05) {
    await db().from('auth_attempts').delete().lt('created_at', new Date(Date.now() - 86400000).toISOString());
  }
}

export const registrationOpen = () => String(process.env.OPEN_REGISTRATION ?? 'true').toLowerCase() !== 'false';
