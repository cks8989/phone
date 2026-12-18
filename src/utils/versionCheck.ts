export const APP_VERSION = __APP_VERSION__;

const APP_VERSION_STORAGE_KEY = 'phone_manage_app_version';
const RELOAD_GUARD_STORAGE_KEY = 'phone_manage_reloaded_for_version';

export interface SyncVersionResult {
  currentVersion: string;
  updatedFrom: string | null;
}

/**
 * 현재 실행 중인 앱 버전을 localStorage에 기록하고 이전 실행 버전과 비교합니다.
 * 캐시 우회용 `_v` 쿼리 파라미터가 주소창에 남아있으면 깔끔하게 정리합니다.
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
    const guardVersion = window.sessionStorage.getItem(RELOAD_GUARD_STORAGE_KEY);
    if (guardVersion === APP_VERSION) {
      window.sessionStorage.removeItem(RELOAD_GUARD_STORAGE_KEY);
    }
  } catch {
    // sessionStorage 비활성 환경에서는 무시
  }

  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_v')) {
      url.searchParams.delete('_v');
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
export async function fetchServerAppVersion(): Promise<string | null> {
  try {
    const response = await fetch(`./version.json?_ts=${Date.now()}`, {
      cache: 'no-store',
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
  }
}

/**
 * 새 버전이 감지되었을 때 쿼리 파라미터를 변경해 브라우저/CDN HTML 캐시를 우회하여 새로고침합니다.
 * 동일 버전에 대한 무한 새로고침 루프를 방지합니다.
 */
export function reloadWithCacheBust(targetVersion: string): boolean {
  try {
    const alreadyReloadedFor = window.sessionStorage.getItem(RELOAD_GUARD_STORAGE_KEY);
    if (alreadyReloadedFor === targetVersion) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_STORAGE_KEY, targetVersion);
  } catch {
    // sessionStorage 접근 실패 시에도 새로고침 시도
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_v', targetVersion);
    window.location.replace(url.toString());
    return true;
  } catch {
    window.location.reload();
    return true;
  }
}
