/* Listening Lab — service worker (آفلاین). نام کش با index.html هماهنگ است. */
const C = 'll-v2-shell';
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => c.add('./')).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => /^ll-/.test(k) && k !== C).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  if (new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(r);
      if (res && res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); }
      return res;
    } catch (err) {
      return (await caches.match(r, { ignoreSearch: true })) ||
             (await caches.match('./')) ||
             (await caches.match('index.html')) ||
             Response.error();
    }
  })());
});
