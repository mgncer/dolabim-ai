const APP_CACHE = 'dolabim-app-shell-v1';
const PROTECTED_CACHES = new Set([APP_CACHE, 'dolabim-ai-onnx-models-v1']);

const STATIC_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/catalog/cat_01_beyaz_tisort.png',
  '/catalog/cat_02_desenli_triko.png',
  '/catalog/cat_03_acik_mavi_oxford.png',
  '/catalog/cat_04_lacivert_blazer.png',
  '/catalog/cat_05_camel_kaban.png',
  '/catalog/cat_06_zeytin_overshirt.png',
  '/catalog/cat_07_tas_chino.png',
  '/catalog/cat_08_indigo_jean.png',
  '/catalog/cat_09_antrasit_pantolon.png',
  '/catalog/cat_10_kahve_loafer.png',
  '/catalog/cat_11_beyaz_sneaker.png',
  '/catalog/cat_12_kahve_kemer.png',
];

function extractAssetUrlsFromHtml(html) {
  const urls = new Set();
  const regex = /(?:src|href)=["'](\/assets\/[^"']+)["']/g;
  let match;
  while ((match = regex.exec(html)) !== null) {
    urls.add(match[1]);
  }
  return Array.from(urls);
}

function isCacheableResponse(response) {
  return Boolean(response && response.status === 200 && response.type === 'basic');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then(async (cache) => {
        // Fetch index.html first so we can precache Vite's hashed JS/CSS bundles on first visit
        let discoveredAssets = [];
        try {
          const indexRes = await fetch(new Request('/index.html', { cache: 'reload' }));
          if (isCacheableResponse(indexRes)) {
            const htmlText = await indexRes.clone().text();
            discoveredAssets = extractAssetUrlsFromHtml(htmlText);
            await cache.put('/index.html', indexRes);
          }
        } catch {
          // Ignore network errors during install
        }

        const allUrls = Array.from(new Set([...STATIC_PRECACHE_URLS, ...discoveredAssets]));
        await Promise.allSettled(
          allUrls.map((url) =>
            fetch(new Request(url, { cache: 'reload' }))
              .then((res) => (isCacheableResponse(res) ? cache.put(url, res) : undefined))
              .catch(() => undefined),
          ),
        );
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !PROTECTED_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // SPA navigation: network-first with cached index.html offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isCacheableResponse(response)) {
            const clone = response.clone();
            event.waitUntil(caches.open(APP_CACHE).then((cache) => cache.put('/index.html', clone)));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('/index.html');
          return cached ?? Response.error();
        }),
    );
    return;
  }

  // Static app assets, catalog images, icons, and ORT WASM runtime: cache-first + runtime cache
  const isCacheableStatic =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/catalog/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/ort/') ||
    url.pathname === '/manifest.webmanifest';

  if (isCacheableStatic) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (isCacheableResponse(response)) {
              const clone = response.clone();
              event.waitUntil(caches.open(APP_CACHE).then((cache) => cache.put(request, clone)));
            }
            return response;
          })
          .catch(() => Response.error());
      }),
    );
  }
});
