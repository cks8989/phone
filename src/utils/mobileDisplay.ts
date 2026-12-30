import { isAndroidDevice, isIosDevice } from '../services/push';

export type MobileFontSizePreset = 'small' | 'normal' | 'large' | 'xlarge';

export interface MobileDisplaySettings {
  fontSize: MobileFontSizePreset;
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

const UNLOCKED_VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, maximum-scale=5.0, minimum-scale=1.0, user-scalable=yes, viewport-fit=cover';
const RESET_ZOOM_VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover';

let zoomResetTimerId: number | null = null;

function clearPendingZoomReset() {
  if (zoomResetTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(zoomResetTimerId);
    zoomResetTimerId = null;
  }
}

export function applyMobileZoomSetting(
  allowZoom: boolean,
  options?: { resetScale?: boolean }
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const viewportMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');

  if (!isMobileTouchDevice()) {
    clearPendingZoomReset();
    root.classList.remove('allow-pinch-zoom');
    if (viewportMeta) {
      viewportMeta.content = UNLOCKED_VIEWPORT_CONTENT;
    }
    return;
  }

  if (allowZoom) {
    clearPendingZoomReset();
    root.classList.add('allow-pinch-zoom');
    if (viewportMeta) {
      viewportMeta.content = UNLOCKED_VIEWPORT_CONTENT;
    }
    return;
  }

  root.classList.remove('allow-pinch-zoom');
  const isCurrentlyZoomed =
    typeof window !== 'undefined' && (window.visualViewport?.scale ?? 1) > 1.01;
  const shouldResetZoom = Boolean(options?.resetScale) || isCurrentlyZoomed;

  if (!viewportMeta) return;

  if (shouldResetZoom) {
    clearPendingZoomReset();
    viewportMeta.content = RESET_ZOOM_VIEWPORT_CONTENT;
    if (typeof window !== 'undefined') {
      zoomResetTimerId = window.setTimeout(() => {
        zoomResetTimerId = null;
        if (!document.documentElement.classList.contains('allow-pinch-zoom')) {
          if (window.scrollX !== 0) {
            window.scrollTo(0, window.scrollY);
          }
          const latestMeta =
            document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
          if (latestMeta) {
            latestMeta.content = UNLOCKED_VIEWPORT_CONTENT;
          }
        }
      }, 350);
    }
  } else if (zoomResetTimerId === null) {
    viewportMeta.content = UNLOCKED_VIEWPORT_CONTENT;
  }
}
