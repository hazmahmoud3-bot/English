/* Listening Lab — service worker (آفلاین)
   این فایل باید کنار index.html و روی HTTPS (یا localhost) باشد.
   برای انتشار نسخهٔ جدید برنامه لازم نیست چیزی عوض شود (صفحه «اول شبکه» است)،
   فقط اگر خود sw.js را تغییر دادید، شمارهٔ V را بالا ببرید (و LLC را در index.html هماهنگ کنید). */
const V = 'll-v2';
const SHELL = V + '-shell';   // خود برنامه (index.html)
const RT = V + '-rt';         // فونت‌ها و کتابخانه‌های بیرونی

const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Vazirmatn:wght@400;500;700&display=swap';
const LOTTIE = 'https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie.min.js';

/* فقط این میزبان‌ها کش می‌شوند؛ API ها (گروه، ترجمه، هوش مصنوعی) هرگز دست نمی‌خورند */
const RT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'esm.sh'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const base = self.registration.scope;
    const shell = await caches.open(SHELL);
    await Promise.allSettled([
      shell.add(new Request(base, { cache: 'reload' })),
      shell.add(new Request(base + 'index.html', { cache: 'reload' }))
    ]);
    const rt = await caches.open(RT);
    await Promise.allSettled([rt.add(LOTTIE), warmFonts(rt)]);
  })());
});

async function warmFonts(rt) {
  const res = await fetch(FONT_CSS);
  if (!res.ok) return;
  const txt = await res.clone().text();
  await rt.put(FONT_CSS, res);
  const urls = [...txt.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
  await Promise.allSettled(urls.map(u => rt.add(u)));
}

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.startsWith(V + '-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === self.location.origin) {
    e.respondWith(netFirst(r, r.mode === 'navigate'));
  } else if (RT_HOSTS.includes(u.hostname)) {
    e.respondWith(staleWhileRevalidate(e, r));
  }
  /* بقیه (Apps Script، ترجمه، LLM، huggingface) مستقیم به شبکه می‌روند */
});

/* صفحه و فایل‌های هم‌مبدأ: اول شبکه (نسخهٔ جدید)، اگر آفلاین بود یا کند بود کش */
async function netFirst(r, nav) {
  const cache = await caches.open(SHELL);
  const fallback = async () =>
    (await cache.match(r, { ignoreSearch: true })) || (nav ? await anyShell(cache) : undefined);
  const net = fetch(r).then(async res => {
    if (res.ok) { cache.put(r, res.clone()); return res; }
    return (await fallback()) || res;
  });
  const slow = new Promise(res => setTimeout(res, nav ? 4000 : 6000)).then(fallback);
  try {
    return await Promise.race([net, slow.then(m => m || net)]);
  } catch (err) {
    return (await fallback()) || Response.error();
  }
}

async function anyShell(cache) {
  const base = self.registration.scope;
  return (await cache.match(base)) || (await cache.match(base + 'index.html')) ||
    (await (async () => {
      for (const k of await cache.keys()) {
        const p = new URL(k.url);
        if (p.origin === self.location.origin && (/\.html?$/.test(p.pathname) || p.pathname.endsWith('/'))) return cache.match(k);
      }
    })());
}

/* فونت و کتابخانه‌ها: از کش بده، در پس‌زمینه تازه کن */
async function staleWhileRevalidate(e, r) {
  const cache = await caches.open(RT);
  const hit = await cache.match(r);
  const net = fetch(r).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(r, res.clone());
    return res;
  }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || Response.error();
}
