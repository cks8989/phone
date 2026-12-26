import { getMessaging, getToken, deleteToken, isSupported, onMessage } from 'firebase/messaging';
import { getFirebaseApp } from './firebase';

const PUSH_ENABLED_PREFIX = 'phone_manage_push_enabled_v1_';
const PUSH_TOKEN_PREFIX = 'phone_manage_push_token_v1_';

export function getPushVapidKey(): string | null {
  const key = import.meta.env.VITE_FIREBASE_VAPID_KEY?.trim();
  return key || null;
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
  let reg = await navigator.serviceWorker.getRegistration('./');
  if (!reg) {
    reg = await withTimeout(
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }),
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

async function requestNotificationPermissionSafely(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;

  const permPromise = new Promise<NotificationPermission>((resolve, reject) => {
    try {
      const maybePromise = Notification.requestPermission((cbResult) => {
        resolve(cbResult);
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });

  return withTimeout(
    permPromise,
    25000,
    '알림 권한 요청 응답이 지연되었습니다. 브라우저 설정에서 알림 권한을 확인해 주세요.'
  );
}

export async function registerDeviceFcmToken(
  options?: { requestPermission?: boolean }
): Promise<RegisterPushTokenResult> {
  if (isIosDevice() && !isStandalonePwa()) {
    return {
      status: 'ios_pwa_required',
      message:
        "iPhone에서는 Safari 공유 메뉴의 '홈 화면에 추가'로 앱을 설치한 뒤 푸시 알림을 켤 수 있습니다.",
    };
  }

  const supported = await isWebPushSupported();
  if (!supported) {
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

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default' && options?.requestPermission !== false) {
    try {
      permission = await requestNotificationPermissionSafely();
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
          ? '브라우저 알림 권한이 차단되어 있습니다. 기기/브라우저 설정에서 알림을 허용해 주세요.'
          : '알림 권한 승인이 필요합니다.',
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

export async function subscribeForegroundFcmMessages(
  onPayload: (payload: { title?: string; body?: string }) => void
): Promise<() => void> {
  try {
    const supported = await isWebPushSupported();
    if (!supported) return () => {};
    const app = getFirebaseApp();
    if (!app) return () => {};
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      onPayload({
        title: payload.notification?.title,
        body: payload.notification?.body,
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
