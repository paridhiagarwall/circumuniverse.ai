// Minimal service worker for installability (issue #118). Scope is
// deliberately narrow: cache the hashed, immutable static assets Vite builds
// (JS/CSS/images) cache-first, since a new deploy ships new filenames anyway —
// and never touch /api/* or navigation requests, which must always hit the
// network so an admin or customer never acts on stale data. No offline queueing
// or background sync; this only makes "Add to Home Screen" available.
const CACHE_NAME = 'sne-static-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') return;
  if (!url.pathname.startsWith('/assets/') && !/\.(png|svg|ico|webmanifest)$/.test(url.pathname)) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
