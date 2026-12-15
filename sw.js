const CACHE_NAME = 'domino-royal-v1.1.0';
const APP_SHELL = [
  './', './index.html', './manifest.json',
  './css/variables.css', './css/reset.css', './css/layout.css', './css/components.css', './css/game-table.css', './css/animations.css', './css/responsive.css',
  './js/app.js', './js/core/domino-engine.js', './js/ai/ai-engine.js', './js/systems/storage.js', './js/systems/i18n.js', './js/systems/audio.js',
  './assets/icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(request).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => {
      if (response && response.ok) {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
      }
      return response;
    }).catch(() => caches.match('./index.html'));
  }));
});
