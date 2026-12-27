// Najprej omrežje (vedno zadnja različica), brez povezave pa shranjena kopija.
const C = 'organizator-v3';
const FILES = ['./', 'css/app.css', 'js/app.js', 'js/views.js', 'js/ui.js', 'js/native.js', 'js/store.js', 'js/google.js', 'js/util.js', 'js/icons.js', 'js/config.js', 'fonts/instrument-sans-latin-wght-normal.woff2', 'fonts/instrument-sans-latin-ext-wght-normal.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('organizator-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(C).then(x => x.put(key, c))); } return r; }).catch(async () => (await caches.match(key)) || Response.error()));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => (l[0] ? l[0].focus() : self.clients.openWindow('./')))); });
