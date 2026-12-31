const APP_CACHE = 'dolabim-app-shell-v1.2.1';
const PROTECTED_CACHES = new Set([APP_CACHE, 'dolabim-ai-onnx-models-v1']);

const SCOPE_PATH = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const withScope = (path) => `${SCOPE_PATH}${path.startsWith('/') ? path : `/${path}`}`;
const ROOT_URL = `${SCOPE_PATH}/`;
const INDEX_URL = withScope('/index.html');
const SW_ASSETS_URL = withScope('/sw-assets.json');

const STATIC_PRECACHE_PATHS = [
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

const STATIC_PRECACHE_URLS = STATIC_PRECACHE_PATHS.map((p) =>
  p === '/' ? ROOT_URL : withScope(p),
);

function extractAssetUrlsFromHtml(html) {
  const urls = new Set();
  const regex = /(?:src|href)=["']([^"']*\/assets\/[^"']+)["']/g;
  let match;
  while ((match = regex.exec(html)) !== null) {
    try {
      const resolved = new URL(match[1], self.registration.scope);
      if (resolved.origin === self.location.origin) {
        urls.add(resolved.pathname);
      }
    } catch {
      // Ignore malformed href/src
    }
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
        let discoveredAssets = [];
        try {
          const indexRes = await fetch(new Request(INDEX_URL, { cache: 'reload' }));
          if (isCacheableResponse(indexRes)) {
            const htmlText = await indexRes.clone().text();
            discoveredAssets = extractAssetUrlsFromHtml(htmlText);
            await cache.put(INDEX_URL, indexRes.clone());
            await cache.put(ROOT_URL, indexRes);
          }
        } catch {
          // Ignore network errors during install
        }

        let lazyChunkAssets = [];
        try {
          const manifestRes = await fetch(new Request(SW_ASSETS_URL, { cache: 'reload' }));
          if (isCacheableResponse(manifestRes)) {
            const parsed = await manifestRes.json();
            if (Array.isArray(parsed?.assets)) {
              lazyChunkAssets = parsed.assets.map((p) => withScope(p));
            }
          }
        } catch {
          // Optional manifest
        }

        const allUrls = Array.from(
          new Set([...STATIC_PRECACHE_URLS, ...discoveredAssets, ...lazyChunkAssets]),
        );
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
            event.waitUntil(
              caches.open(APP_CACHE).then(async (cache) => {
                await cache.put(INDEX_URL, clone.clone());
                await cache.put(ROOT_URL, clone);
              }),
            );
          }
          return response;
        })
        .catch(async () => {
          const cached = (await caches.match(INDEX_URL)) ?? (await caches.match(ROOT_URL));
          return cached ?? Response.error();
        }),
    );
    return;
  }

  // Static app assets, catalog images, icons, and ORT WASM runtime: cache-first + runtime cache
  const isCacheableStatic =
    url.pathname.startsWith(withScope('/assets/')) ||
    url.pathname.startsWith(withScope('/catalog/')) ||
    url.pathname.startsWith(withScope('/icons/')) ||
    url.pathname.startsWith(withScope('/ort/')) ||
    url.pathname === withScope('/manifest.webmanifest');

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
