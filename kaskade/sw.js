// Kaskade – Offline-Speicher. Version hochzählen, wenn sich Dateien ändern.
const CACHE = 'kaskade-v3';
const FILES = [
  './', './index.html', './manifest.webmanifest',
  './css/base.css',
  './css/game.css',
  './css/screens.css',
  './fonts/fredoka.woff2',
  './fonts/nunito.woff2',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/ai.js',
  './js/art.js',
  './js/audio.js',
  './js/data.js',
  './js/engine.js',
  './js/game.js',
  './js/main.js',
  './js/progress.js',
  './js/scene.js',
  './js/screens.js',
  './js/screens/achievements.js',
  './js/screens/collection.js',
  './js/screens/common.js',
  './js/screens/home.js',
  './js/screens/map.js',
  './js/screens/prematch.js',
  './js/screens/result.js',
  './js/screens/settings.js',
  './js/ui.js',
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// Erst Netz (damit Updates ankommen), sonst Cache (offline). 'no-cache' fragt immer beim Server nach,
// damit nach einem Update nie alte und neue Dateien gemischt laufen.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, e.request.mode === 'navigate' ? undefined : { cache: 'no-cache' }).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
