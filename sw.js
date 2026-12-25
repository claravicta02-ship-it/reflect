// Makes Reflect work offline. Your data is never sent anywhere: this only caches the app's own files.
const VERSION = 'reflect-v6';
const SHELL = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'js/app.js', 'js/db.js', 'js/parser.js', 'js/categorizer.js', 'js/ocr.js', 'js/visuals.js', 'js/pages.js', 'js/travel.js',
  'icons/icon-180.png', 'icons/icon-192.png',
  'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('reflect-') && k !== VERSION && k !== 'reflect-vendor').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;

  // The screenshot reader's big files rarely change: cache first.
  if (url.pathname.includes('/vendor/')) {
    event.respondWith(
      caches.open('reflect-vendor').then(async (cache) => {
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const res = await fetch(event.request);
        if (res.ok) cache.put(event.request, res.clone());
        return res;
      })
    );
    return;
  }

  // The app itself: try the network so updates arrive, fall back to the cache when offline.
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('index.html')))
  );
});
