// Network-first for same-origin GETs: online users always get fresh code,
// the cache only serves as an offline fallback for the app shell.
const CACHE = 'shopping-list-v1';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/icon.svg',
  'assets/css/main.css',
  'assets/js/firebase-config.js',
  'assets/js/utils.js',
  'assets/js/state.js',
  'assets/js/cards.js',
  'assets/js/notes.js',
  'assets/js/map.js',
  'assets/js/editor.js',
  'assets/js/share.js',
  'assets/js/app.js',
  'assets/js/firebase-sync.js',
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
