/* ==========================================================================
   DermaEvidence Service Worker (v1.2.1)
   - Network-first with fast offline fallback so deployed updates take effect
     immediately on first load, while offline iPhone mode remains 100% intact.
   ========================================================================== */
const CACHE_NAME = 'derma-evidence-v1.2.1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/inci-engine.js',
  './js/routine-engine.js',
  './js/live-api.js',
  './js/app.js',
  './data/snapshot.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Icons & static images: Cache-First for 0ms visual paint
  if (url.pathname.includes('/icons/')) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req))
    );
    return;
  }

  // HTML, CSS, JS, and Data JSONs: Network-First with cache fallback for instant updates + offline resilience
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
