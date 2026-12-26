// Keeps Kilnframe playable offline once it has been opened from a normal site.
// The app's own files are cached on install; after that every request is
// answered from the cache first and refreshed from the network behind it.
const CACHE = 'kilnframe-v20';
const FILES = [
  './',
  './index.html',
  './icon.svg',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './src/main.js',
  './src/game.js',
  './src/rules.js',
  './src/render.js',
  './src/textures.js',
  './src/audio.js',
  './src/music.js',
  './src/ghost.js',
  './src/words.js',
  './src/demo.js',
  './src/flipbook.js',
  './src/gif.js',
  './src/side.js',
  './src/rng.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request, { ignoreSearch: true });
      const fresh = fetch(e.request)
        .then((res) => {
          if (res.ok) c.put(e.request, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || fresh;
    }),
  );
});
