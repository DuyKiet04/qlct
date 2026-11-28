const CACHE_NAME = 'finmaster-ultra-v26';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/pages.css',
  './js/core/db.js',
  './js/core/sound.js',
  './js/core/image.js',
  './js/core/receipt-ocr.js',
  './js/core/state.js',
  './js/core/backup.js',
  './js/core/router.js',
  './js/components/bottom-sheet.js',
  './js/components/swipe-row.js',
  './js/components/micro.js',
  './js/components/skeleton.js',
  './js/components/charts.js',
  './js/components/lockscreen.js',
  './js/components/header-nav.js',
  './js/pages/dashboard.js',
  './js/pages/transactions.js',
  './js/pages/add-transaction.js',
  './js/pages/calendar.js',
  './js/pages/stats.js',
  './js/pages/budget.js',
  './js/pages/wallets.js',
  './js/pages/savings.js',
  './js/pages/debts.js',
  './js/pages/map.js',
  './js/pages/journal.js',
  './js/pages/settings.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const net = fetch(event.request).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    );
  } else {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        return cached || fetch(event.request).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return res;
        }).catch(() => cached);
      })
    );
  }
});
