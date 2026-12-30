import { isAndroidDevice, isIosDevice } from '../services/push';

export type MobileFontSizePreset = 'small' | 'normal' | 'large' | 'xlarge';

export interface MobileDisplaySettings {
  fontSize: MobileFontSizePreset;
  allowRotation: boolean;
  allowZoom: boolean;
}

export const MOBILE_DISPLAY_STORAGE_KEY = 'phone_manage_mobile_display_v1';

export const MOBILE_FONT_SIZE_OPTIONS: {
  value: MobileFontSizePreset;
  label: string;
  rootPx: string;
}[] = [
  { value: 'small', label: '작게', rootPx: '14px' },
  { value: 'normal', label: '보통', rootPx: '' },
  { value: 'large', label: '크게', rootPx: '17.5px' },
  { value: 'xlarge', label: '아주 크게', rootPx: '19px' },
];

export const DEFAULT_MOBILE_DISPLAY_SETTINGS: MobileDisplaySettings = {
  fontSize: 'normal',
  allowRotation: true,
  allowZoom: false,
};

export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (isIosDevice() || isAndroidDevice()) return true;
  const coarsePointer =
    window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches === true;
  if (!coarsePointer) return false;
  const shortestScreenEdge = Math.min(
    window.screen?.width || window.innerWidth,
    window.screen?.height || window.innerHeight
  );
  return shortestScreenEdge <= 1024;
}

export function loadMobileDisplaySettings(): MobileDisplaySettings {
  if (typeof window === 'undefined') return DEFAULT_MOBILE_DISPLAY_SETTINGS;
  try {
    const raw = window.localStorage.getItem(MOBILE_DISPLAY_STORAGE_KEY);
    if (!raw) return DEFAULT_MOBILE_DISPLAY_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<MobileDisplaySettings>;
    const validFont = MOBILE_FONT_SIZE_OPTIONS.some((o) => o.value === parsed.fontSize)
      ? (parsed.fontSize as MobileFontSizePreset)
      : 'normal';
    return {
      fontSize: validFont,
      allowRotation:
        typeof parsed.allowRotation === 'boolean' ? parsed.allowRotation : true,
      allowZoom: typeof parsed.allowZoom === 'boolean' ? parsed.allowZoom : false,
    };
  } catch {
    return DEFAULT_MOBILE_DISPLAY_SETTINGS;
  }
}

export function saveMobileDisplaySettings(settings: MobileDisplaySettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MOBILE_DISPLAY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function applyMobileFontSize(preset: MobileFontSizePreset): void {
  if (typeof document === 'undefined') return;
  if (!isMobileTouchDevice()) {
    document.documentElement.style.fontSize = '';
    return;
  }
  const match = MOBILE_FONT_SIZE_OPTIONS.find((opt) => opt.value === preset);
  document.documentElement.style.fontSize = match?.rootPx || '';
}

export function applyMobileZoomSetting(allowZoom: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const viewportMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!isMobileTouchDevice()) {
    root.classList.remove('allow-pinch-zoom');
    return;
  }
  if (allowZoom) {
    root.classList.add('allow-pinch-zoom');
    if (viewportMeta) {
      viewportMeta.content =
        'width=device-width, initial-scale=1.0, maximum-scale=5.0, minimum-scale=1.0, user-scalable=yes, viewport-fit=cover';
    }
  } else {
    root.classList.remove('allow-pinch-zoom');
    if (viewportMeta) {
      viewportMeta.content =
        'width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover';
    }
  }
}

export async function applyMobileRotationSetting(
  allowRotation: boolean
): Promise<{ supported: boolean; message?: string }> {
  if (!isMobileTouchDevice() || typeof screen === 'undefined') {
    return { supported: true };
  }

  const orientation = screen.orientation as
    | (ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
        unlock?: () => void;
      })
    | undefined;

  if (!orientation) {
    return allowRotation
      ? { supported: true }
      : {
          supported: false,
          message:
            '현재 브라우저에서는 앱 내 회전 고정을 지원하지 않습니다. 기기 제어센터의 회전 잠금을 이용해 주세요.',
        };
  }

  if (allowRotation) {
    try {
      orientation.unlock?.();
    } catch {
      // ignore unlock errors on unsupported browsers
    }
    return { supported: true };
  }

  if (typeof orientation.lock !== 'function') {
    return {
      supported: false,
      message:
        '현재 환경(iOS / 일반 브라우저)에서는 보안 정책상 앱 내 회전 고정이 제한되어 기기 제어센터의 세로 방향 고정을 함께 이용해 주세요.',
    };
  }

  try {
    await orientation.lock('portrait-primary');
    return { supported: true };
  } catch {
    try {
      await orientation.lock('portrait');
      return { supported: true };
    } catch {
      return {
        supported: false,
        message:
          '현재 화면(일반 브라우저 탭 또는 iOS)에서는 앱 내 세로 고정이 제한되어 있습니다. 홈 화면에 설치한 Android 앱에서는 자동 적용되며, iOS는 제어센터의 세로 화면 고정을 이용해 주세요.',
      };
    }
  }
}
