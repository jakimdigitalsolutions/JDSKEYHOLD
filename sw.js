/* JDS Keyhold PWA service worker.
   Cache only the static app shell. Never cache Supabase/API requests or authenticated HTML pages. */
const CACHE_NAME = 'jds-keyhold-static-v1-chat1';
const STATIC_ASSETS = [
  '/offline.html',
  '/styles.css',
  '/assets/keyhold-icon.png',
  '/assets/keyhold-icon-192.png',
  '/assets/keyhold-icon-512.png',
  '/assets/jds-logo.png'
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('jds-keyhold-static-') && key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/v1/') || url.pathname.includes('/functions/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
    return;
  }
  if (/\.(?:css|js|png|jpg|jpeg|svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(fetch(request).then((response) => {
      if (response && response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request)));
  }
});
