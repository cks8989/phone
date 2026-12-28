export const APP_VERSION = __APP_VERSION__;

const APP_VERSION_STORAGE_KEY = 'phone_manage_app_version';
const RELOAD_GUARD_STORAGE_KEY = 'phone_manage_reloaded_for_version';
const RELOAD_LOOP_WINDOW_MS = 25_000;
const MAX_RAPID_RELOAD_ATTEMPTS = 2;

interface ReloadGuardRecord {
  version: string;
  attempts: number;
  lastAttemptAt: number;
}

export interface SyncVersionResult {
  currentVersion: string;
  updatedFrom: string | null;
}

/**
 * 현재 실행 중인 앱 버전을 localStorage에 기록하고 이전 실행 버전과 비교합니다.
 * 캐시 우회용 `_v`, `_t` 쿼리 파라미터가 주소창에 남아있으면 깔끔하게 정리합니다.
 */
export function syncRecordedAppVersion(): SyncVersionResult {
  let updatedFrom: string | null = null;

  try {
    const prev = window.localStorage.getItem(APP_VERSION_STORAGE_KEY);
    if (prev && prev !== APP_VERSION) {
      updatedFrom = prev;
    }
    window.localStorage.setItem(APP_VERSION_STORAGE_KEY, APP_VERSION);
  } catch {
    // localStorage 비활성 환경에서는 무시
  }

  try {
    const rawGuard = window.sessionStorage.getItem(RELOAD_GUARD_STORAGE_KEY);
    if (rawGuard) {
      const parsed = JSON.parse(rawGuard) as Partial<ReloadGuardRecord>;
      if (parsed?.version === APP_VERSION) {
        window.sessionStorage.removeItem(RELOAD_GUARD_STORAGE_KEY);
      }
    }
  } catch {
    // 이전 문자열 포맷 또는 sessionStorage 오류 시 정리
    try {
      window.sessionStorage.removeItem(RELOAD_GUARD_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  try {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('_v')) {
      url.searchParams.delete('_v');
      changed = true;
    }
    if (url.searchParams.has('_t')) {
      url.searchParams.delete('_t');
      changed = true;
    }
    if (changed) {
      window.history.replaceState(window.history.state, '', url.toString());
    }
  } catch {
    // ignore history errors
  }

  return { currentVersion: APP_VERSION, updatedFrom };
}

/**
 * 서버에 배포된 최신 version.json을 캐시 없이 조회합니다.
 */
export async function fetchServerAppVersion(timeoutMs = 5000): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}version.json?_ts=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { version?: unknown };
    return typeof data?.version === 'string' && data.version.trim()
      ? data.version.trim()
      : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 서비스 워커 캐시/버전을 최신화하고 index.html HTTP 캐시를 네트워크 최신본으로 갱신합니다.
 */
async function warmFreshHtmlCache(targetVersion: string, timeoutMs = 2500): Promise<void> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const ts = Date.now();
  try {
    if ('caches' in window) {
      await caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('phone-manage-pwa-shell'))
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => {});
    }

    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
      if (reg) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }

    await fetch(`${import.meta.env.BASE_URL}index.html?_v=${encodeURIComponent(targetVersion)}&_ts=${ts}`, {
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    }).catch(() => {});
  } catch {
    // 네트워크 지연/오프라인 시에도 페이지 이동 진행
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 새 버전이 감지되었을 때 브라우저/CDN HTML 캐시를 우회하여 새로고침합니다.
 * 짧은 시간 내 무한 새로고침 루프를 방지하되, 일정 시간 이후 포그라운드 복귀 시 재시도를 허용합니다.
 */
export async function reloadWithCacheBust(
  targetVersion: string,
  options?: { bypassGuard?: boolean }
): Promise<boolean> {
  const now = Date.now();

  if (!options?.bypassGuard) {
    try {
      const raw = window.sessionStorage.getItem(RELOAD_GUARD_STORAGE_KEY);
      let nextAttempts = 1;
      if (raw) {
        try {
          const prev = JSON.parse(raw) as Partial<ReloadGuardRecord>;
          if (
            prev?.version === targetVersion &&
            typeof prev.lastAttemptAt === 'number' &&
            now - prev.lastAttemptAt < RELOAD_LOOP_WINDOW_MS
          ) {
            const prevAttempts = typeof prev.attempts === 'number' ? prev.attempts : 1;
            if (prevAttempts >= MAX_RAPID_RELOAD_ATTEMPTS) {
              return false;
            }
            nextAttempts = prevAttempts + 1;
          }
        } catch {
          // 이전 문자열 포맷 무시
        }
      }
      const nextRecord: ReloadGuardRecord = {
        version: targetVersion,
        attempts: nextAttempts,
        lastAttemptAt: now,
      };
      window.sessionStorage.setItem(RELOAD_GUARD_STORAGE_KEY, JSON.stringify(nextRecord));
    } catch {
      // sessionStorage 접근 실패 시에도 새로고침 시도
    }
  }

  await warmFreshHtmlCache(targetVersion);

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_v', targetVersion);
    url.searchParams.set('_t', String(Date.now()));
    window.location.replace(url.toString());
    return true;
  } catch {
    window.location.reload();
    return true;
  }
}
