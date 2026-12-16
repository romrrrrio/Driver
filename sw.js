const CACHE_NAME = 'marshrut-kontrol-shell-v19';
const APP_ROOT = self.registration.scope;
const APP_SHELL = [
  APP_ROOT,
  new URL('index.html', APP_ROOT).href,
  new URL('finance.js', APP_ROOT).href,
  new URL('wallet.js', APP_ROOT).href,
  new URL('guide.html', APP_ROOT).href,
  new URL('manifest.webmanifest', APP_ROOT).href,
  new URL('icon.svg', APP_ROOT).href,
  new URL('apple-touch-icon.png', APP_ROOT).href,
  new URL('icon-192.png', APP_ROOT).href,
  new URL('icon-512.png', APP_ROOT).href,
  new URL('mk-icon-180.png', APP_ROOT).href,
  new URL('mk-icon-192.png', APP_ROOT).href,
  new URL('mk-icon-512.png', APP_ROOT).href
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('marshrut-kontrol-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(APP_ROOT)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
          if (url.pathname === new URL(APP_ROOT).pathname || url.pathname === new URL('index.html', APP_ROOT).pathname) {
            await cache.put(APP_ROOT, response.clone());
          }
        }
        return response;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request, { ignoreSearch: true }))
          || (await cache.match(APP_ROOT))
          || (await cache.match(new URL('index.html', APP_ROOT).href))
          || new Response('Офлайн-копія ще не збережена. Підключіться до інтернету та відкрийте додаток один раз.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return new Response('', { status: 503, statusText: 'Offline' });
    }
  })());
});

