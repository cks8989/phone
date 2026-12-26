const SHELL_CACHE_NAME = 'phone-manage-pwa-shell-v1';
const PRECACHE_URLS = [
  './',
  './manifest.webmanifest',
  './favicon.svg',
  './favicon-32x32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .finally(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // 버전 확인 파일은 절대 캐시하지 않음
  if (url.pathname.endsWith('/version.json') || url.pathname === '/version.json') {
    return;
  }

  // HTML 문서 네비게이션은 항상 네트워크 우선(오프라인일 때만 캐시 폴백)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE_NAME).then((cache) => cache.put('./', copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match('./').then((cached) => cached || Response.error()))
    );
    return;
  }

  // Vite 해시 정적 자산(/assets/*)은 캐시 우선
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        });
      })
    );
    return;
  }

  // 아이콘·매니페스트 등은 Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: '회선 매니저', body: event.data.text() } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const badgeCount = Number(data.count || 0);
  const badgePromise =
    badgeCount > 0 && self.navigator && typeof self.navigator.setAppBadge === 'function'
      ? self.navigator.setAppBadge(badgeCount).catch(() => {})
      : Promise.resolve();

  const title = notif.title || data.title || '회선 매니저 · 오늘의 일정 알림';
  const body = notif.body || data.body || '오늘 확인할 회선/페이백 일정이 있습니다.';
  const icon = notif.icon || './icon-192.png';
  const badge = notif.badge || './icon-192.png';
  const tag = notif.tag || (data.date ? `phone-manage-${data.date}` : 'phone-manage-daily');
  const url = (payload.fcmOptions && payload.fcmOptions.link) || data.url || './';

  event.waitUntil(
    Promise.all([
      badgePromise,
      self.registration.showNotification(title, {
        body,
        icon,
        badge,
        tag,
        data: { url },
      }),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data &&
      (event.notification.data.url ||
        (event.notification.data.FCM_MSG &&
          event.notification.data.FCM_MSG.data &&
          event.notification.data.FCM_MSG.data.url))) ||
    './';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
