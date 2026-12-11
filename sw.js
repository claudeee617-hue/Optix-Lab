/* OPTIX LAB offline app-shell cache.
   Provider requests, prompts, authorization headers, and API bodies are never cached.
   Increment CACHE_NAME when changing the deployed shell/cache strategy. */
const CACHE_NAME = 'optix-shell-v1.1.0';
const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './public/icons/optix-mark.svg'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('optix-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization') || request.cache === 'no-store') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (url.search || url.hash) return;

  const isNavigation = request.mode === 'navigate';
  const isStaticAsset = /\.(?:js|mjs|css|svg|png|webp|woff2?|webmanifest)$/i.test(url.pathname);
  if (!isNavigation && !isStaticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (isNavigation) {
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic' && !response.headers.has('Set-Cookie')) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || (await cache.match('./index.html')) || Response.error();
      }
    }

    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === 'basic' && !response.headers.has('Set-Cookie') && !(response.headers.get('Cache-Control') || '').toLowerCase().includes('no-store')) {
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
