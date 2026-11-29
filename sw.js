const APP_VERSION = '3.1.5';
const CACHE_NAME = 'finmaster-ultra-v40';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/pages.css',
  './js/core/db.js',
  './js/core/sound.js',
  './js/core/image.js',
  './js/core/receipt-ocr.js',
  './js/core/bank-parser.js',
  './js/core/state.js',
  './js/core/backup.js',
  './js/core/router.js',
  './js/components/bottom-sheet.js',
  './js/components/swipe-row.js',
  './js/components/micro.js',
  './js/components/skeleton.js',
  './js/components/updater.js',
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
  './js/pages/installments.js',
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
    ).then(() => self.clients.claim()).then(async () => {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      list.forEach((client) => {
        client.postMessage({ type: 'SW_ACTIVATED', version: APP_VERSION, cacheName: CACHE_NAME });
      });
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event?.data;
  if (!data) return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'GET_VERSION') {
    const payload = { type: 'SW_VERSION', version: APP_VERSION, cacheName: CACHE_NAME };
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(payload);
    } else if (event.source && event.source.postMessage) {
      event.source.postMessage(payload);
    }
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification?.close?.();
  const targetPage = event.notification?.data?.page || 'installments';
  const targetId = event.notification?.data?.installmentId || null;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'OPEN_PAGE', page: targetPage, installmentId: targetId });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(`./index.html?page=${encodeURIComponent(targetPage)}`);
      }
    })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin === location.origin) {
    // Same-origin app shell & styles: Network-first with fast 1.4s cache fallback for instant updates + reliable offline
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const net = fetch(event.request, { cache: 'no-cache' }).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return res;
        });
        if (!cached) return net.catch(() => cached);
        const timerFallback = new Promise((resolve) => setTimeout(() => resolve(cached), 1400));
        return Promise.race([net.catch(() => cached), timerFallback]);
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
