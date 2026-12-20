// Budgetr service worker: makes the app open with no internet connection.
// Network first, so you always get the latest version when online; falls back to the
// saved copy when offline. Your budget data is in localStorage, not in this cache.
//
// Change VERSION whenever you publish an update: a changed sw.js is how open copies of the
// app (like the one on your Home Screen) find out there's a new version and reload.

const VERSION = 4;
const CACHE = `budgetr-v${VERSION}`;
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/logic.js',
  './js/store.js',
  './js/theme.js',
  './js/icons.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's own short-term cache, so the saved copy is the latest.
  const requests = SHELL.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    // no-cache: always check with the server (a quick "not modified" if nothing changed), instead
    // of using a copy the browser may hold for up to 10 minutes. Otherwise an update could load
    // a mix of old and new files.
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
  );
});
