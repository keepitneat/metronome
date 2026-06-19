/* Just the Metronome — Service Worker. Precaches the app shell for offline +
 * PWA install. Bump CACHE_VERSION on any import-graph change (new module →
 * add to APP_SHELL AND bump the version). Network-first; cache is the fallback. */

const CACHE_VERSION = 'v3';
const CACHE_NAME = `just-the-metronome-${CACHE_VERSION}`;

const APP_SHELL = [
  '/', '/index.html', '/styles.css',
  '/app.js', '/install.js', '/tempo.js', '/scheduler.js', '/sound.js',
  '/pendulum.js', '/taptempo.js', '/presets.js', '/theme.js',
  '/privacy/',
  '/manifest.json',
  '/fonts/dm-mono-400.woff2', '/fonts/dm-mono-500.woff2', '/fonts/newsreader-italic.woff2',
  '/icons/icon-192.png', '/icons/icon-512.png',
  '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png', '/icons/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names.filter((n) => n.startsWith('just-the-metronome-') && n !== CACHE_NAME).map((n) => caches.delete(n))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
