// Offline support. App files come from the network when it answers quickly (so updates
// show up right away) and from the cache otherwise. Fonts are cached on first use.
const VERSION = 'v4';
const APP = `mindspace-app-${VERSION}`;
const FONTS = 'mindspace-fonts';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/main.js',
  'js/i18n.js',
  'js/store.js',
  'js/ui.js',
  'js/board.js',
  'js/editor.js',
  'js/pickers.js',
  'js/images.js',
  'js/seed.js',
  'js/youtube.js',
  'assets/icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/maskable-512.png',
  'assets/icons/apple-touch-icon.png',
];
const NETWORK_WAIT = 3500;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('mindspace-app-') && key !== APP) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) event.respondWith(networkFirst(req));
  else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') event.respondWith(cacheFirst(req, FONTS));
  // Everything else (YouTube thumbnails and players) goes straight to the network.
});

async function networkFirst(req) {
  const cache = await caches.open(APP);
  const network = fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') cache.put(req.mode === 'navigate' ? './' : req, res.clone());
    return res;
  });
  try {
    return await Promise.race([network, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), NETWORK_WAIT))]);
  } catch {
    const cached = await cache.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true });
    if (cached) return cached;
    return network; // nothing cached: wait for the network after all
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}
