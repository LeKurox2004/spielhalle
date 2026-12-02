// Service Worker der Spielhalle: macht die Seite als App installierbar.
// Netzwerk zuerst, damit Updates sofort ankommen; Cache nur als Notlösung ohne Netz.
const CACHE = 'spielhalle-v1';
const SHELL = ['/', '/style.css', '/app.js', '/sound.js', '/icons.js', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('spielhalle-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Ohrwurm hat seinen eigenen Service Worker
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/ohrwurm')) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
