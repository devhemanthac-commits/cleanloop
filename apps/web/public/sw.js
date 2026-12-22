// Minimal safe PWA app-shell service worker.
// Does NOT cache private API responses, signed media, or claim offline report synchronization.
const CACHE_NAME = 'cleanloop-v2-shell-v1';
const APP_SHELL = ['/', '/offline', '/manifest.webmanifest', '/icons/cleanloop-mark.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/')) return; // never cache authenticated/private API responses

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/offline') || caches.match('/'))
    );
  }
});
