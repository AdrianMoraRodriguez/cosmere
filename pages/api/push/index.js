// Suscripción de este navegador a las notificaciones (Web Push).
//   GET    → la clave pública para suscribirse (y si está activado en el servidor)
//   POST   { subscription } → guarda la suscripción de este navegador
//   DELETE { endpoint }     → la borra

import { apiHandler, HttpError, requireUser, db, check } from '../../../lib/api';
import { pushEnabled } from '../../../lib/notify';

export default apiHandler({
  GET: async (req, res) => {
    await requireUser(req);
    res.status(200).json({ enabled: pushEnabled(), publicKey: process.env.VAPID_PUBLIC_KEY || null });
  },

  POST: async (req, res) => {
    const { username } = await requireUser(req);
    const sub = req.body?.subscription;
    const endpoint = String(sub?.endpoint || '');
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      throw new HttpError(400, 'Suscripción no válida');
    }
    check(await db().from('push_subscriptions').upsert({
      username, endpoint, p256dh: String(sub.keys.p256dh).slice(0, 200), auth: String(sub.keys.auth).slice(0, 100),
      user_agent: String(req.headers['user-agent'] || '').slice(0, 300),
    }, { onConflict: 'endpoint' }));
    res.status(200).json({ ok: true });
  },

  DELETE: async (req, res) => {
    const { username } = await requireUser(req);
    const endpoint = String(req.body?.endpoint || '');
    if (endpoint) check(await db().from('push_subscriptions').delete().eq('username', username).eq('endpoint', endpoint));
    res.status(200).json({ ok: true });
  },
});
