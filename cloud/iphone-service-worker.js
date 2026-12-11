self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('syro-iphone-') && key !== CACHE)
      .map((key) => caches.delete(key)),
  )));
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const asset = event.request.mode === 'navigate' && url.pathname === '/iphone/' ? '/iphone/' : url.pathname;
  if (!ASSETS.includes(asset)) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(asset)) ?? fetch(event.request)));
});
