// Service worker: makes the site installable and lets the app itself open without a connection.
// The chronicle's data still needs the internet; this only keeps the page and its scripts.
// Network first, so a new version shows up straight away; the saved copy is only a fallback.
// `cache: 'no-cache'` asks GitHub Pages every time instead of trusting the browser's own cache.
const CACHE = 'chronicle-keeper-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Firebase etc. go straight to the network
  event.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch {
      return (await caches.match(req)) || (await caches.match('./')) || Response.error();
    }
  })());
});
