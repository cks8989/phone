import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  BookOpen,
  CalendarClock,
  Cloud,
  Coins,
  Fingerprint,
  Info,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  Phone,
  RefreshCw,
  RotateCcw,
  Share,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  BackupPayload,
  CarrierLine,
  FeedbackReport,
  MemberProfile,
  MvnoLine,
} from './types/line';
import { useAuth } from './contexts/AuthContext';
import {
  FirestoreStorageService,
  PRIMARY_ACCOUNT_EMAIL,
  PinSessionStaleError,
  PushDeviceEntry,
  createStorageService,
  isAdminUser,
  subscribeInfoContents,
} from './services/storage';
import {
  InfoContentDraft,
  InfoContentItem,
  InfoContentType,
} from './types/infoContent';
import {
  EncryptedBackupPayload,
  PIN_IDLE_TIMEOUT_MS,
  clearSessionCryptoKey,
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackupPayload,
  isSessionActivityExpired,
  isValidSixDigitPin,
  loadLocalAutoPinLockEnabled,
  saveLocalAutoPinLockEnabled,
  touchSessionActivity,
} from './utils/crypto';
import {
  clearBiometricCredential,
  getStoredBiometricPinVersion,
  hasBiometricCredential,
  hasPendingBiometricReregister,
  isBiometricPinVersionMismatch,
  isBiometricSupported,
  registerBiometric,
  saveBiometricPinVersion,
  setPendingBiometricReregister,
  verifyBiometric,
} from './utils/biometric';
import {
  getEffectivePaybacks,
  getPaybackMonths,
  summarizeMvnoPaybacks,
} from './utils/calculations';
import { getTodayISO } from './utils/date';
import {
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from './utils/sound';
import {
  ADMIN_SAMPLE_CARRIER_ID,
  ADMIN_SAMPLE_MVNO_ID,
  buildLineScheduleAlerts,
  buildPushScheduleDateMap,
} from './utils/scheduleAlerts';
import {
  PushInboxRecord,
  PushResetNotice,
  consumeSwPushInbox,
  getLocalPushEnabled,
  getPushVapidKey,
  getStoredPushResetNotice,
  getStoredPushToken,
  isAndroidDevice,
  isInAppBrowser,
  isIosDevice,
  isStandalonePwa,
  isWebPushSupported,
  loadLocalPushInbox,
  mergePushInboxRecords,
  registerDeviceFcmToken,
  saveLocalPushInbox,
  setLocalPushEnabled,
  setStoredPushResetNotice,
  setStoredPushToken,
  subscribeForegroundFcmMessages,
  unregisterDeviceFcmToken,
} from './services/push';
import {
  APP_VERSION,
  fetchServerAppVersion,
  reloadWithCacheBust,
  syncRecordedAppVersion,
} from './utils/versionCheck';
import { AppTheme, applyTheme, getSavedTheme } from './utils/theme';
import {
  MOBILE_FONT_SIZE_OPTIONS,
  MobileDisplaySettings,
  MobileFontSizePreset,
  applyMobileFontSize,
  applyMobileZoomSetting,
  loadMobileDisplaySettings,
  saveMobileDisplaySettings,
} from './utils/mobileDisplay';
import {
  CarrierSortMode,
  DisplaySortPreferences,
  MvnoSortMode,
  loadLocalDisplaySortPreferences,
  saveLocalDisplaySortPreferences,
} from './utils/sortOrder';
import {
  clearAllUiState,
  loadSavedActiveTab,
  loadSavedScrollY,
  saveActiveTab,
  saveScrollY,
} from './utils/uiState';
import {
  canNavigateBack,
  canNavigateForward,
  clearNavigationHistory,
  hasActiveNavigationOverlay,
  navigateBack,
  navigateForward,
  recordNavigationTabTransition,
  registerNavigationOverlay,
  setNavigationApplyTabHandler,
  setNavigationCurrentTab,
} from './utils/navigationHistory';
import { ActiveTab, DashboardView } from './components/DashboardView';
import { CarrierLinesView } from './components/CarrierLinesView';
import { PendingNumberPort } from './components/NumberPortModal';
import { MvnoLinesView } from './components/MvnoLinesView';
import { AdminMembersView } from './components/AdminMembersView';
import { MyPageView, PendingBackupRestore } from './components/MyPageView';
import { PinLockScreen } from './components/PinLockScreen';
import { ChangePinModal } from './components/ChangePinModal';
import { FeedbackView } from './components/FeedbackModal';
import {
  AppNotificationItem,
  NotificationBellButton,
  NotificationPanel,
} from './components/NotificationCenter';
import { FirebaseConfigModal } from './components/FirebaseConfigModal';
import { NoticesView } from './components/NoticesView';
import { GuideView } from './components/GuideView';
import { AboutView } from './components/AboutView';
import { PrivacyView } from './components/PrivacyView';
import { InfoPreview } from './components/InfoPreview';
import { InfoContentModal } from './components/InfoContentModal';
import { Modal } from './components/common/Modal';
import { usePwaInstall } from './utils/pwaInstall';
import {
  applySeoMetadataForTab,
  getRoutePathForTab,
  resolvePublicTabFromPathname,
} from './utils/seoRoutes';

function loadInitialActiveTab(): ActiveTab {
  if (typeof window !== 'undefined') {
    const publicTab = resolvePublicTabFromPathname(window.location.pathname);
    if (publicTab) {
      return publicTab;
    }
  }
  return loadSavedActiveTab();
}

function readInitialOpenPushFromUrl(): PushInboxRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('open_push') !== '1') return null;
    const record: PushInboxRecord = {
      id: url.searchParams.get('push_id') || `push_${Date.now()}`,
      title: url.searchParams.get('push_title') || '회선 매니저 · 푸시 알림',
      body:
        url.searchParams.get('push_body') ||
        '알림 내용을 확인해 주세요.',
      date: url.searchParams.get('push_date') || '',
      isTest: url.searchParams.get('push_test') === '1',
      timestamp: url.searchParams.get('push_ts') || new Date().toISOString(),
    };
    const keys = [
      'open_push',
      'push_id',
      'push_title',
      'push_body',
      'push_date',
      'push_test',
      'push_ts',
    ];
    keys.forEach((k) => url.searchParams.delete(k));
    const cleaned = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', cleaned || '/');
    return record;
  } catch {
    return null;
  }
}

function formatPushTimeHHMM(iso?: string): string {
  if (!iso) return '08:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '08:00';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function GoogleLogoIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function App() {
  const {
    user,
    loading: authLoading,
    signingIn,
    authError,
    canRetryWithRedirect,
    firebaseReady,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOutUser,
    prepareAccountDeletion,
    finishAccountDeletion,
    cancelAccountDeletion,
    clearAuthError,
  } = useAuth();

  const userUid = user?.uid ?? null;
  const storageService = useMemo(() => createStorageService(user), [userUid, firebaseReady]);
  const isAdmin = isAdminUser(user);

  useEffect(() => {
    if (user && storageService instanceof FirestoreStorageService) {
      storageService.updateUserProfile(user.email, user.displayName, user.photoURL);
    }
  }, [user, storageService]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => loadInitialActiveTab());
  const [carrierLines, setCarrierLines] = useState<CarrierLine[]>([]);
  const [mvnoLines, setMvnoLines] = useState<MvnoLine[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [pinGate, setPinGate] = useState<'none' | 'setup' | 'unlock'>('none');
  const [pinCounts, setPinCounts] = useState<{ carrier: number; mvno: number }>({
    carrier: 0,
    mvno: 0,
  });
  const [pinSubmitting, setPinSubmitting] = useState(false);
  const [memberCount, setMemberCount] = useState<number | undefined>(undefined);
  const [memberWithLineCount, setMemberWithLineCount] = useState<number | undefined>(undefined);
  const [pendingFeedbackCount, setPendingFeedbackCount] = useState<number>(0);
  const [feedbackReports, setFeedbackReports] = useState<FeedbackReport[]>([]);
  const [seenNotificationKeys, setSeenNotificationKeys] = useState<string[]>([]);
  const [seenKeysLoaded, setSeenKeysLoaded] = useState(false);
  const [reportsLoaded, setReportsLoaded] = useState(false);
  const [notificationSoundEnabled, setNotificationSoundEnabledState] = useState<boolean>(() =>
    isNotificationSoundEnabled()
  );
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [scheduleClockTick, setScheduleClockTick] = useState<number>(() => Date.now());
  const [bannerDismissedForKey, setBannerDismissedForKey] = useState<string | null>(null);
  const [selectedScheduleAlert, setSelectedScheduleAlert] =
    useState<AppNotificationItem | null>(null);
  const [pushInboxItems, setPushInboxItems] = useState<PushInboxRecord[]>(() =>
    loadLocalPushInbox(userUid)
  );
  const [pendingOpenPush, setPendingOpenPush] = useState<PushInboxRecord | null>(() =>
    readInitialOpenPushFromUrl()
  );
  const [focusCarrierDetail, setFocusCarrierDetail] = useState<{
    lineId: string;
    nonce: number;
  } | null>(null);
  const [pendingNumberPort, setPendingNumberPort] = useState<PendingNumberPort | null>(null);
  const [focusMvnoDetail, setFocusMvnoDetail] = useState<{
    lineId: string;
    nonce: number;
  } | null>(null);
  const knownUnreadKeysRef = useRef<Set<string> | null>(null);
  const pendingChimeRef = useRef(false);
  const [focusFeedbackId, setFocusFeedbackId] = useState<string | null>(null);
  const [isChangePinModalOpen, setIsChangePinModalOpen] = useState(false);
  const [managedContent, setManagedContent] = useState<InfoContentItem[]>([]);
  const [infoContentModal, setInfoContentModal] = useState<InfoContentType | null>(null);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [isIosInstallGuideOpen, setIsIosInstallGuideOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { isStandalone, isIos, canInstallNatively, promptNativeInstall } = usePwaInstall();
  const showInstallAppAction = !isStandalone && (canInstallNatively || isIos);
  const [autoPinLockEnabled, setAutoPinLockEnabled] = useState<boolean>(() =>
    loadLocalAutoPinLockEnabled(userUid)
  );
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState<boolean>(() =>
    hasBiometricCredential(userUid)
  );
  const [biometricToggling, setBiometricToggling] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushEnabled, setPushEnabled] = useState<boolean>(() =>
    getLocalPushEnabled(userUid)
  );
  const [pushToggling, setPushToggling] = useState(false);
  const [pushDevices, setPushDevices] = useState<PushDeviceEntry[]>([]);
  const [pushDevicesLoading, setPushDevicesLoading] = useState(false);
  const [deletingPushDeviceId, setDeletingPushDeviceId] = useState<string | null>(null);
  const [pushStatusHint, setPushStatusHint] = useState<string | null>(null);
  const [pushResetNotice, setPushResetNotice] = useState<PushResetNotice | null>(() =>
    getStoredPushResetNotice(userUid)
  );
  const [pushAuditNonce, setPushAuditNonce] = useState(0);
  const skipPushAuditUntilRef = useRef<number>(0);
  const lastPushAuditTriggerAtRef = useRef<number>(0);
  const [canBiometricUnlock, setCanBiometricUnlock] = useState(false);
  const [autoPromptBiometric, setAutoPromptBiometric] = useState(false);
  const [isCheckingBiometricVersion, setIsCheckingBiometricVersion] = useState(false);
  const [pinUnlockNotice, setPinUnlockNotice] = useState<string | null>(null);
  const [isBiometricReregisterModalOpen, setIsBiometricReregisterModalOpen] = useState(false);
  const [isReregisteringBiometric, setIsReregisteringBiometric] = useState(false);
  const isBiometricCeremonyRef = useRef(false);
  const [isMobileHeaderVisible, setIsMobileHeaderVisible] = useState(true);
  const [theme, setTheme] = useState<AppTheme>(() => getSavedTheme());
  const [mobileDisplaySettings, setMobileDisplaySettings] = useState<MobileDisplaySettings>(
    () => loadMobileDisplaySettings()
  );
  const [displaySortPrefs, setDisplaySortPrefs] = useState<DisplaySortPreferences>(() =>
    loadLocalDisplaySortPreferences()
  );
  const [updateAvailableVersion, setUpdateAvailableVersion] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [startupUpdateChecked, setStartupUpdateChecked] = useState<boolean>(() => import.meta.env.DEV);
  const [toast, setToast] = useState<string | null>(null);
  const [storageLoadError, setStorageLoadError] = useState<string | null>(null);
  const [storageLoadRetryNonce, setStorageLoadRetryNonce] = useState(0);
  const [pendingBackupRestore, setPendingBackupRestore] =
    useState<PendingBackupRestore | null>(null);
  const [mobileHeaderHeight, setMobileHeaderHeight] = useState<number>(106);
  const [showScrollToTop, setShowScrollToTop] = useState(false);
  const [swipeIndicator, setSwipeIndicator] = useState<{
    direction: 'back' | 'forward';
    progress: number;
    ready: boolean;
  } | null>(null);
  const [pullRefreshState, setPullRefreshState] = useState<{
    distance: number;
    ready: boolean;
    refreshing: boolean;
  } | null>(null);
  const isPullRefreshingRef = useRef(false);

  const isPinUnlocked =
    !user ||
    !(storageService instanceof FirestoreStorageService) ||
    (pinGate === 'none' && !storageLoadError && isLoaded);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileHeaderRef = useRef<HTMLElement>(null);
  const isMobileHeaderVisibleRef = useRef<boolean>(true);
  isMobileHeaderVisibleRef.current = isMobileHeaderVisible;
  const initializedAuthKeyRef = useRef<string | null>(null);
  const isPinScreenVisibleRef = useRef<boolean>(false);
  isPinScreenVisibleRef.current = Boolean(user && pinGate !== 'none');
  const pendingPinUpdateVersionRef = useRef<string | null>(null);
  const signingInRef = useRef<boolean>(signingIn);
  signingInRef.current = signingIn;
  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const isMainLayoutActiveRef = useRef<boolean>(false);
  const restoredInitialScrollRef = useRef<boolean>(false);
  const lastScrollSaveAtRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(Date.now());
  const lastActivitySyncRef = useRef<number>(0);
  const lastVersionCheckRef = useRef<number>(0);
  const versionCheckInFlightRef = useRef<boolean>(false);
  const versionCheckSeqRef = useRef<number>(0);
  const versionRetryTimerRef = useRef<number | null>(null);
  const lastScrollYRef = useRef<number>(0);
  const scrollAnchorYRef = useRef<number>(0);
  const scrollDirectionRef = useRef<'up' | 'down' | null>(null);
  const scrollTickingRef = useRef<boolean>(false);
  const scrollTopAnimRef = useRef<number | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleInstallAppClick = async () => {
    setIsMobileMenuOpen(false);
    if (canInstallNatively) {
      const outcome = await promptNativeInstall();
      if (outcome === 'accepted') {
        showToast('앱 설치가 시작되었습니다.');
      }
      return;
    }
    if (isIos) {
      setIsIosInstallGuideOpen(true);
    }
  };

  const updateDisplaySortPrefs = (
    updater: (prev: DisplaySortPreferences) => DisplaySortPreferences
  ) => {
    setDisplaySortPrefs((prev) => {
      const next = updater(prev);
      saveLocalDisplaySortPreferences(next);
      if (user && isPinUnlocked && storageService instanceof FirestoreStorageService) {
        storageService.saveDisplaySortPreferences(next).catch(() => {});
      }
      return next;
    });
  };

  const checkForAppUpdate = async (options?: {
    force?: boolean;
    manual?: boolean;
    retryOnNetworkMiss?: boolean;
  }) => {
    if (import.meta.env.DEV) {
      if (options?.manual) {
        showToast(`개발 모드 실행 중 (v${APP_VERSION})`);
      }
      return;
    }

    if (versionCheckInFlightRef.current && !options?.manual) {
      return;
    }

    const now = Date.now();
    if (!options?.force && !options?.manual && now - lastVersionCheckRef.current < 5_000) {
      return;
    }

    const checkSeq = ++versionCheckSeqRef.current;
    versionCheckInFlightRef.current = true;
    if (options?.manual) {
      setCheckingUpdate(true);
    }

    try {
      const serverVersion = await fetchServerAppVersion();
      if (!serverVersion) {
        if (options?.manual) {
          showToast('서버 버전 정보를 확인하지 못했습니다.');
        } else if (options?.retryOnNetworkMiss && !versionRetryTimerRef.current) {
          // iOS 백그라운드 복귀 직후 네트워크 재연결 지연을 고려해 1.5초 후 1회 재시도
          versionRetryTimerRef.current = window.setTimeout(() => {
            versionRetryTimerRef.current = null;
            void checkForAppUpdate({ force: true });
          }, 1500);
        }
        return;
      }

      lastVersionCheckRef.current = Date.now();
      if (versionRetryTimerRef.current) {
        window.clearTimeout(versionRetryTimerRef.current);
        versionRetryTimerRef.current = null;
      }

      if (serverVersion !== APP_VERSION) {
        const isPinScreenVisible = isPinScreenVisibleRef.current;
        const hasBlockingModal = Boolean(document.querySelector('[aria-modal="true"]'));

        if (isPinScreenVisible && !options?.manual) {
          // PIN 입력 화면 표시 중 자동 새로고침 시 화면이 사라졌다 다시 나타나는 깜빡임을 막기 위해
          // PIN 잠금 해제(세션 키 캐시) 직후 새 버전으로 전환합니다.
          pendingPinUpdateVersionRef.current = serverVersion;
          setUpdateAvailableVersion(serverVersion);
          return;
        }

        if (options?.manual) {
          showToast(`새 버전(v${serverVersion})으로 업데이트를 적용합니다...`);
        }

        if ((!hasBlockingModal && !signingInRef.current) || options?.manual) {
          const reloaded = await reloadWithCacheBust(serverVersion, {
            bypassGuard: Boolean(options?.manual),
          });
          if (reloaded) return;
        }
        setUpdateAvailableVersion(serverVersion);
        if (options?.manual) {
          showToast(`새 버전(v${serverVersion})이 준비되었습니다.`);
        }
      } else if (options?.manual) {
        showToast(`현재 최신 버전(v${APP_VERSION})입니다.`);
      }
    } finally {
      if (versionCheckSeqRef.current === checkSeq || options?.manual) {
        versionCheckInFlightRef.current = false;
      }
      if (options?.manual) {
        setCheckingUpdate(false);
      }
    }
  };

  useEffect(() => {
    const { updatedFrom, currentVersion } = syncRecordedAppVersion();
    if (updatedFrom) {
      showToast(`앱이 최신 버전(v${currentVersion})으로 업데이트되었습니다.`);
    }

    if (import.meta.env.DEV) {
      void checkForAppUpdate({ force: true, retryOnNetworkMiss: true });
    } else {
      let settled = false;
      const markStartupChecked = () => {
        if (!settled) {
          settled = true;
          setStartupUpdateChecked(true);
        }
      };
      const fallbackTimer = window.setTimeout(markStartupChecked, 700);
      void checkForAppUpdate({ force: true, retryOnNetworkMiss: true }).finally(() => {
        window.clearTimeout(fallbackTimer);
        markStartupChecked();
      });
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (import.meta.env.DEV) {
      void checkForAppUpdate({ force: true, retryOnNetworkMiss: true });
    } else {
      let settled = false;
      const markStartupChecked = () => {
        if (!settled) {
          settled = true;
          setStartupUpdateChecked(true);
        }
      };
      const fallbackTimer = window.setTimeout(markStartupChecked, 700);
      void checkForAppUpdate({ force: true, retryOnNetworkMiss: true }).finally(() => {
        window.clearTimeout(fallbackTimer);
        markStartupChecked();
      });
    }
      }
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      void checkForAppUpdate({ force: true, retryOnNetworkMiss: event.persisted || true });
    };
    const handleFocus = () => {
      void checkForAppUpdate();
    };
    const handleOnline = () => {
      void checkForAppUpdate({ force: true });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForAppUpdate();
      }
    }, 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
      if (versionRetryTimerRef.current) {
        window.clearTimeout(versionRetryTimerRef.current);
        versionRetryTimerRef.current = null;
      }
    };
  }, []);

  const getWindowScrollY = () =>
    Math.max(
      0,
      window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0
    );

  const resetScrollHeaderTracking = (showHeader = true) => {
    const currentY = getWindowScrollY();
    lastScrollYRef.current = currentY;
    scrollAnchorYRef.current = currentY;
    scrollDirectionRef.current = null;
    setShowScrollToTop(currentY > 180);
    if (showHeader) {
      setIsMobileHeaderVisible(true);
    }
  };

  const cancelScrollToTopAnimation = () => {
    if (scrollTopAnimRef.current !== null) {
      window.cancelAnimationFrame(scrollTopAnimRef.current);
      scrollTopAnimRef.current = null;
    }
  };

  const handleScrollToTop = () => {
    cancelScrollToTopAnimation();
    const startY = getWindowScrollY();
    if (startY <= 0) {
      setIsMobileHeaderVisible(true);
      setShowScrollToTop(false);
      return;
    }

    setIsMobileHeaderVisible(true);

    // 가속 후 부드럽게 감속하는 easeInOutCubic 곡선 (거리에 비례한 duration)
    const duration = Math.min(720, Math.max(320, Math.round(startY * 0.35)));
    const startTime = performance.now();

    const cleanupListeners = () => {
      window.removeEventListener('wheel', stopOnUserInput);
      window.removeEventListener('touchstart', stopOnUserInput);
      window.removeEventListener('pointerdown', stopOnUserInput);
    };

    const stopOnUserInput = () => {
      cancelScrollToTopAnimation();
      cleanupListeners();
    };

    window.addEventListener('wheel', stopOnUserInput, { passive: true, once: true });
    window.addEventListener('touchstart', stopOnUserInput, { passive: true, once: true });
    window.addEventListener('pointerdown', stopOnUserInput, { passive: true, once: true });

    const stepFrame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased =
        progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;

      const nextY = Math.round(startY * (1 - eased));
      window.scrollTo(0, nextY);

      if (progress < 1) {
        scrollTopAnimRef.current = window.requestAnimationFrame(stepFrame);
      } else {
        scrollTopAnimRef.current = null;
        cleanupListeners();
        window.scrollTo(0, 0);
        resetScrollHeaderTracking(true);
      }
    };

    scrollTopAnimRef.current = window.requestAnimationFrame(stepFrame);
  };

  useEffect(() => {
    applyMobileFontSize(mobileDisplaySettings.fontSize);
    applyMobileZoomSetting(mobileDisplaySettings.allowZoom);
  }, [mobileDisplaySettings]);

  const handleChangeMobileFontSize = (fontSize: MobileFontSizePreset) => {
    const next: MobileDisplaySettings = { ...mobileDisplaySettings, fontSize };
    setMobileDisplaySettings(next);
    saveMobileDisplaySettings(next);
    applyMobileFontSize(fontSize);
    const opt = MOBILE_FONT_SIZE_OPTIONS.find((item) => item.value === fontSize);
    showToast(`폰트 크기가 '${opt?.label || fontSize}'로 변경되었습니다.`);
  };

  const handleToggleMobileZoom = () => {
    const nextAllow = !mobileDisplaySettings.allowZoom;
    const next: MobileDisplaySettings = { ...mobileDisplaySettings, allowZoom: nextAllow };
    setMobileDisplaySettings(next);
    saveMobileDisplaySettings(next);
    applyMobileZoomSetting(nextAllow, { resetScale: !nextAllow });
    showToast(
      nextAllow
        ? '두 손가락 화면 확대·축소가 허용되었습니다.'
        : '화면 배율을 100%로 되돌리고 확대가 고정되었습니다.'
    );
  };

  useEffect(() => {
    resetScrollHeaderTracking(true);

    const handleScroll = () => {
      if (scrollTickingRef.current) return;
      scrollTickingRef.current = true;

      window.requestAnimationFrame(() => {
        scrollTickingRef.current = false;
        const currentY = getWindowScrollY();
        const maxScrollY = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight
        );

        setShowScrollToTop(currentY > 180);

        if (currentY <= 24) {
          setIsMobileHeaderVisible(true);
          scrollAnchorYRef.current = currentY;
          scrollDirectionRef.current = null;
          lastScrollYRef.current = currentY;
          return;
        }

        const step = currentY - lastScrollYRef.current;
        if (step > 0) {
          if (scrollDirectionRef.current !== 'down') {
            scrollDirectionRef.current = 'down';
            scrollAnchorYRef.current = lastScrollYRef.current;
          }
          const downTravel = currentY - scrollAnchorYRef.current;
          const isNearBottomBounce = maxScrollY > 0 && currentY >= maxScrollY - 8;
          if (!isNearBottomBounce && downTravel >= 20 && currentY > 72) {
            setIsMobileHeaderVisible(false);
          }
        } else if (step < 0) {
          if (scrollDirectionRef.current !== 'up') {
            scrollDirectionRef.current = 'up';
            scrollAnchorYRef.current = lastScrollYRef.current;
          }
          const upTravel = scrollAnchorYRef.current - currentY;
          const isWithinBottomOverscroll = maxScrollY > 40 && currentY >= maxScrollY - 4;
          if (!isWithinBottomOverscroll && upTravel >= 12) {
            setIsMobileHeaderVisible(true);
          }
        }

        lastScrollYRef.current = currentY;
        if (isMainLayoutActiveRef.current) {
          const nowTs = Date.now();
          if (nowTs - lastScrollSaveAtRef.current >= 200) {
            lastScrollSaveAtRef.current = nowTs;
            saveScrollY(activeTabRef.current, currentY);
          }
        }
      });
    };

    const handleVisibilityOrPageShow = () => {
      if (document.visibilityState === 'hidden') {
        if (isMainLayoutActiveRef.current) {
          saveScrollY(activeTabRef.current, getWindowScrollY());
        }
        return;
      }
      if (document.visibilityState === 'visible') {
        const nextTab = loadSavedActiveTab();
        if (nextTab !== activeTabRef.current) {
          activeTabRef.current = nextTab;
          setActiveTab(nextTab);
          saveActiveTab(nextTab);
          saveScrollY(nextTab, 0);
          window.scrollTo(0, 0);
        }
        resetScrollHeaderTracking(true);
      }
    };

    const handlePageHideScrollSave = () => {
      if (isMainLayoutActiveRef.current) {
        saveScrollY(activeTabRef.current, getWindowScrollY());
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pageshow', handleVisibilityOrPageShow);
    window.addEventListener('focus', handleVisibilityOrPageShow);
    window.addEventListener('pagehide', handlePageHideScrollSave);
    document.addEventListener('visibilitychange', handleVisibilityOrPageShow);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pageshow', handleVisibilityOrPageShow);
      window.removeEventListener('focus', handleVisibilityOrPageShow);
      window.removeEventListener('pagehide', handlePageHideScrollSave);
      document.removeEventListener('visibilitychange', handleVisibilityOrPageShow);
      cancelScrollToTopAnimation();
    };
  }, []);

  useEffect(() => {
    saveActiveTab(activeTab);
    applySeoMetadataForTab(activeTab);
    resetScrollHeaderTracking(true);
    if (typeof window !== 'undefined') {
      const targetPath = getRoutePathForTab(activeTab);
      if (window.location.pathname !== targetPath) {
        const nextUrl = `${targetPath}${window.location.search}${window.location.hash}`;
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    }
  }, [activeTab]);

  useEffect(() => {
    resetScrollHeaderTracking(true);
  }, [isPinUnlocked, isMobileMenuOpen]);

  const isMainLayoutActive =
    isLoaded &&
    !authLoading &&
    !(user && pinGate !== 'none') &&
    !(user && Boolean(storageLoadError));
  isMainLayoutActiveRef.current = isMainLayoutActive;

  useEffect(() => {
    if (isLoaded && !isAdmin && activeTab === 'admin') {
      setActiveTab('dashboard');
    }
  }, [isLoaded, isAdmin, activeTab]);

  useEffect(() => {
    if (!isMainLayoutActive || restoredInitialScrollRef.current) return;
    restoredInitialScrollRef.current = true;
    const savedY = loadSavedScrollY(activeTabRef.current);
    if (savedY > 0) {
      window.requestAnimationFrame(() => {
        window.scrollTo(0, savedY);
        resetScrollHeaderTracking(true);
      });
    }
  }, [isMainLayoutActive]);

  const handleSelectTab = (nextTab: ActiveTab) => {
    recordNavigationTabTransition(activeTabRef.current, window.scrollY, nextTab);
    setActiveTab(nextTab);
    activeTabRef.current = nextTab;
    saveScrollY(nextTab, 0);
    window.scrollTo(0, 0);
  };

  const handleNavigateBack = () => {
    if (!navigateBack()) {
      handleSelectTab('dashboard');
    }
  };

  useEffect(() => {
    setNavigationCurrentTab(activeTab);
  }, [activeTab]);

  useEffect(() => {
    setNavigationApplyTabHandler((nextTab, targetScrollY) => {
      setActiveTab(nextTab);
      activeTabRef.current = nextTab;
      saveActiveTab(nextTab);
      saveScrollY(nextTab, targetScrollY);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.scrollTo(0, targetScrollY);
        });
      });
    });
    return () => setNavigationApplyTabHandler(null);
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    return registerNavigationOverlay({
      id: 'mobile-menu',
      close: () => setIsMobileMenuOpen(false),
      reopen: () => setIsMobileMenuOpen(true),
    });
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!isLoaded || (user && pinGate !== 'none')) {
      setSwipeIndicator(null);
      return;
    }

    let tracker: {
      startX: number;
      startY: number;
      startTime: number;
      locked: 'pending' | 'horizontal' | 'vertical';
    } | null = null;

    const hasHorizontalScrollableAncestor = (target: EventTarget | null): boolean => {
      let node = target instanceof HTMLElement ? target : null;
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.dataset?.noSwipe === 'true' || node.draggable) {
          return true;
        }
        const tag = node.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'OPTION' ||
          node.isContentEditable
        ) {
          return true;
        }
        if (node.scrollWidth > node.clientWidth + 4) {
          const style = window.getComputedStyle(node);
          if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
            return true;
          }
        }
        node = node.parentElement;
      }
      return false;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1.02) {
        tracker = null;
        setSwipeIndicator(null);
        return;
      }
      const touch = e.touches[0];
      const edgeMargin = 14;
      if (
        touch.clientX < edgeMargin ||
        touch.clientX > window.innerWidth - edgeMargin
      ) {
        tracker = null;
        return;
      }
      if (hasHorizontalScrollableAncestor(e.target)) {
        tracker = null;
        return;
      }
      tracker = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        locked: 'pending',
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        tracker = null;
        setSwipeIndicator(null);
        return;
      }
      if (!tracker || tracker.locked === 'vertical') {
        return;
      }
      const touch = e.touches[0];
      const dx = touch.clientX - tracker.startX;
      const dy = touch.clientY - tracker.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (tracker.locked === 'pending') {
        if (absDx < 14 && absDy < 14) return;
        if (absDy > absDx * 0.85) {
          tracker.locked = 'vertical';
          setSwipeIndicator(null);
          return;
        }
        if (absDx >= 14 && absDx > absDy * 1.35) {
          tracker.locked = 'horizontal';
        } else {
          return;
        }
      }

      const direction: 'back' | 'forward' = dx > 0 ? 'back' : 'forward';
      const available =
        direction === 'back' ? canNavigateBack() : canNavigateForward();
      if (!available || absDx < 24) {
        setSwipeIndicator(null);
        return;
      }
      setSwipeIndicator({
        direction,
        progress: Math.min(1, (absDx - 24) / 56),
        ready: absDx >= 72,
      });
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const current = tracker;
      tracker = null;
      setSwipeIndicator(null);
      if (!current || current.locked !== 'horizontal') return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - current.startX;
      const dy = touch.clientY - current.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      const elapsed = Math.max(1, Date.now() - current.startTime);
      const velocity = absDx / elapsed;
      const triggered =
        (absDx >= 72 || (absDx >= 44 && elapsed <= 260 && velocity >= 0.35)) &&
        absDx > absDy * 1.25;
      if (!triggered) return;

      if (dx > 0) {
        navigateBack();
      } else if (dx < 0) {
        navigateForward();
      }
    };

    const handleTouchCancel = () => {
      tracker = null;
      setSwipeIndicator(null);
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [isLoaded, user, pinGate]);

  useEffect(() => {
    let tracker: {
      startX: number;
      startY: number;
      locked: 'pending' | 'pull' | 'ignore';
      lastDamped: number;
    } | null = null;

    const shouldIgnorePullTarget = (target: EventTarget | null): boolean => {
      let node = target instanceof HTMLElement ? target : null;
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.dataset?.noPullRefresh === 'true' || node.draggable) {
          return true;
        }
        const tag = node.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'OPTION' ||
          node.isContentEditable
        ) {
          return true;
        }
        if (node.scrollTop > 0) {
          return true;
        }
        if (node.scrollHeight > node.clientHeight + 4) {
          const style = window.getComputedStyle(node);
          if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
            return true;
          }
        }
        node = node.parentElement;
      }
      return false;
    };

    const triggerPullRefresh = async () => {
      if (isPullRefreshingRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setPullRefreshState(null);
        showToast('오프라인 상태에서는 새로고침할 수 없습니다.');
        return;
      }
      isPullRefreshingRef.current = true;
      setPullRefreshState({ distance: 56, ready: true, refreshing: true });
      try {
        const latestVersion = await fetchServerAppVersion(2500).catch(() => null);
        if (latestVersion && latestVersion !== APP_VERSION) {
          const reloaded = await reloadWithCacheBust(latestVersion, { bypassGuard: true });
          if (reloaded) return;
        }
        window.location.reload();
      } catch {
        window.location.reload();
      }
    };

    const handlePullTouchStart = (e: TouchEvent) => {
      if (isPullRefreshingRef.current) return;
      if (e.touches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1.02) {
        tracker = null;
        return;
      }
      if (window.scrollY > 1 || hasActiveNavigationOverlay()) {
        tracker = null;
        return;
      }
      if (shouldIgnorePullTarget(e.target)) {
        tracker = null;
        return;
      }
      const touch = e.touches[0];
      tracker = {
        startX: touch.clientX,
        startY: touch.clientY,
        locked: 'pending',
        lastDamped: 0,
      };
    };

    const handlePullTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        tracker = null;
        if (!isPullRefreshingRef.current) {
          setPullRefreshState(null);
        }
        return;
      }
      if (!tracker || isPullRefreshingRef.current) return;
      if (tracker.locked === 'ignore') return;

      const touch = e.touches[0];
      const dx = touch.clientX - tracker.startX;
      const dy = touch.clientY - tracker.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (tracker.locked === 'pending') {
        if (absDx < 12 && absDy < 12) return;
        if (dy <= 0 || absDx > absDy * 0.85 || window.scrollY > 1) {
          tracker.locked = 'ignore';
          setPullRefreshState(null);
          return;
        }
        if (dy > 0 && absDy > absDx * 1.4) {
          tracker.locked = 'pull';
        } else {
          return;
        }
      }

      if (dy <= 0) {
        tracker.lastDamped = 0;
        setPullRefreshState(null);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(88, Math.round(dy * 0.48));
      tracker.lastDamped = damped;
      if (damped < 12) {
        setPullRefreshState(null);
        return;
      }
      setPullRefreshState({
        distance: damped,
        ready: damped >= 52,
        refreshing: false,
      });
    };

    const handlePullTouchEnd = () => {
      const current = tracker;
      tracker = null;
      if (!current || current.locked !== 'pull') {
        if (!isPullRefreshingRef.current) {
          setPullRefreshState(null);
        }
        return;
      }
      if (current.lastDamped >= 52) {
        void triggerPullRefresh();
      } else {
        setPullRefreshState(null);
      }
    };

    const handlePullTouchCancel = () => {
      tracker = null;
      if (!isPullRefreshingRef.current) {
        setPullRefreshState(null);
      }
    };

    window.addEventListener('touchstart', handlePullTouchStart, { passive: true });
    window.addEventListener('touchmove', handlePullTouchMove, { passive: false });
    window.addEventListener('touchend', handlePullTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handlePullTouchCancel, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handlePullTouchStart);
      window.removeEventListener('touchmove', handlePullTouchMove);
      window.removeEventListener('touchend', handlePullTouchEnd);
      window.removeEventListener('touchcancel', handlePullTouchCancel);
    };
  }, []);

  useLayoutEffect(() => {
    const headerEl = mobileHeaderRef.current;
    if (!headerEl || !isMainLayoutActive) return;

    const updateHeight = () => {
      if (!isMobileHeaderVisibleRef.current) return;
      const nextHeight = Math.ceil(headerEl.getBoundingClientRect().height);
      if (nextHeight > 0) {
        setMobileHeaderHeight((prev) => (prev === nextHeight ? prev : nextHeight));
      }
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(headerEl);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, [isMainLayoutActive, user, pinGate]);

  useEffect(() => {
    if (authLoading) return;

    const authKey = firebaseReady ? (userUid ? `user:${userUid}` : 'anon') : 'local';
    if (initializedAuthKeyRef.current === authKey) {
      return;
    }

    if (firebaseReady && !userUid) {
      // 로그인 연동이 활성화된 상태에서 로그아웃 시에는 회선 데이터를 표시하지 않음
      initializedAuthKeyRef.current = authKey;
      setStorageLoadError(null);
      setCarrierLines([]);
      setMvnoLines([]);
      setPinGate('none');
      setActiveTab((prev) =>
        prev === 'notices' || prev === 'guide' || prev === 'about' || prev === 'privacy'
          ? prev
          : 'dashboard'
      );
      setIsLoaded(true);
      return;
    }

    let cancelled = false;
    setIsLoaded(false);
    setStorageLoadError(null);

    const invalidateStaleBiometric = (uid: string) => {
      clearBiometricCredential(uid);
      setPendingBiometricReregister(uid, true);
      setBiometricEnabled(false);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setPinUnlockNotice(
        '다른 기기에서 PIN 번호가 변경되었습니다. 새 PIN 번호로 잠금을 해제한 뒤 Face ID/지문을 다시 등록해 주세요.'
      );
    };

    const runFirestoreInit = async () => {
      if (!(storageService instanceof FirestoreStorageService) || !userUid) return;
      const hasBioCred = hasBiometricCredential(userUid);
      const bioSupported = hasBioCred ? await isBiometricSupported() : false;
      if (cancelled) return;
      const autoUnlocked = await storageService.tryAutoUnlockFromSession({
        allowBiometricOnExpiry: hasBioCred && bioSupported,
      });
      if (cancelled) return;
      if (autoUnlocked === 'biometric_pending') {
        const serverVer = storageService.getCurrentPinVersion();
        const localBioVer = getStoredBiometricPinVersion(userUid);
        if (isBiometricPinVersionMismatch(serverVer, localBioVer)) {
          storageService.lockSession();
          invalidateStaleBiometric(userUid);
          initializedAuthKeyRef.current = authKey;
          setStorageLoadError(null);
          setCarrierLines([]);
          setMvnoLines([]);
          setPinGate('unlock');
          setIsLoaded(true);
          return;
        }
        if (!localBioVer && serverVer !== null) {
          saveBiometricPinVersion(userUid, serverVer);
        }
        initializedAuthKeyRef.current = authKey;
        setStorageLoadError(null);
        setPinUnlockNotice(null);
        setCarrierLines([]);
        setMvnoLines([]);
        setCanBiometricUnlock(true);
        setAutoPromptBiometric(true);
        setPinGate('unlock');
        setIsLoaded(true);
        return;
      }
      if (autoUnlocked) {
        if (
          hasBioCred &&
          !getStoredBiometricPinVersion(userUid) &&
          autoUnlocked.pinVersion !== undefined &&
          autoUnlocked.pinVersion !== null
        ) {
          saveBiometricPinVersion(userUid, autoUnlocked.pinVersion);
        }
        initializedAuthKeyRef.current = authKey;
        setStorageLoadError(null);
        setPinUnlockNotice(null);
        setCarrierLines(autoUnlocked.carrierLines);
        setMvnoLines(autoUnlocked.mvnoLines);
        setCanBiometricUnlock(false);
        setAutoPromptBiometric(false);
        setPinGate('none');
        setIsLoaded(true);
        return;
      }

      const status = await storageService.getPinStatus();
      if (cancelled) return;
      const staleCachedKey = storageService.consumeStaleCachedKeyDetected();
      const localBioVer = getStoredBiometricPinVersion(userUid);
      if (
        hasBioCred &&
        (staleCachedKey ||
          isBiometricPinVersionMismatch(status.pinVersion ?? null, localBioVer))
      ) {
        invalidateStaleBiometric(userUid);
      } else {
        setPinUnlockNotice(null);
      }
      initializedAuthKeyRef.current = authKey;
      setStorageLoadError(null);
      setCarrierLines([]);
      setMvnoLines([]);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setPinCounts({
        carrier: status.existingCarrierCount,
        mvno: status.existingMvnoCount,
      });
      if (!status.pinConfigured) {
        setActiveTab('dashboard');
        activeTabRef.current = 'dashboard';
        saveActiveTab('dashboard');
      }
      setPinGate(status.pinConfigured ? 'unlock' : 'setup');
      setIsLoaded(true);
    };

    if (userUid && storageService instanceof FirestoreStorageService) {
      (async () => {
        const retryDelays = [500, 1200];
        let lastErr: unknown = null;
        for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
          if (cancelled) return;
          try {
            await runFirestoreInit();
            return;
          } catch (err) {
            lastErr = err;
            if (cancelled) return;
            const isOffline =
              typeof navigator !== 'undefined' && navigator.onLine === false;
            if (isOffline || attempt === retryDelays.length) {
              break;
            }
            await new Promise((resolve) =>
              window.setTimeout(resolve, retryDelays[attempt])
            );
          }
        }
        console.error('Failed to check PIN status / load cloud lines:', lastErr);
        if (!cancelled) {
          initializedAuthKeyRef.current = null;
          setStorageLoadError(
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? '현재 오프라인 상태입니다. 인터넷에 연결되면 회선 정보를 자동으로 다시 불러옵니다.'
              : '서버 연결이 원활하지 않아 회선 정보를 불러오지 못했습니다. 연결이 복구되면 자동으로 다시 시도합니다.'
          );
          setIsLoaded(true);
        }
      })();
    } else {
      storageService
        .initializeIfNeeded()
        .then(({ carrierLines: c, mvnoLines: m }) => {
          if (cancelled) return;
          initializedAuthKeyRef.current = authKey;
          setStorageLoadError(null);
          setCarrierLines(c);
          setMvnoLines(m);
          setPinGate('none');
          setIsLoaded(true);
        })
        .catch((err) => {
          console.error('Failed to load storage:', err);
          if (!cancelled) {
            setIsLoaded(true);
            showToast('데이터를 불러오는 중 오류가 발생했습니다.');
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [authLoading, firebaseReady, storageService, userUid, storageLoadRetryNonce]);

  const handleRetryStorageLoad = () => {
    if (!userUid) return;
    initializedAuthKeyRef.current = null;
    setStorageLoadError(null);
    setStorageLoadRetryNonce((prev) => prev + 1);
  };

  useEffect(() => {
    if (!storageLoadError || !userUid || !firebaseReady) return;

    const triggerIfOnline = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      handleRetryStorageLoad();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerIfOnline();
      }
    };

    window.addEventListener('online', triggerIfOnline);
    window.addEventListener('focus', triggerIfOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    const timerId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        triggerIfOnline();
      }
    }, 4000);

    return () => {
      window.removeEventListener('online', triggerIfOnline);
      window.removeEventListener('focus', triggerIfOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(timerId);
    };
  }, [storageLoadError, userUid, firebaseReady]);

  useEffect(() => {
    if (authError) {
      showToast(authError);
    }
  }, [authError]);

  useEffect(() => {
    if (!firebaseReady) {
      setManagedContent([]);
      return;
    }
    return subscribeInfoContents(
      setManagedContent,
      (error) => console.warn('Info content subscription error:', error)
    );
  }, [firebaseReady]);

  useEffect(() => {
    if (!isPinUnlocked) return;
    const refreshClock = () => setScheduleClockTick(Date.now());
    const intervalId = window.setInterval(refreshClock, 5_000);
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        refreshClock();
      }
    };
    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [isPinUnlocked]);

  useEffect(() => {
    if (!firebaseReady) {
      try {
        const raw = window.localStorage.getItem('phone_manage_local_seen_notifications_v1');
        const parsed = raw ? JSON.parse(raw) : [];
        setSeenNotificationKeys(
          Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
        );
      } catch {
        setSeenNotificationKeys([]);
      }
      setFeedbackReports([]);
      setSeenKeysLoaded(true);
      setReportsLoaded(true);
      knownUnreadKeysRef.current = null;
      pendingChimeRef.current = false;
      setPendingFeedbackCount(0);
      setIsNotificationOpen(false);
      return;
    }

    if (!user || !isPinUnlocked || !(storageService instanceof FirestoreStorageService)) {
      setFeedbackReports([]);
      setSeenNotificationKeys([]);
      setSeenKeysLoaded(false);
      setReportsLoaded(false);
      knownUnreadKeysRef.current = null;
      pendingChimeRef.current = false;
      setPendingFeedbackCount(0);
      setIsNotificationOpen(false);
      return;
    }

    let cancelled = false;
    setSeenKeysLoaded(false);
    setReportsLoaded(false);
    knownUnreadKeysRef.current = null;

    storageService
      .getSeenNotificationKeys()
      .then((keys) => {
        if (!cancelled) setSeenNotificationKeys(keys);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSeenKeysLoaded(true);
      });

    storageService
      .getDisplaySortPreferences()
      .then((remotePrefs) => {
        if (!cancelled && remotePrefs) {
          setDisplaySortPrefs(remotePrefs);
          saveLocalDisplaySortPreferences(remotePrefs);
        }
      })
      .catch(() => {});

    const unsubscribe = storageService.subscribeFeedbackReports(isAdmin, (reports) => {
      if (cancelled) return;
      setFeedbackReports(reports);
      setReportsLoaded(true);
      if (isAdmin) {
        setPendingFeedbackCount(reports.filter((r) => r.status === '접수대기').length);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user, isAdmin, isPinUnlocked, storageService]);

  useEffect(() => {
    if (
      !isLoaded ||
      !isAdmin ||
      !isPinUnlocked ||
      !(storageService instanceof FirestoreStorageService) ||
      !user?.uid
    ) {
      return;
    }

    try {
      window.localStorage.removeItem(
        `phone_manage_admin_sample_1500_20261226_${user.uid}`
      );
    } catch {
      // ignore
    }

    const hasSampleCarrier = carrierLines.some((l) => l.id === ADMIN_SAMPLE_CARRIER_ID);
    const hasSampleMvno = mvnoLines.some((l) => l.id === ADMIN_SAMPLE_MVNO_ID);
    if (!hasSampleCarrier && !hasSampleMvno) return;

    let cancelled = false;
    void (async () => {
      try {
        let nextCarriers = carrierLines;
        let nextMvnos = mvnoLines;
        if (hasSampleCarrier) {
          nextCarriers = await storageService.deleteCarrierLine(ADMIN_SAMPLE_CARRIER_ID);
        }
        if (hasSampleMvno) {
          nextMvnos = await storageService.deleteMvnoLine(ADMIN_SAMPLE_MVNO_ID);
        }
        if (!cancelled) {
          setCarrierLines(nextCarriers);
          setMvnoLines(nextMvnos);
          showToast('알림 테스트용 샘플 데이터가 삭제되었습니다.');
        }
      } catch (err) {
        console.warn('Failed to clean up sample alert lines:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isAdmin, isPinUnlocked, storageService, user?.uid, carrierLines, mvnoLines]);

  const syncAdminMemberSummary = (list: MemberProfile[]) => {
    setMemberCount(list.filter((member) => !member.withdrawn).length);
    setMemberWithLineCount(
      list.filter(
        (member) => !member.withdrawn && (member.carrierCount || 0) + (member.mvnoCount || 0) > 0
      ).length
    );
  };

  useEffect(() => {
    if (!isAdmin || !isPinUnlocked || !(storageService instanceof FirestoreStorageService)) {
      setMemberCount(undefined);
      setMemberWithLineCount(undefined);
      return;
    }
    let cancelled = false;
    storageService
      .getAllMembers()
      .then((list) => {
        if (!cancelled) syncAdminMemberSummary(list);
      })
      .catch(() => {
        // 관리자 조회 실패 시 배지만 생략
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, isPinUnlocked, storageService, carrierLines.length, mvnoLines.length]);

  const scheduleAlertSummary = useMemo(() => {
    if (!isPinUnlocked) {
      return { arrivedAlerts: [], upcomingCount: 0 };
    }
    return buildLineScheduleAlerts({
      carrierLines,
      mvnoLines,
      now: new Date(scheduleClockTick),
    });
  }, [isPinUnlocked, carrierLines, mvnoLines, scheduleClockTick]);

  const notifications: AppNotificationItem[] = useMemo(() => {
    if (!isPinUnlocked) return [];
    if (firebaseReady && !user) return [];
    const seenSet = new Set(seenNotificationKeys);

    const scheduleNotifications: AppNotificationItem[] = scheduleAlertSummary.arrivedAlerts.map(
      (alert) => ({
        key: alert.key,
        lineType: alert.lineType,
        lineId: alert.lineId,
        scheduleDate: alert.scheduleDate,
        alertTime: alert.alertTime,
        category: 'schedule_alert' as const,
        badgeLabel: alert.badgeLabel,
        title: alert.title,
        content: alert.content,
        timestamp: alert.timestamp,
        isRead: seenSet.has(alert.key),
      })
    );

    const arrivedScheduleDates = new Set(
      scheduleAlertSummary.arrivedAlerts.map((a) => a.scheduleDate)
    );

    const pushNotifications: AppNotificationItem[] = pushInboxItems
      .filter((item) => item.isTest || !item.date || !arrivedScheduleDates.has(item.date))
      .map((item) => {
        const key = `push_${item.id}`;
        return {
          key,
          scheduleDate: item.date || item.timestamp.slice(0, 10),
          alertTime: formatPushTimeHHMM(item.timestamp),
          category: 'push_alert' as const,
          badgeLabel: item.isTest ? '테스트 푸시' : '푸시 알림',
          title: item.title,
          content: item.body,
          timestamp: item.timestamp,
          isRead: seenSet.has(key),
        };
      });

    const pushResetNotifications: AppNotificationItem[] = pushResetNotice
      ? [
          {
            key: `push_reset_${pushResetNotice.detectedAt}`,
            category: 'push_reset',
            badgeLabel: '푸시 재설정',
            title: '푸시 알림 재설정이 필요합니다',
            content: `${pushResetNotice.reason} 눌러서 마이페이지로 이동해 다시 켜 주세요.`,
            timestamp: pushResetNotice.detectedAt,
            isRead: seenSet.has(`push_reset_${pushResetNotice.detectedAt}`),
          },
        ]
      : [];

    const contentNotifications: AppNotificationItem[] = managedContent
      .filter((item) => item.notifyUsers && item.notificationAt)
      .map((item) => {
        const key = `info_${item.id}_${item.notificationAt}`;
        return {
          key,
          category: 'info_content' as const,
          contentType: item.type,
          badgeLabel:
            item.category || (item.type === 'notice' ? '공지사항' : '이용가이드'),
          title: item.title,
          content: item.content,
          timestamp: item.notificationAt as string,
          isRead: seenSet.has(key),
        };
      });

    if (isAdmin) {
      const reportNotifications = feedbackReports.slice(0, 30).map((r) => {
        const key = `report_${r.id}_${r.createdAt}`;
        return {
          key,
          reportId: r.id,
          category: 'new_report' as const,
          badgeLabel: r.type,
          title: r.title,
          content: r.content,
          authorLabel: `${r.displayName || '사용자'} (${r.email})`,
          timestamp: r.createdAt,
          isRead: seenSet.has(key) || r.status !== '접수대기',
        };
      });
      return [
        ...pushResetNotifications,
        ...pushNotifications,
        ...scheduleNotifications,
        ...contentNotifications,
        ...reportNotifications,
      ]
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 40);
    }

    const replyNotifications = feedbackReports
      .filter((r) => Boolean(r.adminReply?.trim()) || r.status !== '접수대기')
      .map((r) => {
        const ts = r.repliedAt || r.updatedAt || r.createdAt;
        const hasReply = Boolean(r.adminReply?.trim());
        const key = `reply_${r.id}_${ts}`;
        return {
          key,
          reportId: r.id,
          category: 'admin_reply' as const,
          badgeLabel: hasReply ? '답변 등록' : `상태: ${r.status}`,
          title: r.title,
          content: hasReply
            ? (r.adminReply as string)
            : `처리 상태가 "${r.status}"(으)로 변경되었습니다.`,
          timestamp: ts,
          isRead: seenSet.has(key),
        };
      });
    return [
      ...pushResetNotifications,
      ...pushNotifications,
      ...scheduleNotifications,
      ...contentNotifications,
      ...replyNotifications,
    ]
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, 40);
  }, [
    firebaseReady,
    user,
    isPinUnlocked,
    isAdmin,
    pushResetNotice,
    pushInboxItems,
    scheduleAlertSummary,
    feedbackReports,
    managedContent,
    seenNotificationKeys,
  ]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const unreadScheduleNotifications = useMemo(
    () => notifications.filter((n) => n.category === 'schedule_alert' && !n.isRead),
    [notifications]
  );

  const latestUnreadScheduleKey = unreadScheduleNotifications[0]?.key ?? null;

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (firebaseReady && !user) {
      nav.clearAppBadge?.().catch(() => {});
      return;
    }
    if (!isPinUnlocked) {
      return;
    }
    if (unreadNotificationCount > 0) {
      nav.setAppBadge?.(unreadNotificationCount).catch(() => {});
    } else {
      nav.clearAppBadge?.().catch(() => {});
    }
  }, [unreadNotificationCount, isPinUnlocked, firebaseReady, user]);

  useEffect(() => {
    if ((firebaseReady && !user) || !isPinUnlocked || !seenKeysLoaded || !reportsLoaded) {
      return;
    }

    const unreadKeys = notifications.filter((n) => !n.isRead).map((n) => n.key);
    const prevSet = knownUnreadKeysRef.current;
    const sessionChimeKey = `phone_manage_chimed_keys_${user?.uid || 'local'}`;

    const readSessionChimed = (): Set<string> => {
      try {
        const raw = window.sessionStorage.getItem(sessionChimeKey);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
      } catch {
        return new Set();
      }
    };

    const writeSessionChimed = (keys: string[]) => {
      try {
        const merged = Array.from(new Set([...readSessionChimed(), ...keys])).slice(-100);
        window.sessionStorage.setItem(sessionChimeKey, JSON.stringify(merged));
      } catch {
        // ignore storage errors
      }
    };

    if (prevSet === null) {
      knownUnreadKeysRef.current = new Set(unreadKeys);
      const chimedSet = readSessionChimed();
      const unchimedKeys = unreadKeys.filter((k) => !chimedSet.has(k));
      if (unchimedKeys.length > 0 && notificationSoundEnabled) {
        void playNotificationSound().then((played) => {
          if (played) {
            writeSessionChimed(unreadKeys);
          } else {
            pendingChimeRef.current = true;
          }
        });
      }
      return;
    }

    const hasNewUnread = unreadKeys.some((k) => !prevSet.has(k));
    knownUnreadKeysRef.current = new Set(unreadKeys);

    if (hasNewUnread && notificationSoundEnabled) {
      void playNotificationSound().then((played) => {
        if (played) {
          writeSessionChimed(unreadKeys);
        } else {
          pendingChimeRef.current = true;
        }
      });
    }
  }, [user, isPinUnlocked, seenKeysLoaded, reportsLoaded, notifications, notificationSoundEnabled]);

  useEffect(() => {
    if ((firebaseReady && !user) || !isPinUnlocked) return;

    const handleUserGesture = () => {
      void unlockNotificationAudio().then((unlocked) => {
        if (unlocked && pendingChimeRef.current && notificationSoundEnabled) {
          pendingChimeRef.current = false;
          void playNotificationSound().then((played) => {
            if (played) {
              try {
                const unreadKeys = notifications.filter((n) => !n.isRead).map((n) => n.key);
                window.sessionStorage.setItem(
                  `phone_manage_chimed_keys_${user?.uid || 'local'}`,
                  JSON.stringify(unreadKeys.slice(-100))
                );
              } catch {
                // ignore
              }
            }
          });
        }
      });
    };

    window.addEventListener('pointerdown', handleUserGesture, { passive: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUserGesture);
      window.removeEventListener('keydown', handleUserGesture);
    };
  }, [firebaseReady, user, isPinUnlocked, notificationSoundEnabled, notifications]);

  const markKeysAsSeen = (keys: string[]) => {
    if (keys.length === 0) return;
    setSeenNotificationKeys((prev) => {
      const next = Array.from(new Set([...prev, ...keys]));
      if (!(storageService instanceof FirestoreStorageService)) {
        try {
          window.localStorage.setItem(
            'phone_manage_local_seen_notifications_v1',
            JSON.stringify(next.slice(-200))
          );
        } catch {
          // ignore
        }
      }
      return next;
    });
    if (storageService instanceof FirestoreStorageService) {
      storageService.markNotificationsSeen(keys).catch(() => {});
    }
  };

  const handleToggleNotificationSound = () => {
    const next = !notificationSoundEnabled;
    setNotificationSoundEnabled(next);
    setNotificationSoundEnabledState(next);
    if (next) {
      pendingChimeRef.current = false;
      void playNotificationSound();
    }
  };

  const updatePushResetNotice = (
    uid: string | null | undefined,
    notice: PushResetNotice | null
  ) => {
    setPushResetNotice(notice);
    setStoredPushResetNotice(uid, notice);
  };

  const handleSelectNotification = (item: AppNotificationItem) => {
    setIsMobileMenuOpen(false);
    if (item.category === 'push_reset') {
      setIsNotificationOpen(false);
      handleSelectTab('mypage');
      showToast('마이페이지 → 보안 관리에서 백그라운드 푸시 알림을 다시 켜 주세요.');
    } else if (item.category === 'schedule_alert' || item.category === 'push_alert') {
      setSelectedScheduleAlert(item);
    } else if (item.category === 'info_content' && item.contentType) {
      setIsNotificationOpen(false);
      handleSelectTab(item.contentType === 'notice' ? 'notices' : 'guide');
    } else if (item.reportId) {
      setIsNotificationOpen(false);
      setFocusFeedbackId(item.reportId);
      handleSelectTab('feedback');
    } else {
      setIsNotificationOpen(false);
    }

    if (!item.isRead) {
      markKeysAsSeen([item.key]);
    }
  };

  const handleMarkAllNotificationsRead = () => {
    const unreadKeys = notifications.filter((n) => !n.isRead).map((n) => n.key);
    markKeysAsSeen(unreadKeys);
  };

  const handleDeletePushNotification = (item: AppNotificationItem) => {
    if (item.category !== 'push_alert') return;
    const targetId = item.key.startsWith('push_') ? item.key.slice(5) : item.key;
    setPushInboxItems((prev) => {
      const next = prev.filter((record) => record.id !== targetId);
      saveLocalPushInbox(userUid, next);
      return next;
    });
    setSelectedScheduleAlert(null);
    showToast('알림이 삭제되었습니다.');
  };

  const handleOpenLineFromScheduleAlert = (item: AppNotificationItem) => {
    setSelectedScheduleAlert(null);
    setIsNotificationOpen(false);
    if (!item.lineId || !item.lineType) return;
    const nonce = Date.now();
    if (item.lineType === 'carrier') {
      handleSelectTab('carrier');
      setFocusCarrierDetail({ lineId: item.lineId, nonce });
    } else {
      handleSelectTab('mvno');
      setFocusMvnoDetail({ lineId: item.lineId, nonce });
    }
  };

  useEffect(() => {
    setAutoPinLockEnabled(loadLocalAutoPinLockEnabled(userUid));
  }, [userUid]);

  useEffect(() => {
    let cancelled = false;
    setBiometricEnabled(hasBiometricCredential(userUid));
    setCanBiometricUnlock(false);
    setAutoPromptBiometric(false);
    void isBiometricSupported().then((supported) => {
      if (!cancelled) {
        setBiometricSupported(supported);
        if (!supported) {
          setBiometricEnabled(false);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userUid]);

  useEffect(() => {
    let cancelled = false;
    setPushEnabled(getLocalPushEnabled(userUid));
    setPushResetNotice(getStoredPushResetNotice(userUid));
    setPushStatusHint(null);

    const androidDevice = isAndroidDevice();
    if (androidDevice) {
      setPushSupported(true);
    }

    if (isIosDevice() && !isStandalonePwa()) {
      setPushSupported(false);
      setPushStatusHint(
        "iPhone에서는 Safari 공유 메뉴 → '홈 화면에 추가' 앱에서만 푸시 알림을 사용할 수 있습니다."
      );
      return;
    }

    if (!androidDevice && isInAppBrowser()) {
      setPushSupported(false);
      setPushStatusHint(
        '카카오톡/네이버 등 인앱 브라우저에서는 푸시 알림을 사용할 수 없습니다. Chrome 브라우저에서 열어 주세요.'
      );
      return;
    }

    if (!getPushVapidKey()) {
      setPushSupported(false);
      setPushStatusHint('웹 푸시 VAPID 키가 아직 설정되지 않았습니다.');
      return;
    }

    const syncPermissionState = () => {
      if (cancelled || typeof Notification === 'undefined') return;
      if (androidDevice) {
        setPushStatusHint(null);
        if (
          getLocalPushEnabled(userUid) &&
          Notification.permission === 'granted' &&
          userUid &&
          storageService instanceof FirestoreStorageService
        ) {
          void registerDeviceFcmToken({ requestPermission: false }).then((res) => {
            if (!cancelled && res.status === 'success') {
              setStoredPushToken(userUid, res.token);
              void storageService.savePushToken(res.token).catch(() => {});
            }
          });
        }
        return;
      }

      if (Notification.permission === 'denied') {
        if (userUid && getLocalPushEnabled(userUid)) {
          updatePushResetNotice(userUid, {
            reason:
              '브라우저 사이트 알림 권한이 차단되어 푸시 알림을 받을 수 없습니다. 알림 허용 후 다시 켜 주세요.',
            detectedAt: new Date().toISOString(),
          });
        }
        setPushEnabled(false);
        if (userUid) setLocalPushEnabled(userUid, false);
        setPushStatusHint(
          '브라우저 사이트 알림 권한이 차단되어 있습니다. Chrome 주소창 설정(사이트 설정 → 알림)에서 허용해 주세요.'
        );
      } else if (Notification.permission === 'granted') {
        setPushStatusHint((prev) =>
          prev && (prev.includes('권한') || prev.includes('지연') || prev.includes('팝업'))
            ? null
            : prev
        );
      }
    };

    void isWebPushSupported().then((supported) => {
      if (cancelled) return;
      setPushSupported(androidDevice ? true : supported);
      if (!androidDevice && !supported) {
        setPushStatusHint('이 기기 또는 브라우저에서는 웹 푸시 알림을 지원하지 않습니다.');
      } else {
        syncPermissionState();
      }
    });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncPermissionState();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [userUid]);

  useEffect(() => {
    if (!userUid) {
      setPushInboxItems([]);
      return;
    }

    const appendIncoming = (incoming: PushInboxRecord[]) => {
      if (incoming.length === 0) return;
      setPushInboxItems((prev) => {
        const next = mergePushInboxRecords(prev, incoming);
        saveLocalPushInbox(userUid, next);
        return next;
      });
    };

    setPushInboxItems(loadLocalPushInbox(userUid));

    const drainSwInbox = () => {
      void consumeSwPushInbox().then((items) => {
        appendIncoming(items);
      });
    };

    drainSwInbox();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        drainSwInbox();
        const now = Date.now();
        if (now - lastPushAuditTriggerAtRef.current >= 5 * 60_000) {
          lastPushAuditTriggerAtRef.current = now;
          setPushAuditNonce((prev) => prev + 1);
        }
      }
    };

    const handleSwMessage = (event: MessageEvent) => {
      const msg = event.data as
        | { type?: string; payload?: Partial<PushInboxRecord> }
        | undefined;
      if (!msg?.type || !msg.payload) return;
      const record: PushInboxRecord = {
        id: msg.payload.id || `push_${Date.now()}`,
        title: msg.payload.title || '회선 매니저 · 푸시 알림',
        body: msg.payload.body || '',
        date: msg.payload.date || '',
        count: typeof msg.payload.count === 'number' ? msg.payload.count : undefined,
        isTest: Boolean(msg.payload.isTest),
        timestamp: msg.payload.timestamp || new Date().toISOString(),
      };
      if (msg.type === 'PUSH_RECEIVED') {
        appendIncoming([record]);
        drainSwInbox();
      } else if (msg.type === 'OPEN_PUSH_NOTIFICATION') {
        appendIncoming([record]);
        setPendingOpenPush(record);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [userUid]);

  useEffect(() => {
    if (!pendingOpenPush || !isLoaded || !isPinUnlocked) return;
    if (firebaseReady && !user) return;

    const target = pendingOpenPush;
    setPendingOpenPush(null);

    if (userUid) {
      setPushInboxItems((prev) => {
        const next = mergePushInboxRecords(prev, [target]);
        saveLocalPushInbox(userUid, next);
        return next;
      });
      void consumeSwPushInbox();
    }

    setIsNotificationOpen(true);

    if (!target.isTest && target.date) {
      const matchingScheduleAlerts = notifications.filter(
        (n) => n.category === 'schedule_alert' && n.scheduleDate === target.date
      );
      if (matchingScheduleAlerts.length === 1) {
        const item = matchingScheduleAlerts[0];
        setSelectedScheduleAlert(item);
        if (!item.isRead) markKeysAsSeen([item.key]);
        return;
      }
      if (matchingScheduleAlerts.length > 1) {
        return;
      }
    }

    const pushItem: AppNotificationItem =
      notifications.find((n) => n.key === `push_${target.id}`) || {
        key: `push_${target.id}`,
        scheduleDate: target.date || target.timestamp.slice(0, 10),
        alertTime: formatPushTimeHHMM(target.timestamp),
        category: 'push_alert',
        badgeLabel: target.isTest ? '테스트 푸시' : '푸시 알림',
        title: target.title,
        content: target.body,
        timestamp: target.timestamp,
        isRead: false,
      };
    setSelectedScheduleAlert(pushItem);
    markKeysAsSeen([pushItem.key]);
  }, [pendingOpenPush, isLoaded, isPinUnlocked, firebaseReady, user, userUid, notifications]);

  useEffect(() => {
    if (!isPinUnlocked || !userUid || !(storageService instanceof FirestoreStorageService)) {
      return;
    }
    let unsubscribe = () => {};
    void subscribeForegroundFcmMessages((payload) => {
      setScheduleClockTick(Date.now());
      const fgRecord: PushInboxRecord = {
        id: payload.data?.tag || `fg_${Date.now()}`,
        title: payload.title || '회선 매니저 · 푸시 알림',
        body: payload.body || '',
        date: payload.data?.date || '',
        count: payload.data?.count ? Number(payload.data.count) : undefined,
        isTest: payload.data?.test === 'true',
        timestamp: new Date().toISOString(),
      };
      if (fgRecord.body) {
        setPushInboxItems((prev) => {
          const next = mergePushInboxRecords(prev, [fgRecord]);
          saveLocalPushInbox(userUid, next);
          return next;
        });
      }
      if (notificationSoundEnabled) {
        void playNotificationSound();
      }
      if (payload.body) {
        showToast(payload.title ? `${payload.title}: ${payload.body}` : payload.body);
      }
    }).then((fn) => {
      unsubscribe = fn;
    });
    return () => {
      unsubscribe();
    };
  }, [isPinUnlocked, userUid, storageService]);

  useEffect(() => {
    if (
      !isLoaded ||
      !isPinUnlocked ||
      !userUid ||
      !(storageService instanceof FirestoreStorageService)
    ) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          if (pushEnabled) {
            const shouldAuditToken = Date.now() >= skipPushAuditUntilRef.current;
            const storedToken = getStoredPushToken(userUid);
            const tokenStatus = shouldAuditToken
              ? await storageService.checkPushTokenStatus(storedToken)
              : { verified: false, tokenCount: 0, hasStoredToken: true };

            if (cancelled) return;

            const hasServerToken = Boolean(storedToken && tokenStatus.hasStoredToken);
            const hasBrowserPermission = isAndroidDevice()
              ? typeof Notification === 'undefined' || Notification.permission !== 'denied'
              : typeof Notification !== 'undefined' && Notification.permission === 'granted';

            if (
              tokenStatus.verified &&
              (!hasServerToken || !hasBrowserPermission || tokenStatus.tokenCount === 0)
            ) {
              let recovered = false;
              if (
                typeof Notification !== 'undefined' &&
                Notification.permission === 'granted'
              ) {
                const res = await registerDeviceFcmToken({ requestPermission: false });
                if (!cancelled && res.status === 'success') {
                  setStoredPushToken(userUid, res.token);
                  await storageService.savePushToken(res.token);
                  updatePushResetNotice(userUid, null);
                  recovered = true;
                }
              }

              if (!recovered && !cancelled) {
                const reason =
                  typeof Notification !== 'undefined' && Notification.permission === 'denied'
                    ? '브라우저 또는 기기의 알림 권한이 차단되어 푸시 알림을 받을 수 없습니다. 알림 허용 후 다시 켜 주세요.'
                    : storedToken && !tokenStatus.hasStoredToken
                      ? '이 기기의 푸시 토큰이 서버에서 삭제되었거나 만료되었습니다. 푸시 알림을 다시 설정해 주세요.'
                      : '이 기기에 등록된 유효한 푸시 토큰이 없습니다. 푸시 알림을 다시 설정해 주세요.';

                setStoredPushToken(userUid, null);
                setLocalPushEnabled(userUid, false);
                setPushEnabled(false);
                updatePushResetNotice(userUid, {
                  reason,
                  detectedAt: new Date().toISOString(),
                });
                await storageService.syncMemberFeatureStatus({
                  biometricEnabled: hasBiometricCredential(userUid),
                  pushEnabled: tokenStatus.tokenCount > 0,
                  pushTokenCount: tokenStatus.tokenCount,
                });
                if (tokenStatus.tokenCount === 0) {
                  await storageService.syncScheduledPushAlerts({}, false);
                } else {
                  const dateMap = buildPushScheduleDateMap({ carrierLines, mvnoLines });
                  await storageService.syncScheduledPushAlerts(dateMap, true);
                }
                showToast('푸시 토큰이 삭제·만료되어 알림 재설정이 필요합니다.');
                return;
              }
            } else if (
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              const res = await registerDeviceFcmToken({ requestPermission: false });
              if (!cancelled && res.status === 'success') {
                setStoredPushToken(userUid, res.token);
                await storageService.savePushToken(res.token);
              }
            }

            if (pushResetNotice && (!tokenStatus.verified || hasServerToken)) {
              updatePushResetNotice(userUid, null);
            }

            const dateMap = buildPushScheduleDateMap({ carrierLines, mvnoLines });
            if (!cancelled) {
              await storageService.syncScheduledPushAlerts(dateMap, true);
            }
          } else {
            const remainingTokens = await storageService.getPushTokenCount();
            if (!cancelled) {
              await storageService.syncMemberFeatureStatus({
                biometricEnabled: hasBiometricCredential(userUid),
                pushEnabled: remainingTokens > 0,
                pushTokenCount: remainingTokens,
              });
            }
            if (!cancelled && remainingTokens === 0) {
              await storageService.syncScheduledPushAlerts({}, false);
            } else if (!cancelled && remainingTokens > 0) {
              const dateMap = buildPushScheduleDateMap({ carrierLines, mvnoLines });
              await storageService.syncScheduledPushAlerts(dateMap, true);
            }
          }
          if (!cancelled && pushEnabled) {
            const tokenCount = await storageService.getPushTokenCount();
            await storageService.syncMemberFeatureStatus({
              biometricEnabled: hasBiometricCredential(userUid),
              pushEnabled: tokenCount > 0 || isAndroidDevice(),
              pushTokenCount: tokenCount,
            });
          }
        } catch (err) {
          console.warn('Failed to sync scheduled push alerts:', err);
        }
      })();
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isLoaded,
    isPinUnlocked,
    userUid,
    storageService,
    pushEnabled,
    biometricEnabled,
    carrierLines,
    mvnoLines,
    pushAuditNonce,
  ]);

  useEffect(() => {
    if (
      !isLoaded ||
      !user ||
      !isPinUnlocked ||
      !autoPinLockEnabled ||
      !(storageService instanceof FirestoreStorageService)
    ) {
      return;
    }

    const now = Date.now();
    lastActivityRef.current = now;
    lastActivitySyncRef.current = now;
    touchSessionActivity(user.uid, now);

    let locked = false;
    const lockForInactivity = () => {
      if (locked) return;
      locked = true;
      const canBio =
        biometricSupported &&
        biometricEnabled &&
        hasBiometricCredential(user.uid) &&
        storageService.lockMemoryForBiometric();
      if (!canBio) {
        storageService.lockSession();
      }
      setCarrierLines([]);
      setMvnoLines([]);
      setMemberCount(undefined);
      setMemberWithLineCount(undefined);
      setIsMobileMenuOpen(false);
      setIsChangePinModalOpen(false);
      setIsNotificationOpen(false);
      setPinUnlockNotice(null);
      setCanBiometricUnlock(Boolean(canBio));
      setAutoPromptBiometric(Boolean(canBio));
      if (canBio) {
        setIsCheckingBiometricVersion(true);
        void storageService
          .fetchServerPinVersion()
          .then((serverVer) => {
            if (serverVer === null) return;
            const localBioVer = getStoredBiometricPinVersion(user.uid);
            if (isBiometricPinVersionMismatch(serverVer, localBioVer)) {
              storageService.lockSession();
              clearBiometricCredential(user.uid);
              setPendingBiometricReregister(user.uid, true);
              setBiometricEnabled(false);
              setCanBiometricUnlock(false);
              setAutoPromptBiometric(false);
              setPinUnlockNotice(
                '다른 기기에서 PIN 번호가 변경되었습니다. 새 PIN 번호로 잠금을 해제한 뒤 Face ID/지문을 다시 등록해 주세요.'
              );
            }
          })
          .finally(() => {
            setIsCheckingBiometricVersion(false);
          });
      }
      setPinGate('unlock');
      showToast(
        canBio
          ? '10분 동안 활동이 없어 잠겼습니다. 생체 인증 또는 PIN으로 해제하세요.'
          : '10분 동안 활동이 없어 보안 PIN으로 자동 잠금되었습니다.'
      );
    };

    const markActivity = () => {
      const ts = Date.now();
      if (
        ts - lastActivityRef.current >= PIN_IDLE_TIMEOUT_MS ||
        isSessionActivityExpired(user.uid)
      ) {
        lockForInactivity();
        return;
      }
      lastActivityRef.current = ts;
      if (ts - lastActivitySyncRef.current >= 3000) {
        lastActivitySyncRef.current = ts;
        touchSessionActivity(user.uid, ts);
      }
    };

    const checkIdle = () => {
      if (
        Date.now() - lastActivityRef.current >= PIN_IDLE_TIMEOUT_MS ||
        isSessionActivityExpired(user.uid)
      ) {
        lockForInactivity();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') {
        if (Date.now() - lastActivityRef.current < PIN_IDLE_TIMEOUT_MS) {
          touchSessionActivity(user.uid, lastActivityRef.current);
        }
        return;
      }
      checkIdle();
    };

    const handlePageHide = () => {
      if (Date.now() - lastActivityRef.current < PIN_IDLE_TIMEOUT_MS) {
        touchSessionActivity(user.uid, lastActivityRef.current);
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'wheel',
    ];
    for (const evt of events) {
      window.addEventListener(evt, markActivity, { passive: true });
    }
    window.addEventListener('scroll', markActivity, { passive: true, capture: true });
    window.addEventListener('focus', checkIdle);
    window.addEventListener('pageshow', checkIdle);
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const intervalId = window.setInterval(checkIdle, 5000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, markActivity);
      }
      window.removeEventListener('scroll', markActivity, { capture: true });
      window.removeEventListener('focus', checkIdle);
      window.removeEventListener('pageshow', checkIdle);
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [
    isLoaded,
    user,
    isPinUnlocked,
    autoPinLockEnabled,
    biometricSupported,
    biometricEnabled,
    storageService,
  ]);

  const handleToggleAutoPinLock = async (pin?: string) => {
    const next = !autoPinLockEnabled;
    if (!next) {
      if (!(storageService instanceof FirestoreStorageService)) {
        throw new Error('보안 PIN 확인이 불가능한 상태입니다.');
      }
      try {
        await storageService.verifyCurrentPin(pin || '');
      } catch (err) {
        if (handleStorageError(err)) return;
        throw err;
      }
    }

    setAutoPinLockEnabled(next);
    saveLocalAutoPinLockEnabled(user?.uid, next);
    if (next && user?.uid) {
      const now = Date.now();
      lastActivityRef.current = now;
      lastActivitySyncRef.current = now;
      touchSessionActivity(user.uid, now);
    }
    showToast(
      next
        ? '10분 동안 미사용 시 자동 PIN 잠금이 활성화되었습니다.'
        : '자동 PIN 잠금이 꺼졌습니다. (수동 잠금은 계속 사용 가능합니다.)'
    );
  };

  const handleToggleBiometric = async (pin?: string) => {
    if (!user?.uid || biometricToggling) return;
    if (!biometricSupported) {
      showToast('이 기기 또는 브라우저에서는 플랫폼 생체 인증을 지원하지 않습니다.');
      return;
    }

    if (biometricEnabled) {
      if (!(storageService instanceof FirestoreStorageService)) {
        throw new Error('보안 PIN 확인이 불가능한 상태입니다.');
      }
      try {
        await storageService.verifyCurrentPin(pin || '');
      } catch (err) {
        if (handleStorageError(err)) return;
        throw err;
      }
      clearBiometricCredential(user.uid);
      setBiometricEnabled(false);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      await storageService.syncMemberFeatureStatus({ biometricEnabled: false });
      showToast('생체 인증 잠금 해제가 해제되었습니다.');
      return;
    }

    setBiometricToggling(true);
    isBiometricCeremonyRef.current = true;
    try {
      const currentPinVersion =
        storageService instanceof FirestoreStorageService
          ? storageService.getCurrentPinVersion() ??
            (await storageService.fetchServerPinVersion())
          : null;
      const result = await registerBiometric({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        pinVersion: currentPinVersion,
      });
      if (result.status === 'success') {
        setBiometricEnabled(true);
        if (storageService instanceof FirestoreStorageService) {
          await storageService.syncMemberFeatureStatus({ biometricEnabled: true });
        }
        showToast('생체 인증 잠금 해제가 활성화되었습니다.');
      } else {
        setBiometricEnabled(false);
        if (result.message) {
          showToast(result.message);
        }
      }
    } finally {
      setBiometricToggling(false);
      window.setTimeout(() => {
        isBiometricCeremonyRef.current = false;
      }, 300);
    }
  };

  const refreshPushDevices = async () => {
    if (!user?.uid || !isPinUnlocked || !(storageService instanceof FirestoreStorageService)) {
      setPushDevices([]);
      return;
    }
    setPushDevicesLoading(true);
    try {
      const storedToken = getStoredPushToken(user.uid);
      const list = await storageService.getPushDevices(storedToken);
      setPushDevices(list);
    } catch (err) {
      console.warn('Failed to load push devices:', err);
      showToast('푸시 등록 기기 목록을 불러오지 못했습니다.');
    } finally {
      setPushDevicesLoading(false);
    }
  };

  useEffect(() => {
    if (
      activeTab !== 'mypage' ||
      !isPinUnlocked ||
      !userUid ||
      !(storageService instanceof FirestoreStorageService)
    ) {
      return;
    }
    void refreshPushDevices();
  }, [activeTab, isPinUnlocked, userUid, storageService, pushEnabled]);

  const handleDeletePushDevice = async (device: PushDeviceEntry) => {
    if (
      !user?.uid ||
      deletingPushDeviceId ||
      !(storageService instanceof FirestoreStorageService)
    ) {
      return;
    }
    const confirmMsg = device.isCurrentDevice
      ? '현재 기기의 푸시 알림 등록을 삭제하시겠습니까? 삭제하면 이 기기에서 푸시 알림이 꺼집니다.'
      : `'${device.deviceLabel}' (ID: ${device.id.slice(0, 8)}) 기기를 푸시 알림 목록에서 삭제하시겠습니까?`;
    if (!window.confirm(confirmMsg)) {
      return;
    }

    setDeletingPushDeviceId(device.id);
    try {
      if (device.isCurrentDevice) {
        await unregisterDeviceFcmToken().catch(() => {});
        setStoredPushToken(user.uid, null);
        setLocalPushEnabled(user.uid, false);
        setPushEnabled(false);
        setPushStatusHint(null);
        updatePushResetNotice(user.uid, null);
      }
      const remaining = await storageService.removePushTokenById(device.id);
      if (remaining === 0) {
        await storageService.syncScheduledPushAlerts({}, false).catch(() => {});
      }
      setPushDevices((prev) => prev.filter((item) => item.id !== device.id));
      showToast(
        device.isCurrentDevice
          ? '현재 기기 푸시 등록이 삭제되었습니다.'
          : '선택한 기기가 푸시 알림 목록에서 삭제되었습니다.'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : '푸시 기기 삭제 중 오류가 발생했습니다.'
      );
    } finally {
      setDeletingPushDeviceId(null);
    }
  };

  const handleTogglePushNotifications = async () => {
    if (!user?.uid || pushToggling || !(storageService instanceof FirestoreStorageService)) {
      return;
    }

    if (pushEnabled) {
      setPushToggling(true);
      try {
        const storedToken = getStoredPushToken(user.uid);
        await unregisterDeviceFcmToken().catch(() => {});
        if (storedToken) {
          await storageService.removePushToken(storedToken).catch(() => {});
        }
        setStoredPushToken(user.uid, null);
        setLocalPushEnabled(user.uid, false);
        setPushEnabled(false);
        setPushStatusHint(null);
        updatePushResetNotice(user.uid, null);
        const remaining = await storageService.getPushTokenCount();
        await storageService.syncMemberFeatureStatus({
          pushEnabled: remaining > 0,
          pushTokenCount: remaining,
        });
        if (remaining === 0) {
          await storageService.syncScheduledPushAlerts({}, false);
        }
        showToast('백그라운드 푸시 알림이 해제되었습니다.');
      } catch (err) {
        setLocalPushEnabled(user.uid, false);
        setPushEnabled(false);
        setPushStatusHint(null);
        showToast(
          err instanceof Error ? err.message : '푸시 알림 해제 중 오류가 발생했습니다.'
        );
      } finally {
        setPushToggling(false);
      }
      return;
    }

    setPushToggling(true);
    try {
      const androidDevice = isAndroidDevice();
      const reg = await registerDeviceFcmToken({
        requestPermission: true,
        permissionTimeoutMs: androidDevice ? 4000 : 10000,
      });

      if (reg.status !== 'success') {
        if (androidDevice) {
          skipPushAuditUntilRef.current = Date.now() + 60_000;
          setLocalPushEnabled(user.uid, true);
          setPushEnabled(true);
          setPushStatusHint(null);
          updatePushResetNotice(user.uid, null);
          const dateMap = buildPushScheduleDateMap({ carrierLines, mvnoLines });
          await storageService.syncScheduledPushAlerts(dateMap, true).catch(() => {});
          const tokenCount = await storageService.getPushTokenCount();
          await storageService.syncMemberFeatureStatus({
            pushEnabled: true,
            pushTokenCount: tokenCount,
          });
          showToast('백그라운드 푸시 알림이 켜졌습니다.');
          return;
        }
        setPushStatusHint(reg.message);
        showToast(reg.message);
        return;
      }

      await storageService.savePushToken(reg.token);
      setStoredPushToken(user.uid, reg.token);
      setLocalPushEnabled(user.uid, true);
      setPushEnabled(true);
      setPushStatusHint(null);
      updatePushResetNotice(user.uid, null);
      const dateMap = buildPushScheduleDateMap({ carrierLines, mvnoLines });
      await storageService.syncScheduledPushAlerts(dateMap, true);
      showToast('백그라운드 푸시 알림이 등록되었습니다.');
    } catch (err) {
      if (isAndroidDevice()) {
        skipPushAuditUntilRef.current = Date.now() + 60_000;
        setLocalPushEnabled(user.uid, true);
        setPushEnabled(true);
        setPushStatusHint(null);
        updatePushResetNotice(user.uid, null);
        showToast('백그라운드 푸시 알림이 켜졌습니다.');
      } else {
        showToast(
          err instanceof Error ? err.message : '푸시 알림 등록 중 오류가 발생했습니다.'
        );
      }
    } finally {
      setPushToggling(false);
    }
  };

  const handleResetPushFromBanner = async () => {
    if (isAndroidDevice()) {
      handleSelectTab('mypage');
      return;
    }
    await handleTogglePushNotifications();
    if (user?.uid && !getLocalPushEnabled(user.uid)) {
      handleSelectTab('mypage');
    }
  };

  useEffect(() => {
    if (user && isPinUnlocked && storageService instanceof FirestoreStorageService) {
      const now = Date.now();
      lastActivityRef.current = now;
      lastActivitySyncRef.current = now;
      touchSessionActivity(user.uid, now);
    }
  }, [activeTab, user, isPinUnlocked, storageService]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  const handleGoogleSignInClick = async () => {
    clearAuthError();
    if (!firebaseReady) {
      setIsConfigModalOpen(true);
      return;
    }
    const ok = await signInWithGoogle();
    if (ok) {
      showToast('Google 계정에 로그인되었습니다.');
    }
  };

  const handleSignOutClick = async () => {
    if (storageService instanceof FirestoreStorageService) {
      storageService.lockSession();
    } else {
      clearSessionCryptoKey(user?.uid);
    }
    setCarrierLines([]);
    setMvnoLines([]);
    setCanBiometricUnlock(false);
    setAutoPromptBiometric(false);
    setPinGate('none');
    clearAllUiState();
    clearNavigationHistory();
    setActiveTab('dashboard');
    setIsMobileMenuOpen(false);
    setIsChangePinModalOpen(false);
    setIsNotificationOpen(false);
    setPendingBackupRestore(null);
    setPinUnlockNotice(null);
    setIsBiometricReregisterModalOpen(false);
    setSelectedScheduleAlert(null);
    setFocusCarrierDetail(null);
    setFocusMvnoDetail(null);
    setBannerDismissedForKey(null);
    setStorageLoadError(null);
    await signOutUser();
    showToast('로그아웃되었습니다.');
  };

  useEffect(() => {
    if (
      !user ||
      pinGate !== 'unlock' ||
      !canBiometricUnlock ||
      !(storageService instanceof FirestoreStorageService)
    ) {
      return;
    }

    let cancelled = false;
    const validatePinVersion = async () => {
      setIsCheckingBiometricVersion(true);
      try {
        const serverVer = await storageService.fetchServerPinVersion();
        if (cancelled || serverVer === null) return;
        const localBioVer = getStoredBiometricPinVersion(user.uid);
        if (isBiometricPinVersionMismatch(serverVer, localBioVer)) {
          storageService.lockSession();
          clearBiometricCredential(user.uid);
          setPendingBiometricReregister(user.uid, true);
          setBiometricEnabled(false);
          setCanBiometricUnlock(false);
          setAutoPromptBiometric(false);
          setPinUnlockNotice(
            '다른 기기에서 PIN 번호가 변경되었습니다. 새 PIN 번호로 잠금을 해제한 뒤 Face ID/지문을 다시 등록해 주세요.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsCheckingBiometricVersion(false);
        }
      }
    };

    void validatePinVersion();

    const handleResumeCheck = () => {
      if (document.visibilityState === 'visible') {
        void validatePinVersion();
      }
    };
    window.addEventListener('focus', handleResumeCheck);
    document.addEventListener('visibilitychange', handleResumeCheck);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleResumeCheck);
      document.removeEventListener('visibilitychange', handleResumeCheck);
    };
  }, [user, pinGate, canBiometricUnlock, storageService]);

  const handleLockSession = () => {
    if (!(storageService instanceof FirestoreStorageService)) return;
    if (
      biometricSupported &&
      biometricEnabled &&
      hasBiometricCredential(user?.uid) &&
      storageService.lockMemoryForBiometric()
    ) {
      setCarrierLines([]);
      setMvnoLines([]);
      setCanBiometricUnlock(true);
      setAutoPromptBiometric(false);
      setIsCheckingBiometricVersion(true);
      setPinUnlockNotice(null);
      setPinGate('unlock');
      setIsMobileMenuOpen(false);
      setIsChangePinModalOpen(false);
      setIsNotificationOpen(false);
      setPendingBackupRestore(null);
      setSelectedScheduleAlert(null);
      showToast('잠금 상태입니다. 생체 인증 또는 PIN으로 해제하세요.');
      return;
    }
    storageService.lockSession();
    setCarrierLines([]);
    setMvnoLines([]);
    setCanBiometricUnlock(false);
    setAutoPromptBiometric(false);
    setPinUnlockNotice(null);
    setPinGate('unlock');
    setIsMobileMenuOpen(false);
    setIsChangePinModalOpen(false);
    setIsNotificationOpen(false);
    setPendingBackupRestore(null);
    setSelectedScheduleAlert(null);
    showToast('6자리 보안 PIN으로 잠겼습니다.');
  };

  const clearLocalPushState = (uid?: string | null) => {
    void unregisterDeviceFcmToken().catch(() => {});
    if (uid) {
      setLocalPushEnabled(uid, false);
      setStoredPushToken(uid, null);
      saveLocalPushInbox(uid, []);
    }
    setPushInboxItems([]);
    setPushEnabled(false);
    setPushStatusHint(null);
  };

  const handleWithdrawAccount = async (pin: string) => {
    if (!user || isAdmin || !(storageService instanceof FirestoreStorageService)) {
      throw new Error('회원탈퇴를 진행할 수 있는 계정이 아닙니다.');
    }

    try {
      setPinSubmitting(true);
      await storageService.verifyCurrentPin(pin);
      prepareAccountDeletion();
      await storageService.deleteOwnAccountData();
      clearSessionCryptoKey(user.uid);
      clearBiometricCredential(user.uid);
      clearLocalPushState(user.uid);
      setBiometricEnabled(false);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      saveLocalAutoPinLockEnabled(user.uid, false);
      clearAllUiState();
      clearNavigationHistory();
      await finishAccountDeletion();
      setCarrierLines([]);
      setMvnoLines([]);
      setPinGate('none');
      setActiveTab('dashboard');
      setIsMobileMenuOpen(false);
      setPendingBackupRestore(null);
    } catch (err) {
      cancelAccountDeletion();
      if (handleStorageError(err)) {
        return;
      }
      throw err;
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleSetupPin = async (pin: string) => {
    if (!(storageService instanceof FirestoreStorageService)) return;
    setPinSubmitting(true);
    try {
      const result = await storageService.setupPin(pin);
      const pendingVersion = pendingPinUpdateVersionRef.current;
      if (pendingVersion && pendingVersion !== APP_VERSION) {
        const reloaded = await reloadWithCacheBust(pendingVersion);
        if (reloaded) return;
      }
      setCarrierLines(result.carrierLines);
      setMvnoLines(result.mvnoLines);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setActiveTab('dashboard');
      activeTabRef.current = 'dashboard';
      saveActiveTab('dashboard');
      setPinGate('none');
      if (result.migratedFromLocal) {
        showToast(
          `회원가입 및 로컬 회선(일반 ${result.migratedFromLocal.carrierCount}건, 쌀먹 ${result.migratedFromLocal.mvnoCount}건) 암호화 저장이 완료되었습니다.`
        );
      } else {
        showToast('6자리 보안 PIN 설정 및 회원가입이 완료되었습니다.');
      }
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleUnlockPin = async (pin: string) => {
    if (!(storageService instanceof FirestoreStorageService)) return;
    setPinSubmitting(true);
    try {
      const result = await storageService.unlockWithPin(pin);
      const pendingVersion = pendingPinUpdateVersionRef.current;
      if (pendingVersion && pendingVersion !== APP_VERSION) {
        const reloaded = await reloadWithCacheBust(pendingVersion);
        if (reloaded) return;
      }
      if (user?.uid && hasBiometricCredential(user.uid)) {
        if (!getStoredBiometricPinVersion(user.uid) && result.pinVersion !== undefined) {
          saveBiometricPinVersion(user.uid, result.pinVersion);
        }
        setPendingBiometricReregister(user.uid, false);
      } else if (
        user?.uid &&
        hasPendingBiometricReregister(user.uid) &&
        biometricSupported
      ) {
        setIsBiometricReregisterModalOpen(true);
      }
      setPinUnlockNotice(null);
      setCarrierLines(result.carrierLines);
      setMvnoLines(result.mvnoLines);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setPinGate('none');
      if (result.migratedFromLocal) {
        showToast(
          `기존 로컬 회선(일반 ${result.migratedFromLocal.carrierCount}건, 쌀먹 ${result.migratedFromLocal.mvnoCount}건)이 암호화되어 ${
            user?.email || PRIMARY_ACCOUNT_EMAIL
          } 계정에 연동되었습니다.`
        );
      }
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleBiometricUnlock = async () => {
    if (!(storageService instanceof FirestoreStorageService)) return;
    setPinSubmitting(true);
    isBiometricCeremonyRef.current = true;
    try {
      const verifyResult = await verifyBiometric(user?.uid);
      if (verifyResult.status !== 'success') {
        if (verifyResult.status === 'not_registered') {
          setBiometricEnabled(false);
          setCanBiometricUnlock(false);
        }
        throw new Error(verifyResult.message || '생체 인증에 실패했습니다.');
      }

      const result = await storageService.resumeMemoryWithBiometric();
      const pendingVersion = pendingPinUpdateVersionRef.current;
      if (pendingVersion && pendingVersion !== APP_VERSION) {
        const reloaded = await reloadWithCacheBust(pendingVersion);
        if (reloaded) return;
      }
      if (
        user?.uid &&
        hasBiometricCredential(user.uid) &&
        !getStoredBiometricPinVersion(user.uid) &&
        result.pinVersion !== undefined
      ) {
        saveBiometricPinVersion(user.uid, result.pinVersion);
      }
      setPinUnlockNotice(null);
      setCarrierLines(result.carrierLines);
      setMvnoLines(result.mvnoLines);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setPinGate('none');
    } catch (err) {
      if (err instanceof PinSessionStaleError) {
        if (user?.uid) {
          clearBiometricCredential(user.uid);
          setPendingBiometricReregister(user.uid, true);
        }
        setCarrierLines([]);
        setMvnoLines([]);
        setBiometricEnabled(false);
        setCanBiometricUnlock(false);
        setAutoPromptBiometric(false);
        setPinUnlockNotice(
          '다른 기기에서 PIN 번호가 변경되었습니다. 새 PIN 번호로 잠금을 해제한 뒤 Face ID/지문을 다시 등록해 주세요.'
        );
        setPinGate('unlock');
        showToast(err.message);
        return;
      }
      throw err;
    } finally {
      setPinSubmitting(false);
      window.setTimeout(() => {
        isBiometricCeremonyRef.current = false;
      }, 300);
    }
  };

  const handleResetPinData = async () => {
    if (!(storageService instanceof FirestoreStorageService)) return;
    setPinSubmitting(true);
    try {
      await storageService.resetPinAndClearAllData();
      clearBiometricCredential(user?.uid);
      clearLocalPushState(user?.uid);
      setBiometricEnabled(false);
      setCanBiometricUnlock(false);
      setCarrierLines([]);
      setMvnoLines([]);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setPinCounts({ carrier: 0, mvno: 0 });
      setPinGate('setup');
      showToast('기존 데이터가 초기화되었습니다. 새 6자리 PIN을 설정하세요.');
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleChangePin = async (currentPin: string, newPin: string) => {
    if (!(storageService instanceof FirestoreStorageService)) return;
    const newPinVersion = await storageService.changePin(currentPin, newPin);
    if (user?.uid && biometricEnabled && hasBiometricCredential(user.uid)) {
      saveBiometricPinVersion(user.uid, newPinVersion);
      setPendingBiometricReregister(user.uid, false);
    }
    showToast('보안 PIN이 변경되었으며 모든 회선 데이터가 재암호화되었습니다.');
  };

  const handleReregisterBiometricNow = async () => {
    if (!user?.uid || isReregisteringBiometric) return;
    setIsReregisteringBiometric(true);
    isBiometricCeremonyRef.current = true;
    try {
      const currentPinVersion =
        storageService instanceof FirestoreStorageService
          ? storageService.getCurrentPinVersion() ??
            (await storageService.fetchServerPinVersion())
          : null;
      const result = await registerBiometric({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        pinVersion: currentPinVersion,
      });
      if (result.status === 'success') {
        setBiometricEnabled(true);
        setPendingBiometricReregister(user.uid, false);
        setIsBiometricReregisterModalOpen(false);
        showToast('생체 인증(Face ID / 지문)이 새 PIN 기준으로 다시 등록되었습니다.');
      } else if (result.message) {
        showToast(result.message);
      }
    } finally {
      setIsReregisteringBiometric(false);
      window.setTimeout(() => {
        isBiometricCeremonyRef.current = false;
      }, 300);
    }
  };

  const handleDismissBiometricReregister = () => {
    if (user?.uid) {
      setPendingBiometricReregister(user.uid, false);
    }
    setIsBiometricReregisterModalOpen(false);
  };

  const handleStorageError = (err: unknown): boolean => {
    if (err instanceof PinSessionStaleError) {
      if (user?.uid && hasBiometricCredential(user.uid)) {
        clearBiometricCredential(user.uid);
        setPendingBiometricReregister(user.uid, true);
        setBiometricEnabled(false);
        setPinUnlockNotice(
          '다른 기기에서 PIN 번호가 변경되었습니다. 새 PIN 번호로 잠금을 해제한 뒤 Face ID/지문을 다시 등록해 주세요.'
        );
      }
      setCarrierLines([]);
      setMvnoLines([]);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setPinGate('unlock');
      setIsMobileMenuOpen(false);
      setIsChangePinModalOpen(false);
      showToast(err.message);
      return true;
    }
    return false;
  };

  const handleStartNumberPort = (port: PendingNumberPort) => {
    setPendingNumberPort(port);
    if (activeTabRef.current !== port.targetType) {
      handleSelectTab(port.targetType);
    }
  };

  const handleCancelNumberPort = () => {
    setPendingNumberPort(null);
  };

  const handleTerminateNumberPortSource = async (port: PendingNumberPort) => {
    const nowISO = new Date().toISOString();
    if (port.sourceType === 'carrier') {
      const source = carrierLines.find((l) => l.id === port.sourceLineId);
      if (source) {
        const updatedSource = await storageService.saveCarrierLine({
          ...source,
          status: '해지완료',
          terminationDate: port.transferDate,
          updatedAt: nowISO,
        });
        setCarrierLines(updatedSource);
      }
    } else {
      const source = mvnoLines.find((l) => l.id === port.sourceLineId);
      if (source) {
        const updatedSource = await storageService.saveMvnoLine({
          ...source,
          status: '해지완료',
          terminationDate: port.transferDate,
          updatedAt: nowISO,
        });
        setMvnoLines(updatedSource);
      }
    }
  };

  const handleSaveCarrierLine = async (line: CarrierLine) => {
    try {
      const port = pendingNumberPort?.targetType === 'carrier' ? pendingNumberPort : null;
      const updated = await storageService.saveCarrierLine(line);
      setCarrierLines(updated);
      if (port) {
        setPendingNumberPort(null);
        await handleTerminateNumberPortSource(port);
        showToast('기존 회선을 해지완료 처리하고 새 번호이동 회선을 등록했습니다.');
      } else {
        showToast('일반 약정 회선이 저장되었습니다.');
      }
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
      }
    }
  };

  const handleDeleteCarrierLine = async (id: string) => {
    try {
      const updated = await storageService.deleteCarrierLine(id);
      setCarrierLines(updated);
      showToast('일반 약정 회선이 삭제되었습니다.');
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.');
      }
    }
  };

  const handleSaveMvnoLine = async (line: MvnoLine) => {
    try {
      const port = pendingNumberPort?.targetType === 'mvno' ? pendingNumberPort : null;
      const updated = await storageService.saveMvnoLine(line);
      setMvnoLines(updated);
      if (port) {
        setPendingNumberPort(null);
        await handleTerminateNumberPortSource(port);
        showToast('기존 회선을 해지완료 처리하고 새 번호이동 회선을 등록했습니다.');
      } else {
        showToast('쌀먹 회선이 저장되었습니다.');
      }
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
      }
    }
  };

  const handleDeleteMvnoLine = async (id: string) => {
    try {
      const updated = await storageService.deleteMvnoLine(id);
      setMvnoLines(updated);
      showToast('쌀먹 회선이 삭제되었습니다.');
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.');
      }
    }
  };

  const handleToggleMvnoPayback = async (
    line: MvnoLine,
    itemId?: string,
    yearMonth?: string
  ) => {
    const items = getEffectivePaybacks(line);
    let nextItems = items;
    let actionMessage = '';

    if (itemId && yearMonth) {
      let toggledToReceived = false;
      nextItems = items.map((item) => {
        if (item.id !== itemId) return item;
        const set = new Set(item.receivedMonths || []);
        if (set.has(yearMonth)) {
          set.delete(yearMonth);
          toggledToReceived = false;
        } else {
          set.add(yearMonth);
          toggledToReceived = true;
        }
        return { ...item, receivedMonths: Array.from(set).sort() };
      });
      actionMessage = toggledToReceived
        ? `[${line.mvnoName}] ${yearMonth} 페이백 수령 완료 처리되었습니다.`
        : `[${line.mvnoName}] ${yearMonth} 페이백 미수령으로 변경되었습니다.`;
    } else {
      const currentSummary = summarizeMvnoPaybacks(line);
      const markAll = !currentSummary.allReceived;
      nextItems = items.map((item) => ({
        ...item,
        receivedMonths: markAll ? getPaybackMonths(item, line) : [],
      }));
      actionMessage = markAll
        ? `[${line.mvnoName}] 페이백 전체 수령 완료 처리되었습니다.`
        : `[${line.mvnoName}] 페이백 미수령 상태로 변경되었습니다.`;
    }

    const candidate: MvnoLine = {
      ...line,
      paybacks: nextItems,
      updatedAt: new Date().toISOString(),
    };
    const nextSummary = summarizeMvnoPaybacks(candidate);
    const nextReceived = nextSummary.allReceived;
    const nextStatus =
      nextReceived && (line.status === '유지중' || line.status === '지급대기')
        ? '지급완료'
        : !nextReceived && line.status === '지급완료'
          ? '지급대기'
          : line.status;

    try {
      const updated = await storageService.saveMvnoLine({
        ...candidate,
        paybackAmount: nextSummary.totalPaybackAmount,
        paybackExpectedMonth: nextSummary.earliestMonth || line.paybackExpectedMonth,
        isPaybackReceived: nextReceived,
        status: nextStatus,
      });
      setMvnoLines(updated);
      showToast(actionMessage);
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '처리 중 오류가 발생했습니다.');
      }
    }
  };

  const handleClearAll = async (pin?: string) => {
    if (storageService instanceof FirestoreStorageService) {
      if (!isValidSixDigitPin(pin || '')) {
        throw new Error('숫자 6자리 PIN 번호를 입력해 주세요.');
      }
      try {
        await storageService.verifyCurrentPin(pin || '');
      } catch (err) {
        if (handleStorageError(err)) return;
        throw err;
      }
    }

    try {
      const { carrierLines: c, mvnoLines: m } = await storageService.clearAllData();
      setCarrierLines(c);
      setMvnoLines(m);
      showToast('모든 회선 데이터가 삭제되었습니다.');
    } catch (err) {
      if (handleStorageError(err)) return;
      throw err instanceof Error ? err : new Error('삭제 중 오류가 발생했습니다.');
    }
  };

  const handleExportJSON = async (pin: string) => {
    if (!isValidSixDigitPin(pin)) {
      throw new Error('숫자 6자리 PIN 번호를 입력해 주세요.');
    }

    if (storageService instanceof FirestoreStorageService) {
      try {
        await storageService.verifyCurrentPin(pin);
      } catch (err) {
        if (handleStorageError(err)) return;
        throw err;
      }
    }

    try {
      const payload = await storageService.exportBackup();
      const encryptedPayload = await encryptBackupPayload(payload, pin);
      const blob = new Blob([JSON.stringify(encryptedPayload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `phone-manage-backup-${getTodayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('PIN으로 암호화된 JSON 백업 파일을 다운로드했습니다.');
    } catch (err) {
      if (handleStorageError(err)) return;
      throw err instanceof Error ? err : new Error('내보내기 중 오류가 발생했습니다.');
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (isEncryptedBackupPayload(parsed)) {
        setPendingBackupRestore({
          fileName: file.name,
          isEncrypted: true,
          rawPayload: parsed,
        });
        return;
      }
      const legacy = parsed as Partial<BackupPayload> | null;
      if (
        !legacy ||
        !Array.isArray(legacy.carrierLines) ||
        !Array.isArray(legacy.mvnoLines)
      ) {
        throw new Error('올바른 백업 JSON 형식이 아닙니다.');
      }
      setPendingBackupRestore({
        fileName: file.name,
        isEncrypted: false,
        rawPayload: legacy as BackupPayload,
      });
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(
          err instanceof Error ? err.message : 'JSON 파일을 불러오는 데 실패했습니다.'
        );
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestoreBackup = async (
    currentPin: string,
    backupFilePin?: string
  ) => {
    if (!pendingBackupRestore) return;
    if (!isValidSixDigitPin(currentPin)) {
      throw new Error('숫자 6자리 PIN 번호를 입력해 주세요.');
    }

    if (storageService instanceof FirestoreStorageService) {
      try {
        await storageService.verifyCurrentPin(currentPin);
      } catch (err) {
        if (handleStorageError(err)) return;
        throw err;
      }
    }

    let payloadToRestore: BackupPayload;
    if (pendingBackupRestore.isEncrypted) {
      const decryptPin = backupFilePin?.trim() || currentPin;
      if (!isValidSixDigitPin(decryptPin)) {
        throw new Error('백업 파일 복호화용 숫자 6자리 PIN 번호를 입력해 주세요.');
      }
      try {
        payloadToRestore = await decryptBackupPayload<BackupPayload>(
          pendingBackupRestore.rawPayload as EncryptedBackupPayload,
          decryptPin
        );
      } catch {
        if (!backupFilePin && storageService instanceof FirestoreStorageService) {
          throw new Error(
            'SEPARATE_BACKUP_PIN_REQUIRED:현재 계정 PIN은 확인되었으나 백업 파일 암호화에 사용된 PIN과 다릅니다. 백업 당시 사용한 6자리 PIN을 추가로 입력해 주세요.'
          );
        }
        throw new Error(
          '백업 파일 복호화에 실패했습니다. 6자리 PIN 번호가 올바른지 확인해 주세요.'
        );
      }
    } else {
      payloadToRestore = pendingBackupRestore.rawPayload as BackupPayload;
    }

    if (
      !Array.isArray(payloadToRestore.carrierLines) ||
      !Array.isArray(payloadToRestore.mvnoLines)
    ) {
      throw new Error('복호화된 백업 데이터 형식이 올바르지 않습니다.');
    }

    try {
      const { carrierLines: c, mvnoLines: m } =
        await storageService.importBackup(payloadToRestore);
      setCarrierLines(c);
      setMvnoLines(m);
      setPendingBackupRestore(null);
      showToast(`백업 복원 완료 (일반 ${c.length}건, 쌀먹 ${m.length}건)`);
    } catch (err) {
      if (handleStorageError(err)) {
        setPendingBackupRestore(null);
        return;
      }
      throw err instanceof Error ? err : new Error('백업 복원 중 오류가 발생했습니다.');
    }
  };

  const adminBadgeText =
    typeof memberCount === 'number' && typeof memberWithLineCount === 'number'
      ? `${memberCount}명 (${memberWithLineCount}명)`
      : undefined;
  const adminShortBadgeText =
    typeof memberCount === 'number' && typeof memberWithLineCount === 'number'
      ? `${memberCount}(${memberWithLineCount})`
      : undefined;

  const navItems: {
    id: ActiveTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
    shortBadge?: number | string;
    badgeTitle?: string;
  }[] = [
    {
      id: 'dashboard',
      label: '대시보드',
      shortLabel: '대시보드',
      icon: LayoutDashboard,
    },
    {
      id: 'mypage',
      label: '마이페이지',
      shortLabel: '마이페이지',
      icon: UserIcon,
    },
    {
      id: 'carrier',
      label: '회선관리 (약정)',
      shortLabel: '일반회선',
      icon: Smartphone,
      badge: carrierLines.filter((l) => l.status === '유지중').length,
    },
    {
      id: 'mvno',
      label: '쌀먹회선관리',
      shortLabel: '쌀먹회선',
      icon: Coins,
      badge: mvnoLines.filter((l) => l.status !== '해지완료').length,
    },
  ];

  const isGuestMode = firebaseReady && !user;

  const guestNavItems: {
    id: ActiveTab;
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'about', href: '/about', label: '서비스 소개', icon: Info },
    { id: 'guide', href: '/guide', label: '이용가이드', icon: BookOpen },
    { id: 'notices', href: '/notice', label: '공지사항', icon: Bell },
  ];

  const guestLoginCard = isGuestMode ? (
    <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl px-3 py-4 sm:p-5 text-center flex flex-col items-center justify-center shadow-sm">
      <div className="w-full max-w-sm space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto">
          <Phone className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-xl font-bold text-slate-100">
            Google 계정으로 시작하기
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            로그인 후 6자리 PIN을 설정하면 내 회선과 일정 데이터를 안전하게 관리할 수 있습니다.
          </p>
        </div>
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignInClick}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-sm font-semibold bg-white text-gray-900 border border-slate-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            <GoogleLogoIcon className="w-4 h-4" />
            {signingIn ? 'Google 로그인 진행 중...' : 'Google 계정으로 로그인'}
          </button>
          {authError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-left space-y-2">
              <p className="text-xs text-rose-300 leading-relaxed break-words">{authError}</p>
              {canRetryWithRedirect && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogleRedirect()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 disabled:opacity-50 transition-colors"
                >
                  리다이렉트 방식으로 로그인 다시 시도
                </button>
              )}
            </div>
          )}
          <p className="text-[11px] text-slate-500">
            Google 계정별로 데이터가 분리 저장됩니다.
          </p>
        </div>
      </div>
    </div>
  ) : null;

  const toastOverlay = toast ? (
    <div className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 sm:right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium shadow-xl">
      {toast}
    </div>
  ) : null;

  if (!isLoaded || authLoading || !startupUpdateChecked) {
    return (
      <div className="min-h-dvh w-full bg-slate-950 text-slate-100 flex items-center justify-center px-2 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="text-sm text-slate-500">데이터를 불러오는 중입니다...</div>
        {toastOverlay}
      </div>
    );
  }

  if (user && storageLoadError) {
    return (
      <div className="min-h-dvh w-full bg-slate-950 text-slate-100 flex items-center justify-center px-2 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl px-3 py-4 sm:p-5 space-y-4 shadow-xl text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
            <Cloud className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-slate-100">
              회선 정보를 불러오는 중입니다
            </h2>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pt-1">
              {storageLoadError}
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleRetryStorageLoad}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-sm"
            >
              <RotateCcw className="w-4 h-4" />
              지금 다시 불러오기
            </button>
            <button
              type="button"
              onClick={() => void handleSignOutClick()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              로그아웃
            </button>
          </div>
        </div>
        {toastOverlay}
      </div>
    );
  }

  if (user && pinGate !== 'none') {
    return (
      <div className="min-h-dvh w-full bg-slate-950 text-slate-100 flex items-center justify-center px-2 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <PinLockScreen
          mode={pinGate}
          userEmail={user.email || ''}
          existingCarrierCount={pinCounts.carrier}
          existingMvnoCount={pinCounts.mvno}
          isSubmitting={pinSubmitting}
          canBiometricUnlock={canBiometricUnlock}
          autoPromptBiometric={autoPromptBiometric}
          isCheckingBiometric={isCheckingBiometricVersion}
          noticeMessage={pinUnlockNotice}
          onBiometricUnlock={handleBiometricUnlock}
          onSetupPin={handleSetupPin}
          onUnlockPin={handleUnlockPin}
          onResetPinData={handleResetPinData}
          onSignOut={handleSignOutClick}
        />
        {toastOverlay}
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* 숨겨진 파일 업로드 input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* 데스크톱 좌측 사이드바 */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 border-r border-slate-800 z-30 overflow-y-auto">
        <div className="shrink-0 px-4 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setIsMobileMenuOpen(false);
              setIsNotificationOpen(false);
              handleSelectTab(isGuestMode ? 'about' : 'dashboard');
            }}
            aria-label="첫 화면으로 이동"
            className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-90 transition-opacity"
          >
            <img
              src={`/icon-192.png?v=${APP_VERSION}`}
              alt="회선 매니저 로고"
              className="w-9 h-9 rounded-xl shadow-sm shrink-0 object-cover"
            />
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-100 leading-tight">회선 매니저</h1>
              <p className="text-[11px] text-slate-400">약정 · 알뜰폰 쌀먹 통합관리</p>
            </div>
          </a>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              className="inline-flex items-center justify-center p-2 rounded-xl border bg-slate-800/80 border-slate-700/80 text-slate-200 hover:bg-slate-800 transition-colors"
              aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-400" />
              )}
            </button>
            {(!firebaseReady || (user && isPinUnlocked)) && (
              <NotificationBellButton
                unreadCount={unreadNotificationCount}
                isOpen={isNotificationOpen}
                onClick={() => setIsNotificationOpen((prev) => !prev)}
              />
            )}
          </div>
        </div>

        <nav className="shrink-0 px-3 py-2 space-y-0.5">
          {isGuestMode ? (
            <>
              <div className="px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                서비스 안내
              </div>
              {guestNavItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.id === 'about'
                    ? activeTab === 'about' || activeTab === 'dashboard'
                    : activeTab === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      handleSelectTab(item.id);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                      active
                        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                        : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-indigo-400' : 'text-slate-500'}`} />
                    {item.label}
                  </a>
                );
              })}
            </>
          ) : (
            <>
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                      active
                        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                        : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-indigo-400' : 'text-slate-500'}`} />
                      {item.label}
                    </span>
                    {(typeof item.badge === 'number' || typeof item.badge === 'string') && (
                      <span
                        title={item.badgeTitle}
                        className={`px-2 py-0.5 rounded-full text-xs shrink-0 whitespace-nowrap ${
                          active
                            ? 'bg-indigo-500/25 text-indigo-200'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <div className="pt-1.5 mt-1.5 border-t border-slate-800 space-y-0.5">
                <div className="px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  서비스 안내
                </div>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectTab('about');
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                    activeTab === 'about'
                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                      : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <Info className="w-4 h-4" />
                  서비스 소개
                </a>
                <a
                  href="/notice"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectTab('notices');
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                    activeTab === 'notices'
                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                      : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  공지사항
                </a>
                <a
                  href="/guide"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectTab('guide');
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                    activeTab === 'guide'
                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                      : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  이용가이드
                </a>
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectTab('privacy');
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                    activeTab === 'privacy'
                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                      : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  개인정보처리방침
                </a>
              </div>
              {isAdmin && isPinUnlocked && (
                <div className="pt-1.5 mt-1.5 border-t border-slate-800 space-y-0.5">
                  <div className="px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    관리자
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('admin')}
                    className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                      activeTab === 'admin'
                        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                        : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Users
                        className={`w-4 h-4 ${
                          activeTab === 'admin' ? 'text-indigo-400' : 'text-slate-500'
                        }`}
                      />
                      회원관리
                    </span>
                    {adminBadgeText && (
                      <span
                        title={`가입 회원 ${memberCount}명 · 회선 등록 회원 ${memberWithLineCount}명`}
                        className={`px-2 py-0.5 rounded-full text-xs shrink-0 whitespace-nowrap ${
                          activeTab === 'admin'
                            ? 'bg-indigo-500/25 text-indigo-200'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {adminBadgeText}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </nav>

        {/* Google 계정 연동 섹션 */}
        <div className="shrink-0 px-4 py-2.5 border-t border-slate-800 space-y-2">
          {user ? (
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || '프로필'}
                    className="w-8 h-8 rounded-full border border-slate-700 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                    {(user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {user.displayName || 'Google 사용자'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
                </div>
              </div>

              {!isPinUnlocked && (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span>PIN 잠금 대기 중</span>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {isPinUnlocked && storageService instanceof FirestoreStorageService && (
                    <button
                      type="button"
                      onClick={handleLockSession}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25 transition-colors"
                    >
                      <Lock className="w-3 h-3" />
                      앱 즉시 잠금
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOutClick}
                    className={`${
                      isPinUnlocked && storageService instanceof FirestoreStorageService
                        ? ''
                        : 'col-span-2'
                    } inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors`}
                  >
                    <LogOut className="w-3 h-3" />
                    로그아웃
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignInClick}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-white text-gray-900 border border-slate-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-xs"
              >
                <GoogleLogoIcon className="w-4 h-4 shrink-0" />
                {signingIn ? '로그인 중...' : 'Google 로그인'}
              </button>
              <p className="text-[10px] text-slate-500 px-0.5 leading-relaxed">
                {firebaseReady
                  ? 'Google 로그인 시 내 계정에 데이터가 안전하게 저장됩니다'
                  : 'Google 로그인을 위해 Firebase 설정이 필요합니다'}
              </p>
            </div>
          )}
        </div>

        {/* 지원 · 앱 설치 · 버전 섹션 (잠금 해제 완료 또는 로컬 단독 모드에서만 표시) */}
        {(!firebaseReady || (user && isPinUnlocked)) && (
          <div className="shrink-0 p-3 border-t border-slate-800 space-y-1.5 bg-slate-950/40">
            {user && storageService instanceof FirestoreStorageService && (
              <button
                type="button"
                onClick={() => {
                  setFocusFeedbackId(null);
                  handleSelectTab('feedback');
                }}
                className="w-full inline-flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquarePlus className="w-3.5 h-3.5 text-indigo-400" />
                  {isAdmin ? '버그 제보 · 요청 관리' : '버그 제보 / 수정 요청'}
                </span>
                {isAdmin && pendingFeedbackCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none bg-amber-500 text-slate-950 font-bold">
                    {pendingFeedbackCount}
                  </span>
                )}
              </button>
            )}
            {showInstallAppAction && (
              <button
                type="button"
                onClick={() => void handleInstallAppClick()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 hover:bg-indigo-500/25 transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" />
                {canInstallNatively ? '앱으로 설치 (PWA)' : '홈 화면 앱 설치 방법'}
              </button>
            )}
            <div className="px-1 pt-1 space-y-1">
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {user
                  ? `Cloud Firestore (users/${user.uid.slice(0, 8)}...) 동기화 중`
                  : '브라우저 localStorage 저장 중'}
              </p>
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span className="font-mono">v{APP_VERSION}</span>
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={() => void checkForAppUpdate({ force: true, manual: true })}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-indigo-300 transition-colors disabled:opacity-50"
                >
                  <RotateCcw className={`w-3 h-3 ${checkingUpdate ? 'animate-spin' : ''}`} />
                  업데이트 확인
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* 모바일/태블릿 상단 헤더 & 탭 (iOS sticky 이탈 방지를 위해 fixed + 스페이서 사용) */}
      <header
        ref={mobileHeaderRef}
        className="lg:hidden fixed top-0 inset-x-0 z-30 w-full pt-[env(safe-area-inset-top)] bg-slate-900/95 backdrop-blur-md border-b border-slate-800"
      >
        <div className="px-2 py-2.5 flex items-center justify-between gap-2 min-w-0">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setIsMobileMenuOpen(false);
              setIsNotificationOpen(false);
              handleSelectTab(isGuestMode ? 'about' : 'dashboard');
            }}
            aria-label="첫 화면으로 이동"
            className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-90 transition-opacity"
          >
            <img
              src={`/icon-192.png?v=${APP_VERSION}`}
              alt="회선 매니저 로고"
              className="w-8 h-8 rounded-xl shrink-0 object-cover"
            />
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-slate-100 truncate">회선 매니저</h1>
              <p className="text-[11px] text-slate-400 truncate">
                {user ? user.email : '약정 · 쌀먹 통합관리'}
              </p>
            </div>
          </a>

          <div className="flex items-center gap-1.5">
            {!user && (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignInClick}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-gray-900 border border-slate-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <GoogleLogoIcon className="w-3.5 h-3.5" />
                {signingIn ? '진행 중' : '로그인'}
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleTheme}
              className="inline-flex items-center justify-center p-2 rounded-xl bg-slate-800/80 border border-slate-700/80 text-slate-200 hover:bg-slate-800 transition-colors"
              aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-400" />
              )}
            </button>
            {user && !isPinUnlocked && (
              <button
                type="button"
                onClick={handleSignOutClick}
                className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
                title="로그아웃"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
            {(!firebaseReady || (user && isPinUnlocked)) && (
              <NotificationBellButton
                unreadCount={unreadNotificationCount}
                isOpen={isNotificationOpen}
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsNotificationOpen((prev) => !prev);
                }}
              />
            )}
            {(!firebaseReady || (user && isPinUnlocked)) && (
              <button
                type="button"
                onClick={() => {
                  setIsNotificationOpen(false);
                  setIsMobileMenuOpen((prev) => !prev);
                }}
                className="inline-flex items-center justify-center p-2 rounded-xl bg-slate-800/80 border border-slate-700/80 text-slate-200 hover:bg-slate-800 transition-colors"
                aria-label={isMobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'}
                aria-expanded={isMobileMenuOpen}
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
          </div>
        </div>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            isMobileHeaderVisible || isMobileMenuOpen || isNotificationOpen
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            {isGuestMode ? (
              <nav className="grid grid-cols-3 gap-1.5 px-1.5 pb-2">
                {guestNavItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.id === 'about'
                      ? activeTab === 'about' || activeTab === 'dashboard'
                      : activeTab === item.id;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSelectTab(item.id);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </a>
                  );
                })}
              </nav>
            ) : (
              <nav
                className={`grid gap-1.5 px-1.5 pb-2 ${
                  navItems.length >= 5
                    ? 'grid-cols-2 min-[520px]:grid-cols-5'
                    : navItems.length > 3
                      ? 'grid-cols-2 min-[520px]:grid-cols-4'
                      : 'grid-cols-3'
                }`}
              >
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`inline-flex items-center justify-center gap-1.5 px-2 min-[520px]:px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.shortLabel}</span>
                      {(() => {
                        const mobileBadge = item.shortBadge ?? item.badge;
                        if (typeof mobileBadge !== 'number' && typeof mobileBadge !== 'string') {
                          return null;
                        }
                        return (
                          <span
                            title={item.badgeTitle}
                            className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none shrink-0 ${
                              active ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-slate-300'
                            }`}
                          >
                            {mobileBadge}
                          </span>
                        );
                      })()}
                    </button>
                  );
                })}
              </nav>
            )}
          </div>
        </div>
      </header>
      <div
        className="lg:hidden shrink-0"
        style={{ height: mobileHeaderHeight }}
        aria-hidden="true"
      />

      {/* 메인 콘텐츠 영역 */}
      <main className="flex-1 min-w-0 w-full lg:pl-68">
        {updateAvailableVersion && (
          <div className="bg-indigo-600/20 border-b border-indigo-500/40 px-2.5 py-2 flex items-center justify-between gap-2.5">
            <span className="text-xs font-medium text-indigo-100">
              새 버전(v{updateAvailableVersion})이 배포되었습니다.
            </span>
            <button
              type="button"
              onClick={() => {
                void reloadWithCacheBust(updateAvailableVersion, { bypassGuard: true }).then(
                  (reloaded) => {
                    if (!reloaded) {
                      window.location.reload();
                    }
                  }
                );
              }}
              className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shrink-0 transition-colors"
            >
              지금 새로고침
            </button>
          </div>
        )}
        <div className="w-full max-w-[1680px] px-2 sm:px-3 lg:px-4 xl:px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {!isLoaded || authLoading ? (
            <div className="py-20 text-center text-sm text-slate-500">
              데이터를 불러오는 중입니다...
            </div>
          ) : activeTab === 'about' ? (
            <AboutView
              onBack={handleNavigateBack}
              onNavigate={handleSelectTab}
              showBackButton={!isGuestMode}
              loginSlot={guestLoginCard ?? undefined}
            />
          ) : activeTab === 'notices' ? (
            <NoticesView
              onBack={handleNavigateBack}
              contentItems={managedContent}
              isAdmin={isAdmin && isPinUnlocked}
              onManage={() => setInfoContentModal('notice')}
            />
          ) : activeTab === 'guide' ? (
            <GuideView
              onBack={handleNavigateBack}
              contentItems={managedContent}
              isAdmin={isAdmin && isPinUnlocked}
              onManage={() => setInfoContentModal('guide')}
            />
          ) : activeTab === 'privacy' ? (
            <PrivacyView onBack={handleNavigateBack} />
          ) : activeTab === 'feedback' &&
            user &&
            isPinUnlocked &&
            storageService instanceof FirestoreStorageService ? (
            <FeedbackView
              onBack={() => {
                setFocusFeedbackId(null);
                handleNavigateBack();
              }}
              isAdmin={isAdmin}
              focusReportId={focusFeedbackId}
              loadReports={() =>
                isAdmin
                  ? storageService.getAllFeedbackReports()
                  : storageService.getMyFeedbackReports()
              }
              createReport={(input) => storageService.createFeedbackReport(input)}
              replyReport={(id, status, adminReply, options) =>
                storageService.replyFeedbackReport(id, status, adminReply, options)
              }
              deleteReport={(id) => storageService.deleteFeedbackReport(id)}
              onPendingCountChange={setPendingFeedbackCount}
              onShowToast={showToast}
            />
          ) : isGuestMode ? (
            <AboutView
              onBack={handleNavigateBack}
              onNavigate={handleSelectTab}
              showBackButton={false}
              infoPreviewSlot={
                <InfoPreview onNavigate={handleSelectTab} contentItems={managedContent} />
              }
              loginSlot={guestLoginCard ?? undefined}
            />
          ) : user && pinGate !== 'none' ? (
            <PinLockScreen
              mode={pinGate}
              userEmail={user.email || ''}
              existingCarrierCount={pinCounts.carrier}
              existingMvnoCount={pinCounts.mvno}
              isSubmitting={pinSubmitting}
              canBiometricUnlock={canBiometricUnlock}
              autoPromptBiometric={autoPromptBiometric}
              onBiometricUnlock={handleBiometricUnlock}
              onSetupPin={handleSetupPin}
              onUnlockPin={handleUnlockPin}
              onResetPinData={handleResetPinData}
              onSignOut={handleSignOutClick}
            />
          ) : (
            <>
              {pushResetNotice && !pushEnabled && (
                <div className="mb-3 rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-slate-900 px-2 py-2.5 sm:px-3 sm:py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 shrink-0">
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          푸시 재설정 필요
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-slate-100">
                          푸시 알림 토큰이 삭제·만료되었습니다
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {pushResetNotice.reason}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={pushToggling}
                      onClick={() => void handleResetPushFromBanner()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {pushToggling ? '재설정 중...' : '지금 재설정'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePushResetNotice(userUid, null)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                    >
                      확인
                    </button>
                  </div>
                </div>
              )}

              {unreadScheduleNotifications.length > 0 &&
                latestUnreadScheduleKey !== bannerDismissedForKey && (
                  <div className="mb-3 rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/15 via-indigo-500/10 to-slate-900 px-2 py-2.5 sm:px-3 sm:py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 shrink-0">
                        <CalendarClock className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            오늘의 일정 알림 ·{' '}
                            {unreadScheduleNotifications.length}건
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                            {unreadScheduleNotifications[0].title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed line-clamp-2">
                          {unreadScheduleNotifications[0].content}
                          {unreadScheduleNotifications.length > 1
                            ? ` 외 ${unreadScheduleNotifications.length - 1}건의 오늘 일정이 있습니다.`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (unreadScheduleNotifications.length === 1) {
                            handleSelectNotification(unreadScheduleNotifications[0]);
                          } else {
                            setIsNotificationOpen(true);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                      >
                        {unreadScheduleNotifications.length === 1
                          ? '알림 내용 보기'
                          : `알림 ${unreadScheduleNotifications.length}건 보기`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          markKeysAsSeen(unreadScheduleNotifications.map((n) => n.key));
                          setBannerDismissedForKey(latestUnreadScheduleKey);
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                      >
                        확인
                      </button>
                    </div>
                  </div>
                )}

              {activeTab === 'dashboard' && (
                <DashboardView
                  carrierLines={carrierLines}
                  mvnoLines={mvnoLines}
                  onNavigate={handleSelectTab}
                  contentItems={managedContent}
                />
              )}
              {activeTab === 'carrier' && (
                <CarrierLinesView
                  lines={carrierLines}
                  onSave={handleSaveCarrierLine}
                  onDelete={handleDeleteCarrierLine}
                  sortMode={displaySortPrefs.carrierSortMode}
                  customOrder={displaySortPrefs.carrierCustomOrder}
                  focusDetailRequest={focusCarrierDetail}
                  onStartNumberPort={handleStartNumberPort}
                  pendingNumberPort={pendingNumberPort}
                  onCancelNumberPort={handleCancelNumberPort}
                  onReopenDetail={(lineId) => {
                    if (activeTabRef.current !== 'carrier') {
                      handleSelectTab('carrier');
                    }
                    setFocusCarrierDetail({ lineId, nonce: Date.now() });
                  }}
                  onSortModeChange={(mode: CarrierSortMode) =>
                    updateDisplaySortPrefs((prev) => ({ ...prev, carrierSortMode: mode }))
                  }
                  onCustomOrderChange={(order: string[]) =>
                    updateDisplaySortPrefs((prev) => ({ ...prev, carrierCustomOrder: order }))
                  }
                />
              )}
              {activeTab === 'mvno' && (
                <MvnoLinesView
                  lines={mvnoLines}
                  onSave={handleSaveMvnoLine}
                  onDelete={handleDeleteMvnoLine}
                  onTogglePayback={handleToggleMvnoPayback}
                  sortMode={displaySortPrefs.mvnoSortMode}
                  customOrder={displaySortPrefs.mvnoCustomOrder}
                  focusDetailRequest={focusMvnoDetail}
                  onStartNumberPort={handleStartNumberPort}
                  pendingNumberPort={pendingNumberPort}
                  onCancelNumberPort={handleCancelNumberPort}
                  onReopenDetail={(lineId) => {
                    if (activeTabRef.current !== 'mvno') {
                      handleSelectTab('mvno');
                    }
                    setFocusMvnoDetail({ lineId, nonce: Date.now() });
                  }}
                  onSortModeChange={(mode: MvnoSortMode) =>
                    updateDisplaySortPrefs((prev) => ({ ...prev, mvnoSortMode: mode }))
                  }
                  onCustomOrderChange={(order: string[]) =>
                    updateDisplaySortPrefs((prev) => ({ ...prev, mvnoCustomOrder: order }))
                  }
                />
              )}
              {activeTab === 'mypage' && (
                <MyPageView
                  user={user}
                  isAdmin={isAdmin}
                  isFirestoreMode={storageService instanceof FirestoreStorageService}
                  isPinUnlocked={isPinUnlocked}
                  carrierCount={carrierLines.length}
                  mvnoCount={mvnoLines.length}
                  appVersion={APP_VERSION}
                  checkingUpdate={checkingUpdate}
                  autoPinLockEnabled={autoPinLockEnabled}
                  biometricSupported={biometricSupported}
                  biometricEnabled={biometricEnabled}
                  biometricToggling={biometricToggling}
                  pushSupported={pushSupported}
                  pushEnabled={pushEnabled}
                  pushToggling={pushToggling}
                  pushStatusHint={pushStatusHint}
                  pushResetNotice={pushResetNotice}
                  pushDevices={pushDevices}
                  pushDevicesLoading={pushDevicesLoading}
                  deletingPushDeviceId={deletingPushDeviceId}
                  isSubmittingPinAction={pinSubmitting}
                  onOpenChangePin={() => setIsChangePinModalOpen(true)}
                  onToggleAutoPinLock={handleToggleAutoPinLock}
                  onToggleBiometric={handleToggleBiometric}
                  onTogglePushNotifications={handleTogglePushNotifications}
                  onRefreshPushDevices={refreshPushDevices}
                  onDeletePushDevice={handleDeletePushDevice}
                  onDismissPushResetNotice={() => updatePushResetNotice(userUid, null)}
                  onExportJSON={handleExportJSON}
                  onImportClick={handleImportClick}
                  pendingBackupRestore={pendingBackupRestore}
                  onConfirmRestoreBackup={handleConfirmRestoreBackup}
                  onCancelRestoreBackup={() => setPendingBackupRestore(null)}
                  onClearAll={handleClearAll}
                  onSignOut={handleSignOutClick}
                  onWithdrawAccount={handleWithdrawAccount}
                  onCheckUpdate={() =>
                    void checkForAppUpdate({ force: true, manual: true })
                  }
                  mobileDisplaySettings={mobileDisplaySettings}
                  onChangeMobileFontSize={handleChangeMobileFontSize}
                  onToggleMobileZoom={handleToggleMobileZoom}
                />
              )}
              {activeTab === 'admin' &&
                isAdmin &&
                storageService instanceof FirestoreStorageService && (
                  <AdminMembersView
                    loadMembers={() => storageService.getAllMembers()}
                    deleteMember={(uid) => storageService.deleteMember(uid)}
                    currentUserUid={user?.uid}
                    onMembersLoaded={syncAdminMemberSummary}
                    pendingFeedbackCount={pendingFeedbackCount}
                    onOpenFeedback={() => handleSelectTab('feedback')}
                    onShowToast={showToast}
                  />
                )}
            </>
          )}
        </div>
      </main>

      {/* 모바일 햄버거 메뉴 드로어 */}
      {(!firebaseReady || (user && isPinUnlocked)) && (
        <div
          className={`fixed inset-0 z-50 lg:hidden flex justify-end transition-[visibility] duration-200 ${
            isMobileMenuOpen
              ? 'visible pointer-events-auto'
              : 'invisible pointer-events-none'
          }`}
          aria-hidden={!isMobileMenuOpen}
        >
          <div
            className={`fixed inset-0 bg-black/65 backdrop-blur-xs transition-opacity duration-200 ease-out ${
              isMobileMenuOpen ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div
            className={`relative z-10 w-72 max-w-[85vw] h-dvh bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-transform duration-200 ease-out will-change-transform ${
              isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
            role="dialog"
            aria-modal={isMobileMenuOpen}
            aria-label="모바일 메뉴"
          >
            <div className="shrink-0 px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
              <span className="text-[15px] font-bold text-slate-100">전체 메뉴</span>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800"
                aria-label="메뉴 닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2.5">
              {user && (
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || '프로필'}
                        className="w-7 h-7 rounded-full border border-slate-700 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                        {(user.email || 'U')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-slate-100 truncate leading-tight">
                        {user.displayName || 'Google 사용자'}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate leading-tight mt-0.5">
                        {user.email}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isAdmin && isPinUnlocked && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 pb-0.5">
                    <Users className="w-3 h-3" />
                    관리자
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      handleSelectTab('admin');
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Users className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold leading-tight">
                          회원관리
                        </span>
                        <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                          가입 회원·회선 통계 및 탈퇴 내역
                        </span>
                      </span>
                    </span>
                    {adminShortBadgeText && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none bg-slate-800 text-slate-300 font-semibold shrink-0">
                        {adminShortBadgeText}
                      </span>
                    )}
                  </button>
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 pb-0.5">
                  <BookOpen className="w-3 h-3" />
                  서비스 안내
                </div>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    setIsMobileMenuOpen(false);
                    handleSelectTab('about');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                >
                  <Info className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-tight">서비스 소개</div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      주요 기능 · 보안 · FAQ 안내
                    </div>
                  </div>
                </a>
                <a
                  href="/notice"
                  onClick={(e) => {
                    e.preventDefault();
                    setIsMobileMenuOpen(false);
                    handleSelectTab('notices');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                >
                  <Bell className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-tight">공지사항</div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      서비스 및 데이터 안내 확인
                    </div>
                  </div>
                </a>
                <a
                  href="/guide"
                  onClick={(e) => {
                    e.preventDefault();
                    setIsMobileMenuOpen(false);
                    handleSelectTab('guide');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                >
                  <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-tight">이용가이드</div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      페이지별·기능별 사용법 보기
                    </div>
                  </div>
                </a>
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    setIsMobileMenuOpen(false);
                    handleSelectTab('privacy');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-tight">개인정보처리방침</div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      수집 항목 · 암호화 · 파기 안내
                    </div>
                  </div>
                </a>
              </div>

              {showInstallAppAction && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 pb-0.5">
                    <Smartphone className="w-3 h-3" />
                    앱 설치
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleInstallAppClick()}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 hover:bg-indigo-500/25 transition-colors text-left"
                  >
                    <Smartphone className="w-4 h-4 text-indigo-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold leading-tight">
                        {canInstallNatively ? '앱으로 설치 (PWA)' : 'iPhone 앱으로 설치'}
                      </div>
                      <div className="text-[11px] text-indigo-300/80 leading-tight mt-0.5">
                        {canInstallNatively
                          ? '전체 화면 앱으로 홈 화면에 추가'
                          : 'Safari 홈 화면에 추가 안내 보기'}
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {user && storageService instanceof FirestoreStorageService && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 pb-0.5">
                    <MessageSquarePlus className="w-3 h-3" />
                    고객 지원
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      setFocusFeedbackId(null);
                      handleSelectTab('feedback');
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <MessageSquarePlus className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold leading-tight">
                          {isAdmin ? '버그 제보 · 수정 요청 관리' : '버그 제보 및 수정 요청'}
                        </span>
                        <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                          {isAdmin ? '회원 제보 확인 및 답변하기' : '오류 신고·개선 요청 및 답변 확인'}
                        </span>
                      </span>
                    </span>
                    {isAdmin && pendingFeedbackCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none bg-amber-500 text-slate-950 font-bold shrink-0">
                        {pendingFeedbackCount}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="shrink-0 p-3 border-t border-slate-800 space-y-2">
              {user && (
                <div className="flex items-center gap-2">
                  {storageService instanceof FirestoreStorageService && (
                    <button
                      type="button"
                      onClick={handleLockSession}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25 transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      앱 즉시 잠금
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      handleSignOutClick();
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    로그아웃
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 pt-0.5">
                <span className="truncate">
                  {user
                    ? `Cloud Firestore (users/${user.uid.slice(0, 8)}...) 동기화 중`
                    : '브라우저 localStorage 저장 중'}
                </span>
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    void checkForAppUpdate({ force: true, manual: true });
                  }}
                  className="inline-flex items-center gap-1 font-mono text-slate-400 hover:text-indigo-300 shrink-0 disabled:opacity-50"
                  title="업데이트 확인"
                >
                  <RotateCcw className={`w-2.5 h-2.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                  v{APP_VERSION}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {(!firebaseReady || (user && isPinUnlocked)) && (
        <NotificationPanel
          isOpen={isNotificationOpen}
          suspendEscape={selectedScheduleAlert !== null}
          notifications={notifications}
          unreadCount={unreadNotificationCount}
          soundEnabled={notificationSoundEnabled}
          onToggleSound={handleToggleNotificationSound}
          onClose={() => setIsNotificationOpen(false)}
          onReopen={() => setIsNotificationOpen(true)}
          onSelectNotification={handleSelectNotification}
          onMarkAllRead={handleMarkAllNotificationsRead}
        />
      )}

      <Modal
        isOpen={selectedScheduleAlert !== null}
        onClose={() => setSelectedScheduleAlert(null)}
        historyId={
          selectedScheduleAlert ? `schedule-alert:${selectedScheduleAlert.key}` : undefined
        }
        onReopen={
          selectedScheduleAlert
            ? (() => {
                const capturedAlert = selectedScheduleAlert;
                return () => setSelectedScheduleAlert(capturedAlert);
              })()
            : undefined
        }
        title={selectedScheduleAlert?.title || '일정 알림'}
        subtitle={
          selectedScheduleAlert?.scheduleDate
            ? `${selectedScheduleAlert.scheduleDate} ${
                selectedScheduleAlert.category === 'push_alert'
                  ? '수신된 푸시 알림'
                  : '당일 일정 알림'
              }`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            {selectedScheduleAlert?.category === 'push_alert' && (
              <button
                type="button"
                onClick={() =>
                  selectedScheduleAlert && handleDeletePushNotification(selectedScheduleAlert)
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-rose-200 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                삭제
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedScheduleAlert(null)}
              className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
            >
              닫기
            </button>
            {selectedScheduleAlert?.lineId && selectedScheduleAlert?.lineType && (
              <button
                type="button"
                onClick={() =>
                  selectedScheduleAlert &&
                  handleOpenLineFromScheduleAlert(selectedScheduleAlert)
                }
                className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors shadow-sm"
              >
                해당 회선 상세보기
              </button>
            )}
          </div>
        }
      >
        {selectedScheduleAlert && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  selectedScheduleAlert.category === 'push_alert'
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}
              >
                {selectedScheduleAlert.category === 'push_alert' ? (
                  <Bell className="w-3.5 h-3.5" />
                ) : (
                  <CalendarClock className="w-3.5 h-3.5" />
                )}
                {selectedScheduleAlert.badgeLabel}
              </span>
              {selectedScheduleAlert.scheduleDate && (
                <span className="text-xs font-mono text-slate-400">
                  {selectedScheduleAlert.scheduleDate}
                  {selectedScheduleAlert.category === 'push_alert' && selectedScheduleAlert.alertTime
                    ? ` ${selectedScheduleAlert.alertTime}`
                    : ''}
                </span>
              )}
            </div>
            <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
              {selectedScheduleAlert.content}
            </div>
          </div>
        )}
      </Modal>

      {user && storageService instanceof FirestoreStorageService && (
        <InfoContentModal
          isOpen={infoContentModal !== null}
          initialType={infoContentModal || 'notice'}
          items={managedContent}
          onClose={() => setInfoContentModal(null)}
          onReopen={
            infoContentModal
              ? (() => {
                  const capturedType = infoContentModal;
                  return () => setInfoContentModal(capturedType);
                })()
              : undefined
          }
          onSave={async (draft: InfoContentDraft, existing?: InfoContentItem) => {
            if (!isAdmin) throw new Error('관리자만 사용할 수 있는 기능입니다.');
            const saved = await storageService.saveInfoContent(draft, existing);
            setManagedContent((current) => [
              saved,
              ...current.filter((item) => item.id !== saved.id),
            ]);
            return saved;
          }}
          onDelete={async (item) => {
            if (!isAdmin) throw new Error('관리자만 사용할 수 있는 기능입니다.');
            await storageService.deleteInfoContent(item.id);
            setManagedContent((current) => current.filter((content) => content.id !== item.id));
          }}
          onShowToast={showToast}
        />
      )}

      <ChangePinModal
        isOpen={isChangePinModalOpen}
        onClose={() => setIsChangePinModalOpen(false)}
        onReopen={() => setIsChangePinModalOpen(true)}
        onChangePin={handleChangePin}
      />

      <FirebaseConfigModal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
        onReopen={() => setIsConfigModalOpen(true)}
      />

      <Modal
        isOpen={isBiometricReregisterModalOpen}
        onClose={() => {
          if (!isReregisteringBiometric) {
            handleDismissBiometricReregister();
          }
        }}
        title="생체 인증 다시 등록"
        subtitle="다른 기기에서 PIN이 변경되어 기존 생체 인증 등록이 해제되었습니다."
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isReregisteringBiometric}
              onClick={handleDismissBiometricReregister}
              className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              나중에
            </button>
            <button
              type="button"
              disabled={isReregisteringBiometric}
              onClick={() => void handleReregisterBiometricNow()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 transition-colors shadow-sm"
            >
              <Fingerprint className="w-4 h-4" />
              {isReregisteringBiometric ? '등록 중...' : 'Face ID / 지문 다시 등록'}
            </button>
          </div>
        }
      >
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
          <Fingerprint className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-emerald-300">
              새 PIN 번호로 잠금이 해제되었습니다.
            </div>
            <p className="text-[11px] text-slate-300/90">
              이 기기에서도 Face ID 또는 지문으로 간편하게 잠금을 해제하려면 지금 생체 인증을
              다시 등록해 주세요. 나중에 마이페이지 → 보안 관리에서도 언제든 설정할 수 있습니다.
            </p>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isIosInstallGuideOpen}
        onClose={() => setIsIosInstallGuideOpen(false)}
        historyId="ios-install-guide"
        onReopen={() => setIsIosInstallGuideOpen(true)}
        title="iPhone 앱으로 설치하기"
        subtitle="Safari에서 홈 화면에 추가하면 주소창 없이 전체 화면 앱으로 실행됩니다."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <p className="font-semibold text-slate-100 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs inline-flex items-center justify-center shrink-0">
                1
              </span>
              하단(또는 상단) 공유 버튼 누르기
            </p>
            <p className="text-xs text-slate-400 flex items-center gap-1.5 pl-6">
              Safari 브라우저의 <Share className="w-3.5 h-3.5 text-indigo-400 shrink-0" /> 공유 아이콘을 눌러 메뉴를 엽니다.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <p className="font-semibold text-slate-100 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs inline-flex items-center justify-center shrink-0">
                2
              </span>
              ‘홈 화면에 추가’ 선택
            </p>
            <p className="text-xs text-slate-400 pl-6">
              목록에서 <strong className="text-slate-200">홈 화면에 추가</strong>를 누르고 오른쪽 위 <strong className="text-slate-200">추가</strong>를 탭하면 앱처럼 실행됩니다.
            </p>
          </div>

          <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
            안내: iPhone PWA 앱은 Safari와 저장소가 분리되므로, 홈 화면 아이콘으로 처음 실행 시 Google 로그인과 6자리 PIN 인증을 1회 다시 진행해 주세요.
          </p>
        </div>
      </Modal>

      {/* 아래로 당겨서 새로고침 시각 안내 */}
      {pullRefreshState && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate(-50%, ${Math.max(0, pullRefreshState.distance - 24)}px)`,
            opacity: pullRefreshState.refreshing
              ? 1
              : Math.min(1, 0.25 + pullRefreshState.distance / 52),
          }}
          className={`pointer-events-none fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-[75] inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold backdrop-blur-md transition-colors ${
            pullRefreshState.ready || pullRefreshState.refreshing
              ? 'bg-indigo-600/95 border-indigo-400 text-white shadow-lg shadow-indigo-950/50'
              : 'bg-slate-900/95 border-slate-700 text-slate-200 shadow-md'
          }`}
        >
          <RefreshCw
            style={
              pullRefreshState.refreshing
                ? undefined
                : { transform: `rotate(${pullRefreshState.distance * 3.5}deg)` }
            }
            className={`w-3.5 h-3.5 shrink-0 ${
              pullRefreshState.refreshing ? 'animate-spin' : ''
            }`}
          />
          <span>
            {pullRefreshState.refreshing
              ? '새로고침 중...'
              : pullRefreshState.ready
                ? '놓으면 새로고침'
                : '당겨서 새로고침'}
          </span>
        </div>
      )}

      {/* 스와이프 뒤로가기/앞으로가기 시각 안내 */}
      {swipeIndicator && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, 0.35 + swipeIndicator.progress * 0.65) }}
          className={`pointer-events-none fixed top-1/2 -translate-y-1/2 z-[70] inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-semibold backdrop-blur-md transition-colors ${
            swipeIndicator.direction === 'back' ? 'left-3' : 'right-3'
          } ${
            swipeIndicator.ready
              ? 'bg-indigo-600/95 border-indigo-400 text-white shadow-lg shadow-indigo-950/50'
              : 'bg-slate-900/90 border-slate-700 text-slate-200 shadow-md'
          }`}
        >
          {swipeIndicator.direction === 'back' ? (
            <>
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>뒤로가기</span>
            </>
          ) : (
            <>
              <span>앞으로가기</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </>
          )}
        </div>
      )}

      {/* 최상단 이동 플로팅 버튼 */}
      <button
        type="button"
        onClick={handleScrollToTop}
        aria-label="맨 위로 이동"
        title="맨 위로 이동"
        className={`fixed right-4 sm:right-6 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 w-11 h-11 rounded-full bg-indigo-600/90 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-950/40 border border-indigo-400/30 backdrop-blur-md flex items-center justify-center transition-all duration-200 active:scale-95 ${
          showScrollToTop && !isMobileMenuOpen && !isNotificationOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-5 h-5" />
      </button>

      {/* 토스트 알림 */}
      {toastOverlay}
    </div>
  );
}

export default App;
