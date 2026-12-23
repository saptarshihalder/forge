// Keeps the field kit working without signal. Pages come from the network when there is one;
// everything else has a content hash in its name, so a saved copy is always right,
// even where the server marks its answers as varying by origin.
const CACHE = 'forge-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.all(e.data.map(async (url) => (await c.match(url, { ignoreVary: true })) || c.add(url))))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const fresh = () => fetch(e.request).then((r) => {
    if (r.ok) {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return r;
  });
  const saved = () => caches.match(e.request, { ignoreVary: true, ignoreSearch: e.request.mode === 'navigate' });
  e.respondWith(e.request.mode === 'navigate' ? fresh().catch(saved) : saved().then((r) => r || fresh()));
});
