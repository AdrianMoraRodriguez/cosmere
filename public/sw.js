// Service worker de Arcanum: permite instalar la web como app y recibir
// notificaciones (v2: icono de barra de estado). No guarda páginas en caché (siempre se ve lo último).

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

// Necesario para que el navegador ofrezca "Instalar": deja pasar todo a la red.
self.addEventListener('fetch', () => {});

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'Arcanum', body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'Arcanum', {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    // Android pinta el icono pequeño de la barra de estado solo con la forma
    // (canal alfa): tiene que ser una silueta blanca sobre transparente.
    badge: '/icons/badge-96.png',
    tag: data.tag,
    renotify: Boolean(data.tag),
    data: { url: data.url || '/' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of all) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) return client.navigate(url);
        return undefined;
      }
    }
    return self.clients.openWindow(url);
  })());
});
