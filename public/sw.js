const SHELL_CACHE_NAME = 'phone-manage-pwa-shell-v1';
const PUSH_INBOX_CACHE = 'phone-manage-push-inbox-v1';
const PUSH_INBOX_URL = './__push_inbox.json';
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
            .filter((key) => key !== SHELL_CACHE_NAME && key !== PUSH_INBOX_CACHE)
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

  // 버전 확인 파일 및 내부 푸시 인박스는 절대 캐시하지 않음
  if (
    url.pathname.endsWith('/version.json') ||
    url.pathname === '/version.json' ||
    url.pathname.endsWith('/__push_inbox.json')
  ) {
    return;
  }

  // HTML 문서 네비게이션은 항상 네트워크 직접 요청(no-store, 오프라인일 때만 캐시 폴백)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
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

async function appendPushInboxRecord(record) {
  try {
    const cache = await caches.open(PUSH_INBOX_CACHE);
    const existingRes = await cache.match(PUSH_INBOX_URL);
    let existing = [];
    if (existingRes) {
      const parsed = await existingRes.json();
      if (Array.isArray(parsed)) existing = parsed;
    }
    const next = [record, ...existing.filter((item) => item && item.id !== record.id)].slice(0, 15);
    await cache.put(
      PUSH_INBOX_URL,
      new Response(JSON.stringify(next), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
    return next.length;
  } catch {
    return 1;
  }
}

async function broadcastClientMessage(message) {
  try {
    const clientList = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    for (const client of clientList) {
      if (client.url.startsWith(self.location.origin)) {
        client.postMessage(message);
      }
    }
  } catch {
    // ignore
  }
}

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
  const explicitCount = Number(data.count || 0);

  const title = notif.title || data.title || '회선 매니저 · 오늘의 일정 알림';
  const body = notif.body || data.body || '오늘 확인할 회선/페이백 일정이 있습니다.';
  const icon = notif.icon || './icon-192.png';
  const badge = notif.badge || './icon-192.png';
  const isTest = data.test === 'true' || data.test === true;
  const tag =
    notif.tag ||
    data.tag ||
    (isTest
      ? `phone-manage-test-${Date.now()}`
      : data.date
        ? `phone-manage-${data.date}`
        : 'phone-manage-daily');
  const url = (payload.fcmOptions && payload.fcmOptions.link) || data.url || './';
  const timestamp = new Date().toISOString();

  const record = {
    id: tag,
    title,
    body,
    date: data.date || '',
    count: explicitCount > 0 ? explicitCount : 1,
    isTest,
    timestamp,
  };

  const inboxAndBadgePromise = appendPushInboxRecord(record).then((inboxCount) => {
    const badgeCount = explicitCount > 0 ? explicitCount : Math.max(1, inboxCount);
    if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
      return self.navigator.setAppBadge(badgeCount).catch(() => {});
    }
    return undefined;
  });

  event.waitUntil(
    Promise.all([
      inboxAndBadgePromise,
      broadcastClientMessage({ type: 'PUSH_RECEIVED', payload: record }),
      self.registration.showNotification(title, {
        body,
        icon,
        badge,
        tag,
        data: { url, ...record },
      }),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const fcmData = notifData.FCM_MSG && notifData.FCM_MSG.data ? notifData.FCM_MSG.data : {};
  const rawUrl = notifData.url || fcmData.url || './';
  const record = {
    id: notifData.id || event.notification.tag || fcmData.tag || `push_${Date.now()}`,
    title: notifData.title || event.notification.title || '회선 매니저 · 알림',
    body: notifData.body || event.notification.body || '',
    date: notifData.date || fcmData.date || '',
    count: Number(notifData.count || fcmData.count || 0),
    isTest: Boolean(notifData.isTest || fcmData.test === 'true'),
    timestamp: notifData.timestamp || new Date().toISOString(),
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          client.postMessage({ type: 'OPEN_PUSH_NOTIFICATION', payload: record });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        const openUrl = new URL(rawUrl, self.registration.scope);
        openUrl.searchParams.set('open_push', '1');
        if (record.id) openUrl.searchParams.set('push_id', String(record.id));
        if (record.title) openUrl.searchParams.set('push_title', String(record.title));
        if (record.body) openUrl.searchParams.set('push_body', String(record.body));
        if (record.date) openUrl.searchParams.set('push_date', String(record.date));
        if (record.isTest) openUrl.searchParams.set('push_test', '1');
        if (record.timestamp) openUrl.searchParams.set('push_ts', String(record.timestamp));
        return self.clients.openWindow(openUrl.toString());
      }
      return undefined;
    })
  );
});
