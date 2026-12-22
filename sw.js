// Network-first for same-origin GETs: online users always get fresh code,
// the cache only serves as an offline fallback for the app shell.
const CACHE = 'shopping-list-v4';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/icon.svg',
  'assets/css/main.css?v=20261223c',
  'assets/js/firebase-config.js?v=20261223c',
  'assets/js/utils.js?v=20261223c',
  'assets/js/state.js?v=20261223c',
  'assets/js/cards.js?v=20261223c',
  'assets/js/notes.js?v=20261223c',
  'assets/js/map.js?v=20261223c',
  'assets/js/editor.js?v=20261223c',
  'assets/js/share.js?v=20261223c',
  'assets/js/app.js?v=20261223c',
  'assets/js/firebase-sync.js?v=20261223c',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
