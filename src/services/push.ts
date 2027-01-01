import { getMessaging, getToken, deleteToken, isSupported, onMessage } from 'firebase/messaging';
import { getFirebaseApp } from './firebase';

const PUSH_ENABLED_PREFIX = 'phone_manage_push_enabled_v1_';
const PUSH_TOKEN_PREFIX = 'phone_manage_push_token_v1_';
const PUSH_RESET_NOTICE_PREFIX = 'phone_manage_push_reset_notice_v1_';

export interface PushResetNotice {
  reason: string;
  detectedAt: string;
}

export function getPushVapidKey(): string | null {
  const key = import.meta.env.VITE_FIREBASE_VAPID_KEY?.trim();
  return key || null;
}

export function getGasPushWebhookUrl(): string | null {
  const url = import.meta.env.VITE_GAS_PUSH_WEBHOOK_URL?.trim();
  return url || null;
}

/**
 * Google Apps Script 웹훅을 호출해 Firestore pushOutbox 이벤트를 즉시 FCM 발송합니다.
 * 웹훅 URL 미설정 또는 일시 오류 시 false를 반환하며, GitHub Actions 대기열이 안전하게 폴백합니다.
 */
export async function triggerGasPushWebhook(eventId: string): Promise<boolean> {
  const webhookUrl = getGasPushWebhookUrl();
  if (!webhookUrl || !eventId) return false;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ eventId }),
    });
    return true;
  } catch {
    return false;
  }
}

export function getLocalPushEnabled(uid?: string | null): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(`${PUSH_ENABLED_PREFIX}${uid}`) === 'true';
  } catch {
    return false;
  }
}

export function setLocalPushEnabled(uid: string | null | undefined, enabled: boolean): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${PUSH_ENABLED_PREFIX}${uid}`, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function getStoredPushToken(uid?: string | null): string | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    return window.localStorage.getItem(`${PUSH_TOKEN_PREFIX}${uid}`) || null;
  } catch {
    return null;
  }
}

export function setStoredPushToken(
  uid: string | null | undefined,
  token: string | null
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    if (token) {
      window.localStorage.setItem(`${PUSH_TOKEN_PREFIX}${uid}`, token);
    } else {
      window.localStorage.removeItem(`${PUSH_TOKEN_PREFIX}${uid}`);
    }
  } catch {
    // ignore
  }
}

export async function isWebPushSupported(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return false;
  }
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

export function getAndroidBrowserName(): string {
  if (typeof navigator === 'undefined') return '브라우저';
  const ua = navigator.userAgent;
  if (/KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua)) return '인앱 브라우저';
  if (/SamsungBrowser/i.test(ua)) return '삼성 인터넷';
  if (/EdgA|Edg/i.test(ua)) return 'Edge';
  if (/Firefox|FxiOS/i.test(ua)) return 'Firefox';
  if (/Chrome|CriOS/i.test(ua)) return 'Chrome';
  return '브라우저';
}

export function isInAppBrowser(): boolean {
  return getAndroidBrowserName() === '인앱 브라우저';
}

export function getPushDiagnosticSummary(): string {
  const browser = isIosDevice() ? 'Safari' : getAndroidBrowserName();
  const mode = isStandalonePwa() ? '홈 화면 앱' : '웹 브라우저';
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  return `${browser} · ${mode} · 권한 ${perm}`;
}

export interface PushDeviceInfo {
  deviceLabel: string;
  platform: 'iOS' | 'Android' | 'PC';
  browser: string;
  standalone: boolean;
}

export function getCurrentPushDeviceInfo(): PushDeviceInfo {
  const standalone = isStandalonePwa();
  if (isIosDevice()) {
    const isIpad = typeof navigator !== 'undefined' && /ipad/i.test(navigator.userAgent);
    const device = isIpad ? 'iPad' : 'iPhone';
    const browser = 'Safari';
    return {
      deviceLabel: standalone ? `${device} · 홈 화면 앱` : `${device} · ${browser}`,
      platform: 'iOS',
      browser,
      standalone,
    };
  }
  if (isAndroidDevice()) {
    const browser = getAndroidBrowserName();
    return {
      deviceLabel: standalone ? `Android · ${browser} 앱` : `Android · ${browser}`,
      platform: 'Android',
      browser,
      standalone,
    };
  }
  const browser = getAndroidBrowserName();
  return {
    deviceLabel: standalone ? `PC · ${browser} 앱` : `PC · ${browser}`,
    platform: 'PC',
    browser,
    standalone,
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function getAppServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  let reg =
    (await navigator.serviceWorker.getRegistration(baseUrl)) ||
    (await navigator.serviceWorker.getRegistration());
  if (!reg) {
    reg = await withTimeout(
      navigator.serviceWorker.register(`${baseUrl}sw.js`, { updateViaCache: 'none' }),
      8000,
      '서비스 워커 등록 시간이 초과되었습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.'
    );
  }

  if (reg.active) {
    return reg;
  }

  if (reg.waiting) {
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  }

  const readyReg = await withTimeout(
    navigator.serviceWorker.ready,
    8000,
    '서비스 워커 활성화 대기 시간이 초과되었습니다. 앱을 새로고침한 뒤 다시 시도해 주세요.'
  );
  return readyReg;
}

export type RegisterPushTokenResult =
  | { status: 'success'; token: string }
  | {
      status: 'unsupported' | 'ios_pwa_required' | 'missing_vapid' | 'denied' | 'error';
      message: string;
    };

async function requestNotificationPermissionSafely(
  timeoutMs = 10000
): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;

  const permPromise = new Promise<NotificationPermission>((resolve, reject) => {
    let settled = false;
    const finish = (perm: NotificationPermission) => {
      if (!settled) {
        settled = true;
        resolve(perm);
      }
    };

    try {
      const maybePromise = Notification.requestPermission();
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(finish, reject);
      } else {
        Notification.requestPermission(finish);
      }
    } catch {
      try {
        Notification.requestPermission(finish);
      } catch (err) {
        reject(err);
      }
    }
  });

  try {
    return await withTimeout(
      permPromise,
      timeoutMs,
      `알림 권한 팝업이 표시되지 않았습니다 (${getPushDiagnosticSummary()}). 브라우저(Chrome)로 https://phone.ckeis.com 을 열어 알림을 허용한 뒤 다시 켜 주세요.`
    );
  } catch (err) {
    const latestPermission =
      typeof Notification !== 'undefined'
        ? (Notification.permission as NotificationPermission)
        : 'denied';
    if (latestPermission === 'granted') {
      return 'granted';
    }
    if (latestPermission === 'denied') {
      return 'denied';
    }
    if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
      try {
        const permStatus = await navigator.permissions.query({
          name: 'notifications' as PermissionName,
        });
        if (permStatus.state === 'granted') return 'granted';
        if (permStatus.state === 'denied') return 'denied';
      } catch {
        // ignore permissions query error
      }
    }
    throw err;
  }
}

export async function registerDeviceFcmToken(
  options?: { requestPermission?: boolean; permissionTimeoutMs?: number }
): Promise<RegisterPushTokenResult> {
  if (isIosDevice() && !isStandalonePwa()) {
    return {
      status: 'ios_pwa_required',
      message:
        "iPhone에서는 Safari 공유 메뉴의 '홈 화면에 추가'로 앱을 설치한 뒤 푸시 알림을 켤 수 있습니다.",
    };
  }

  if (isInAppBrowser()) {
    return {
      status: 'unsupported',
      message:
        '카카오톡/네이버 등 인앱 브라우저에서는 푸시 알림이 지원되지 않습니다. Chrome 브라우저에서 https://phone.ckeis.com 을 열어 켜 주세요.',
    };
  }

  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return {
      status: 'unsupported',
      message: '이 브라우저 또는 기기에서는 웹 푸시 알림을 지원하지 않습니다.',
    };
  }

  const vapidKey = getPushVapidKey();
  if (!vapidKey) {
    return {
      status: 'missing_vapid',
      message: 'Firebase 웹 푸시 VAPID 키가 아직 설정되지 않았습니다.',
    };
  }

  const app = getFirebaseApp();
  if (!app) {
    return {
      status: 'error',
      message: 'Firebase가 초기화되지 않았습니다.',
    };
  }

  // Android Chrome / WebAPK / Samsung Internet에서는 click 직후 비동기 await 전에 호출해야 권한 팝업이 차단되지 않습니다.
  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default' && options?.requestPermission !== false) {
    try {
      permission = await requestNotificationPermissionSafely(options?.permissionTimeoutMs);
    } catch (err) {
      return {
        status: 'error',
        message:
          err instanceof Error
            ? err.message
            : '알림 권한 요청 중 오류가 발생했습니다.',
      };
    }
  }

  if (permission !== 'granted') {
    return {
      status: 'denied',
      message:
        permission === 'denied'
          ? '브라우저 사이트 알림 권한이 차단되어 있습니다. Chrome 주소창 설정(사이트 설정 → 알림)에서 허용해 주세요.'
          : '알림 권한 승인이 필요합니다.',
    };
  }

  const supported = await isWebPushSupported();
  if (!supported) {
    return {
      status: 'unsupported',
      message: '이 브라우저 또는 기기에서는 웹 푸시 알림을 지원하지 않습니다.',
    };
  }

  try {
    const registration = await getAppServiceWorkerRegistration();
    const messaging = getMessaging(app);
    const token = await withTimeout(
      getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      }),
      12000,
      '푸시 토큰 발급 응답이 지연되고 있습니다. 네트워크 상태를 확인하거나 Chrome 브라우저에서 다시 시도해 주세요.'
    );
    if (!token) {
      return {
        status: 'error',
        message: '푸시 알림 토큰을 발급받지 못했습니다. 잠시 후 다시 시도해 주세요.',
      };
    }
    return { status: 'success', token };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (
      rawMsg.toLowerCase().includes('ssl') ||
      rawMsg.toLowerCase().includes('certificate') ||
      (err instanceof DOMException && err.name === 'SecurityError')
    ) {
      return {
        status: 'error',
        message:
          '로컬 개발 SSL 인증서 환경에서는 Android 브라우저가 서비스 워커/푸시를 차단합니다. 원격 주소(https://phone.ckeis.com)에서 다시 시도해 주세요.',
      };
    }
    if (
      code === 'messaging/permission-blocked' ||
      rawMsg.toLowerCase().includes('permission')
    ) {
      return {
        status: 'denied',
        message:
          '브라우저 알림 권한이 차단되어 있습니다. 주소창 설정에서 알림을 허용한 뒤 다시 시도해 주세요.',
      };
    }
    if (rawMsg.toLowerCase().includes('push service error')) {
      return {
        status: 'error',
        message:
          '기기 푸시 서비스 연결에 실패했습니다. Chrome/삼성 인터넷 알림 설정 및 Google Play 서비스 상태를 확인해 주세요.',
      };
    }
    return {
      status: 'error',
      message: rawMsg
        ? `푸시 알림 등록 실패: ${rawMsg}`
        : '푸시 알림 등록 중 오류가 발생했습니다.',
    };
  }
}

export async function unregisterDeviceFcmToken(): Promise<void> {
  try {
    const supported = await isWebPushSupported();
    if (!supported) return;
    const app = getFirebaseApp();
    if (!app) return;
    const messaging = getMessaging(app);
    await deleteToken(messaging);
  } catch {
    // ignore cleanup errors
  }
}

export interface PushInboxRecord {
  id: string;
  title: string;
  body: string;
  date?: string;
  count?: number;
  isTest?: boolean;
  timestamp: string;
}

const PUSH_INBOX_STORAGE_PREFIX = 'phone_manage_push_inbox_v1_';
const PUSH_INBOX_CACHE_NAME = 'phone-manage-push-inbox-v1';
const PUSH_INBOX_CACHE_KEY = `${import.meta.env.BASE_URL || '/'}__push_inbox.json`;
const TEST_PUSH_CUTOFF_ISO = '2026-12-26T09:42:00.000Z';

function isPurgedTestPushRecord(item: PushInboxRecord): boolean {
  return Boolean(item?.isTest && (item.timestamp || '') < TEST_PUSH_CUTOFF_ISO);
}

export function loadLocalPushInbox(uid?: string | null): PushInboxRecord[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const key = `${PUSH_INBOX_STORAGE_PREFIX}${uid}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const filtered = parsed.filter((item) => item && !isPurgedTestPushRecord(item));
    if (filtered.length !== parsed.length) {
      window.localStorage.setItem(key, JSON.stringify(filtered.slice(0, 20)));
    }
    return filtered;
  } catch {
    return [];
  }
}

export function saveLocalPushInbox(
  uid: string | null | undefined,
  items: PushInboxRecord[]
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const filtered = items.filter((item) => item && !isPurgedTestPushRecord(item));
    window.localStorage.setItem(
      `${PUSH_INBOX_STORAGE_PREFIX}${uid}`,
      JSON.stringify(filtered.slice(0, 20))
    );
  } catch {
    // ignore
  }
}

export function mergePushInboxRecords(
  existing: PushInboxRecord[],
  incoming: PushInboxRecord[]
): PushInboxRecord[] {
  const map = new Map<string, PushInboxRecord>();
  for (const item of [...incoming, ...existing]) {
    if (!item || !item.id || isPurgedTestPushRecord(item)) continue;
    const prev = map.get(item.id);
    if (!prev || (item.timestamp || '') > (prev.timestamp || '')) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .slice(0, 20);
}

export async function consumeSwPushInbox(): Promise<PushInboxRecord[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];
  try {
    const cache = await window.caches.open(PUSH_INBOX_CACHE_NAME);
    const res = await cache.match(PUSH_INBOX_CACHE_KEY);
    if (!res) return [];
    const parsed = await res.json();
    await cache.delete(PUSH_INBOX_CACHE_KEY);
    return Array.isArray(parsed)
      ? (parsed as PushInboxRecord[]).filter((item) => item && !isPurgedTestPushRecord(item))
      : [];
  } catch {
    return [];
  }
}

export async function subscribeForegroundFcmMessages(
  onPayload: (payload: {
    title?: string;
    body?: string;
    data?: Record<string, string>;
  }) => void
): Promise<() => void> {
  try {
    const supported = await isWebPushSupported();
    if (!supported) return () => {};
    const app = getFirebaseApp();
    if (!app) return () => {};
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      onPayload({
        title: payload.notification?.title || payload.data?.title,
        body: payload.notification?.body || payload.data?.body,
        data: payload.data,
      });
    });
  } catch {
    return () => {};
  }
}

export async function hashPushToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getStoredPushResetNotice(uid?: string | null): PushResetNotice | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${PUSH_RESET_NOTICE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PushResetNotice>;
    if (!parsed || typeof parsed.reason !== 'string' || !parsed.reason.trim()) {
      return null;
    }
    return {
      reason: parsed.reason.trim(),
      detectedAt:
        typeof parsed.detectedAt === 'string' && parsed.detectedAt
          ? parsed.detectedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function setStoredPushResetNotice(
  uid: string | null | undefined,
  notice: PushResetNotice | null
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    if (notice && notice.reason.trim()) {
      window.localStorage.setItem(
        `${PUSH_RESET_NOTICE_PREFIX}${uid}`,
        JSON.stringify(notice)
      );
    } else {
      window.localStorage.removeItem(`${PUSH_RESET_NOTICE_PREFIX}${uid}`);
    }
  } catch {
    // ignore
  }
}
