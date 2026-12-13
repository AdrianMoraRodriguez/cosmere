// Avisos: la campanita de la web y las notificaciones del móvil (Web Push).
// Solo servidor. Nunca lanza: un aviso que falla no debe romper la acción.

import webpush from 'web-push';
import { db, check } from './api';

let vapidReady = null;
function setupVapid() {
  if (vapidReady !== null) return vapidReady;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) { vapidReady = false; return false; }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', pub, priv);
  vapidReady = true;
  return true;
}

export const pushEnabled = () => setupVapid();

async function sendPush(usernames, payload) {
  if (!setupVapid() || !usernames.length) return;
  const subs = check(
    await db().from('push_subscriptions').select('id, endpoint, p256dh, auth').in('username', usernames)
  );
  const dead = [];
  await Promise.all(subs.map(async s => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24 },
      );
    } catch (err) {
      // 404/410: el navegador ya no tiene esa suscripción.
      if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(s.id);
      else console.error('Error enviando notificación push:', err?.statusCode || err);
    }
  }));
  if (dead.length) await db().from('push_subscriptions').delete().in('id', dead);
}

// Crea un aviso para cada usuario y lo manda también al móvil.
//   ref: si se repite (misma conversación…), sustituye al aviso anterior sin leer.
export async function notify({ usernames, campaignId = null, kind, title, body = '', link = null, ref = null }) {
  const users = [...new Set(usernames || [])];
  if (!users.length) return;
  try {
    if (ref) {
      check(await db().from('notifications').delete().in('username', users).eq('ref', ref).eq('read', false));
    }
    check(await db().from('notifications').insert(users.map(username => ({
      username, campaign_id: campaignId, kind, title, body: body ? body.slice(0, 300) : null, link, ref,
    }))));
    await sendPush(users, { title, body: body ? body.slice(0, 180) : '', url: link || '/', tag: ref || undefined });
  } catch (err) {
    console.error('Error creando avisos:', err);
  }
}

export async function markRead(username, { ids = null, ref = null, all = false } = {}) {
  let q = db().from('notifications').update({ read: true }).eq('username', username).eq('read', false);
  if (ref) q = q.eq('ref', ref);
  else if (ids) q = q.in('id', ids);
  else if (!all) return;
  check(await q);
}
