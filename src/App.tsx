import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  BookOpen,
  Cloud,
  Coins,
  Database,
  Download,
  Fingerprint,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  Phone,
  RotateCcw,
  Share,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  UserX,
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
  PIN_IDLE_TIMEOUT_MS,
  clearSessionCryptoKey,
  isSessionActivityExpired,
  loadLocalAutoPinLockEnabled,
  saveLocalAutoPinLockEnabled,
  touchSessionActivity,
} from './utils/crypto';
import {
  clearBiometricCredential,
  hasBiometricCredential,
  isBiometricSupported,
  registerBiometric,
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
  APP_VERSION,
  fetchServerAppVersion,
  reloadWithCacheBust,
  syncRecordedAppVersion,
} from './utils/versionCheck';
import { AppTheme, applyTheme, getSavedTheme } from './utils/theme';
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
import { ActiveTab, DashboardView } from './components/DashboardView';
import { CarrierLinesView } from './components/CarrierLinesView';
import { MvnoLinesView } from './components/MvnoLinesView';
import { AdminMembersView } from './components/AdminMembersView';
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
import { InfoPreview } from './components/InfoPreview';
import { InfoContentModal } from './components/InfoContentModal';
import { Modal } from './components/common/Modal';
import { usePwaInstall } from './utils/pwaInstall';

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
    authError,
    firebaseReady,
    signInWithGoogle,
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

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => loadSavedActiveTab());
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
  const [canBiometricUnlock, setCanBiometricUnlock] = useState(false);
  const [autoPromptBiometric, setAutoPromptBiometric] = useState(false);
  const isBiometricCeremonyRef = useRef(false);
  const [isMobileHeaderVisible, setIsMobileHeaderVisible] = useState(true);
  const [theme, setTheme] = useState<AppTheme>(() => getSavedTheme());
  const [displaySortPrefs, setDisplaySortPrefs] = useState<DisplaySortPreferences>(() =>
    loadLocalDisplaySortPreferences()
  );
  const [updateAvailableVersion, setUpdateAvailableVersion] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [startupUpdateChecked, setStartupUpdateChecked] = useState<boolean>(() => import.meta.env.DEV);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileHeaderHeight, setMobileHeaderHeight] = useState<number>(106);
  const [showScrollToTop, setShowScrollToTop] = useState(false);

  const isPinUnlocked =
    !user || !(storageService instanceof FirestoreStorageService) || pinGate === 'none';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileHeaderRef = useRef<HTMLElement>(null);
  const initializedAuthKeyRef = useRef<string | null>(null);
  const isPinScreenVisibleRef = useRef<boolean>(false);
  isPinScreenVisibleRef.current = Boolean(user && pinGate !== 'none');
  const pendingPinUpdateVersionRef = useRef<string | null>(null);
  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const isMainLayoutActiveRef = useRef<boolean>(false);
  const restoredInitialScrollRef = useRef<boolean>(false);
  const lastScrollSaveAtRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(Date.now());
  const lastActivitySyncRef = useRef<number>(0);
  const lastVersionCheckRef = useRef<number>(0);
  const versionCheckInFlightRef = useRef<boolean>(false);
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

        if (!hasBlockingModal || options?.manual) {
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
      versionCheckInFlightRef.current = false;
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
    resetScrollHeaderTracking(true);
  }, [activeTab]);

  useEffect(() => {
    resetScrollHeaderTracking(true);
  }, [isPinUnlocked, isMobileMenuOpen]);

  const isMainLayoutActive = isLoaded && !authLoading && !(user && pinGate !== 'none');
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
    setActiveTab(nextTab);
    saveScrollY(nextTab, 0);
    window.scrollTo(0, 0);
  };

  useLayoutEffect(() => {
    const headerEl = mobileHeaderRef.current;
    if (!headerEl || !isMainLayoutActive) return;

    const updateHeight = () => {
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
      setCarrierLines([]);
      setMvnoLines([]);
      setPinGate('none');
      setActiveTab((prev) => (prev === 'admin' ? 'dashboard' : prev));
      setIsLoaded(true);
      return;
    }

    let cancelled = false;
    setIsLoaded(false);

    if (userUid && storageService instanceof FirestoreStorageService) {
      (async () => {
        try {
          const hasBioCred = hasBiometricCredential(userUid);
          const bioSupported = hasBioCred ? await isBiometricSupported() : false;
          if (cancelled) return;
          const autoUnlocked = await storageService.tryAutoUnlockFromSession({
            allowBiometricOnExpiry: hasBioCred && bioSupported,
          });
          if (cancelled) return;
          if (autoUnlocked === 'biometric_pending') {
            initializedAuthKeyRef.current = authKey;
            setCarrierLines([]);
            setMvnoLines([]);
            setCanBiometricUnlock(true);
            setAutoPromptBiometric(true);
            setPinGate('unlock');
            setIsLoaded(true);
            return;
          }
          if (autoUnlocked) {
            initializedAuthKeyRef.current = authKey;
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
          initializedAuthKeyRef.current = authKey;
          setCarrierLines([]);
          setMvnoLines([]);
          setCanBiometricUnlock(false);
          setAutoPromptBiometric(false);
          setPinCounts({
            carrier: status.existingCarrierCount,
            mvno: status.existingMvnoCount,
          });
          setPinGate(status.pinConfigured ? 'unlock' : 'setup');
          setIsLoaded(true);
        } catch (err) {
          console.error('Failed to check PIN status:', err);
          if (!cancelled) {
            setIsLoaded(true);
            showToast('계정 보안 상태를 확인하는 중 오류가 발생했습니다.');
          }
        }
      })();
    } else {
      storageService
        .initializeIfNeeded()
        .then(({ carrierLines: c, mvnoLines: m }) => {
          if (cancelled) return;
          initializedAuthKeyRef.current = authKey;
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
  }, [authLoading, firebaseReady, storageService, userUid]);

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

  const syncAdminMemberSummary = (list: MemberProfile[]) => {
    setMemberCount(list.length);
    setMemberWithLineCount(
      list.filter((member) => (member.carrierCount || 0) + (member.mvnoCount || 0) > 0).length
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

  const notifications: AppNotificationItem[] = useMemo(() => {
    if (!user || !isPinUnlocked) return [];
    const seenSet = new Set(seenNotificationKeys);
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
      return [...contentNotifications, ...reportNotifications]
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 30);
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
    return [...contentNotifications, ...replyNotifications]
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, 30);
  }, [
    user,
    isPinUnlocked,
    isAdmin,
    feedbackReports,
    managedContent,
    seenNotificationKeys,
  ]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  useEffect(() => {
    if (!user || !isPinUnlocked || !seenKeysLoaded || !reportsLoaded) {
      return;
    }

    const unreadKeys = notifications.filter((n) => !n.isRead).map((n) => n.key);
    const prevSet = knownUnreadKeysRef.current;
    const sessionChimeKey = `phone_manage_chimed_keys_${user.uid}`;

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
    if (!user || !isPinUnlocked) return;

    const handleUserGesture = () => {
      void unlockNotificationAudio().then((unlocked) => {
        if (unlocked && pendingChimeRef.current && notificationSoundEnabled) {
          pendingChimeRef.current = false;
          void playNotificationSound().then((played) => {
            if (played && user) {
              try {
                const unreadKeys = notifications.filter((n) => !n.isRead).map((n) => n.key);
                window.sessionStorage.setItem(
                  `phone_manage_chimed_keys_${user.uid}`,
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
  }, [user, isPinUnlocked, notificationSoundEnabled]);

  const handleToggleNotificationSound = () => {
    const next = !notificationSoundEnabled;
    setNotificationSoundEnabled(next);
    setNotificationSoundEnabledState(next);
    if (next) {
      pendingChimeRef.current = false;
      void playNotificationSound();
    }
  };

  const handleSelectNotification = (item: AppNotificationItem) => {
    setIsNotificationOpen(false);
    setIsMobileMenuOpen(false);
    if (item.category === 'info_content' && item.contentType) {
      handleSelectTab(item.contentType === 'notice' ? 'notices' : 'guide');
    } else if (item.reportId) {
      setFocusFeedbackId(item.reportId);
      handleSelectTab('feedback');
    }

    if (!item.isRead && storageService instanceof FirestoreStorageService) {
      setSeenNotificationKeys((prev) => Array.from(new Set([...prev, item.key])));
      storageService.markNotificationsSeen([item.key]).catch(() => {});
    }
  };

  const handleMarkAllNotificationsRead = () => {
    const unreadKeys = notifications.filter((n) => !n.isRead).map((n) => n.key);
    if (unreadKeys.length === 0) return;
    setSeenNotificationKeys((prev) => Array.from(new Set([...prev, ...unreadKeys])));
    if (storageService instanceof FirestoreStorageService) {
      storageService.markNotificationsSeen(unreadKeys).catch(() => {});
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
      setCanBiometricUnlock(Boolean(canBio));
      setAutoPromptBiometric(Boolean(canBio));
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

  const handleToggleAutoPinLock = () => {
    const next = !autoPinLockEnabled;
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

  const handleToggleBiometric = async () => {
    if (!user?.uid || biometricToggling) return;
    if (!biometricSupported) {
      showToast('이 기기 또는 브라우저에서는 플랫폼 생체 인증을 지원하지 않습니다.');
      return;
    }

    if (biometricEnabled) {
      clearBiometricCredential(user.uid);
      setBiometricEnabled(false);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      showToast('생체 인증 잠금 해제가 해제되었습니다.');
      return;
    }

    setBiometricToggling(true);
    isBiometricCeremonyRef.current = true;
    try {
      const result = await registerBiometric({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      });
      if (result.status === 'success') {
        setBiometricEnabled(true);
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
    setActiveTab('dashboard');
    setIsMobileMenuOpen(false);
    setIsChangePinModalOpen(false);
    setIsNotificationOpen(false);
    await signOutUser();
    showToast('로그아웃되었습니다.');
  };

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
      setPinGate('unlock');
      setIsMobileMenuOpen(false);
      setIsChangePinModalOpen(false);
      setIsNotificationOpen(false);
      showToast('잠금 상태입니다. 생체 인증 또는 PIN으로 해제하세요.');
      return;
    }
    storageService.lockSession();
    setCarrierLines([]);
    setMvnoLines([]);
    setCanBiometricUnlock(false);
    setAutoPromptBiometric(false);
    setPinGate('unlock');
    setIsMobileMenuOpen(false);
    setIsChangePinModalOpen(false);
    setIsNotificationOpen(false);
    showToast('6자리 보안 PIN으로 잠겼습니다.');
  };

  const handleWithdrawAccount = async () => {
    if (!user || isAdmin || !(storageService instanceof FirestoreStorageService)) return;
    const confirmed = window.confirm(
      `정말 회원탈퇴하시겠습니까?

일반 회선, 쌀먹 회선, PIN/설정, 버그 제보 및 회원 정보가 모두 삭제되며 복구할 수 없습니다.
Google 계정과 Firebase 인증 계정, 탈퇴 처리 기록은 유지됩니다.`
    );
    if (!confirmed) return;

    try {
      setPinSubmitting(true);
      prepareAccountDeletion();
      await storageService.deleteOwnAccountData();
      clearSessionCryptoKey(user.uid);
      clearBiometricCredential(user.uid);
      setBiometricEnabled(false);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      saveLocalAutoPinLockEnabled(user.uid, false);
      clearAllUiState();
      await finishAccountDeletion();
      setCarrierLines([]);
      setMvnoLines([]);
      setPinGate('none');
      setActiveTab('dashboard');
      setIsMobileMenuOpen(false);
    } catch (err) {
      cancelAccountDeletion();
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '회원탈퇴 중 오류가 발생했습니다.');
      }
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
      setPinGate('none');
      if (result.migratedFromLocal) {
        showToast(
          `6자리 PIN 설정 및 로컬 회선(일반 ${result.migratedFromLocal.carrierCount}건, 쌀먹 ${result.migratedFromLocal.mvnoCount}건) 암호화 저장이 완료되었습니다.`
        );
      } else {
        showToast('6자리 보안 PIN이 설정되었으며 데이터가 암호화되었습니다.');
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
      setCarrierLines(result.carrierLines);
      setMvnoLines(result.mvnoLines);
      setCanBiometricUnlock(false);
      setAutoPromptBiometric(false);
      setPinGate('none');
    } catch (err) {
      if (err instanceof PinSessionStaleError) {
        setCarrierLines([]);
        setMvnoLines([]);
        setCanBiometricUnlock(false);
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
    await storageService.changePin(currentPin, newPin);
    showToast('보안 PIN이 변경되었으며 모든 회선 데이터가 재암호화되었습니다.');
  };

  const handleStorageError = (err: unknown): boolean => {
    if (err instanceof PinSessionStaleError) {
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

  const handleSaveCarrierLine = async (line: CarrierLine) => {
    try {
      const updated = await storageService.saveCarrierLine(line);
      setCarrierLines(updated);
      showToast('일반 약정 회선이 저장되었습니다.');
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
      const updated = await storageService.saveMvnoLine(line);
      setMvnoLines(updated);
      showToast('쌀먹 회선이 저장되었습니다.');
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

  const handleClearAll = async () => {
    if (!window.confirm('모든 회선 데이터를 삭제하고 빈 상태로 만들까요? 이 작업은 되돌릴 수 없습니다.')) {
      return;
    }
    try {
      const { carrierLines: c, mvnoLines: m } = await storageService.clearAllData();
      setCarrierLines(c);
      setMvnoLines(m);
      showToast('모든 회선 데이터가 삭제되었습니다.');
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.');
      }
    }
  };

  const handleExportJSON = async () => {
    try {
      const payload = await storageService.exportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `phone-manage-backup-${getTodayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('JSON 백업 파일을 다운로드했습니다.');
    } catch (err) {
      if (!handleStorageError(err)) {
        showToast(err instanceof Error ? err.message : '내보내기 중 오류가 발생했습니다.');
      }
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
      const parsed = JSON.parse(text) as BackupPayload;
      if (!Array.isArray(parsed.carrierLines) || !Array.isArray(parsed.mvnoLines)) {
        throw new Error('올바른 백업 JSON 형식이 아닙니다.');
      }
      const { carrierLines: c, mvnoLines: m } = await storageService.importBackup(parsed);
      setCarrierLines(c);
      setMvnoLines(m);
      showToast(
        `백업 복원 완료 (일반 ${c.length}건, 쌀먹 ${m.length}건)`
      );
    } catch (err) {
      if (!handleStorageError(err)) {
        alert(err instanceof Error ? err.message : 'JSON 파일을 불러오는 데 실패했습니다.');
      }
    } finally {
      e.target.value = '';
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
      id: 'carrier',
      label: '회선관리 (약정)',
      shortLabel: '회선관리',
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
    ...(isAdmin && isPinUnlocked
      ? [
          {
            id: 'admin' as ActiveTab,
            label: '회원관리',
            shortLabel: '회원관리',
            icon: Users,
            badge: adminBadgeText,
            shortBadge: adminShortBadgeText,
            badgeTitle:
              typeof memberCount === 'number' && typeof memberWithLineCount === 'number'
                ? `가입 회원 ${memberCount}명 · 회선 등록 회원 ${memberWithLineCount}명`
                : undefined,
          },
        ]
      : []),
  ];

  const toastOverlay = toast ? (
    <div className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 sm:right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium shadow-xl">
      {toast}
    </div>
  ) : null;

  if (!isLoaded || authLoading || !startupUpdateChecked) {
    return (
      <div className="min-h-dvh w-full bg-slate-950 text-slate-100 flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="text-sm text-slate-500">데이터를 불러오는 중입니다...</div>
        {toastOverlay}
      </div>
    );
  }

  if (user && pinGate !== 'none') {
    return (
      <div className="min-h-dvh w-full bg-slate-950 text-slate-100 flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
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
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-100 leading-tight">회선 매니저</h1>
              <p className="text-[11px] text-slate-400">약정 · 알뜰폰 쌀먹 통합관리</p>
            </div>
          </div>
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
            {user && isPinUnlocked && storageService instanceof FirestoreStorageService && (
              <NotificationBellButton
                unreadCount={unreadNotificationCount}
                isOpen={isNotificationOpen}
                onClick={() => setIsNotificationOpen((prev) => !prev)}
              />
            )}
          </div>
        </div>

        <nav className="shrink-0 px-3 py-2 space-y-0.5">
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
            <button
              type="button"
              onClick={() => handleSelectTab('notices')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                activeTab === 'notices'
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                  : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <Bell className="w-4 h-4" />
              공지사항
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('guide')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors border ${
                activeTab === 'guide'
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold'
                  : 'text-slate-400 border-transparent hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              이용가이드
            </button>
          </div>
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

              <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                {isPinUnlocked ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>6자리 PIN 종단간 암호화</span>
                  </>
                ) : (
                  <>
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    <span>PIN 잠금 대기 중</span>
                  </>
                )}
              </div>

              <div className="space-y-1.5">
                {isPinUnlocked && storageService instanceof FirestoreStorageService && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsChangePinModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition-colors"
                      title="보안 PIN 6자리 변경"
                    >
                      <KeyRound className="w-3 h-3" />
                      PIN 변경
                    </button>
                    <button
                      type="button"
                      onClick={handleLockSession}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25 transition-colors"
                      title="PIN 잠금 화면으로 전환"
                    >
                      <Lock className="w-3 h-3" />
                      잠금
                    </button>
                  </div>
                )}
                {isPinUnlocked && storageService instanceof FirestoreStorageService && (
                  <>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoPinLockEnabled}
                      onClick={handleToggleAutoPinLock}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] bg-slate-900/90 border border-slate-800 text-slate-300 hover:bg-slate-800/80 transition-colors"
                      title="10분 동안 미사용 시 자동 PIN 잠금 여부"
                    >
                      <span className="truncate">10분 미사용 자동 잠금</span>
                      <span
                        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                          autoPinLockEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                            autoPinLockEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={biometricEnabled && biometricSupported}
                      disabled={!biometricSupported || biometricToggling}
                      onClick={() => void handleToggleBiometric()}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] bg-slate-900/90 border border-slate-800 text-slate-300 hover:bg-slate-800/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      title={
                        biometricSupported
                          ? '10분 자동 잠금 또는 즉시 잠금 시 생체 인증으로 잠금 해제'
                          : '이 기기 또는 브라우저에서는 플랫폼 생체 인증을 지원하지 않습니다.'
                      }
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <Fingerprint className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">생체 인증 잠금 해제</span>
                      </span>
                      <span
                        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                          biometricEnabled && biometricSupported
                            ? 'bg-emerald-600'
                            : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                            biometricEnabled && biometricSupported
                              ? 'translate-x-3.5'
                              : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                    </button>
                    {!biometricSupported && (
                      <p className="text-[10px] text-slate-500 px-1 leading-snug">
                        이 기기·브라우저는 플랫폼 생체 인증을 지원하지 않습니다.
                      </p>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={handleSignOutClick}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors"
                >
                  <LogOut className="w-3 h-3" />
                  로그아웃
                </button>
                {!isAdmin && (
                  <button
                    type="button"
                    disabled={pinSubmitting}
                    onClick={() => void handleWithdrawAccount()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-rose-500/10 border border-rose-500/25 text-rose-300 hover:bg-rose-500/20 transition-colors"
                  >
                    <UserX className="w-3 h-3" />
                    회원탈퇴
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={handleGoogleSignInClick}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-white text-gray-900 border border-slate-700 hover:bg-gray-100 transition-colors shadow-xs"
              >
                <GoogleLogoIcon className="w-4 h-4 shrink-0" />
                Google 로그인
              </button>
              <p className="text-[10px] text-slate-500 px-0.5 leading-relaxed">
                {firebaseReady
                  ? 'Google 로그인 시 내 계정에 데이터가 안전하게 저장됩니다'
                  : 'Google 로그인을 위해 Firebase 설정이 필요합니다'}
              </p>
            </div>
          )}
        </div>

        {/* 데이터 관리 섹션 (잠금 해제 완료 또는 로컬 단독 모드에서만 표시) */}
        {(!firebaseReady || (user && isPinUnlocked)) && (
          <div className="shrink-0 p-3 border-t border-slate-800 space-y-1.5 bg-slate-950/40">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 mb-1">
              <Database className="w-3.5 h-3.5" />
              데이터 백업 및 관리
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleExportJSON}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                내보내기
              </button>
              <button
                type="button"
                onClick={handleImportClick}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                가져오기
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                전체삭제
              </button>
            </div>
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
        className={`lg:hidden fixed top-0 inset-x-0 z-30 w-full pt-[env(safe-area-inset-top)] bg-slate-900/95 backdrop-blur-md border-b border-slate-800 transition-transform duration-200 ease-out ${
          isMobileHeaderVisible || isMobileMenuOpen || isNotificationOpen
            ? 'translate-y-0'
            : '-translate-y-full pointer-events-none'
        }`}
      >
        <div className="px-4 py-3 flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Phone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-slate-100 truncate">회선 매니저</h1>
              <p className="text-[11px] text-slate-400 truncate">
                {user ? user.email : '약정 · 쌀먹 통합관리'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!user && (
              <button
                type="button"
                onClick={handleGoogleSignInClick}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-gray-900 border border-slate-700 hover:bg-gray-100"
              >
                <GoogleLogoIcon className="w-3.5 h-3.5" />
                로그인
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
            {user && isPinUnlocked && storageService instanceof FirestoreStorageService && (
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

        <nav
          className={`grid gap-1.5 px-3 pb-2.5 ${
            navItems.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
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
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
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
      </header>
      <div
        className="lg:hidden shrink-0"
        style={{ height: mobileHeaderHeight }}
        aria-hidden="true"
      />

      {/* 메인 콘텐츠 영역 */}
      <main className="flex-1 min-w-0 w-full lg:pl-68">
        {updateAvailableVersion && (
          <div className="bg-indigo-600/20 border-b border-indigo-500/40 px-4 py-2.5 flex items-center justify-between gap-3">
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
        <div className="w-full max-w-[1680px] px-4 sm:px-6 lg:px-6 xl:px-8 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {!isLoaded || authLoading ? (
            <div className="py-20 text-center text-sm text-slate-500">
              데이터를 불러오는 중입니다...
            </div>
          ) : activeTab === 'notices' ? (
            <NoticesView
              onBack={() => handleSelectTab('dashboard')}
              contentItems={managedContent}
              isAdmin={isAdmin && isPinUnlocked}
              onManage={() => setInfoContentModal('notice')}
            />
          ) : activeTab === 'guide' ? (
            <GuideView
              onBack={() => handleSelectTab('dashboard')}
              contentItems={managedContent}
              isAdmin={isAdmin && isPinUnlocked}
              onManage={() => setInfoContentModal('guide')}
            />
          ) : activeTab === 'feedback' &&
            user &&
            isPinUnlocked &&
            storageService instanceof FirestoreStorageService ? (
            <FeedbackView
              onBack={() => {
                setFocusFeedbackId(null);
                handleSelectTab('dashboard');
              }}
              isAdmin={isAdmin}
              focusReportId={focusFeedbackId}
              loadReports={() =>
                isAdmin
                  ? storageService.getAllFeedbackReports()
                  : storageService.getMyFeedbackReports()
              }
              createReport={(input) => storageService.createFeedbackReport(input)}
              replyReport={(id, status, adminReply) =>
                storageService.replyFeedbackReport(id, status, adminReply)
              }
              deleteReport={(id) => storageService.deleteFeedbackReport(id)}
              onPendingCountChange={setPendingFeedbackCount}
              onShowToast={showToast}
            />
          ) : firebaseReady && !user ? (
            <div className="w-full space-y-5">
              <InfoPreview onNavigate={handleSelectTab} contentItems={managedContent} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* 로그인 카드 */}
                <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-7 text-center flex flex-col items-center justify-center shadow-sm">
                  <div className="w-full max-w-sm space-y-5">
                    <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto">
                      <Phone className="w-7 h-7" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-xl font-bold text-slate-100">로그인이 필요합니다</h2>
                      <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                        회선 정보와 페이백 내역 보호를 위해 로그인 상태에서만 데이터가 표시됩니다.
                        Google 계정으로 로그인하여 안전하게 관리하세요.
                      </p>
                    </div>
                    <div className="space-y-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handleGoogleSignInClick}
                        className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-sm font-semibold bg-white text-gray-900 border border-slate-700 hover:bg-gray-100 transition-colors shadow-sm"
                      >
                        <GoogleLogoIcon className="w-4 h-4" />
                        Google 계정으로 로그인
                      </button>
                      <p className="text-[11px] text-slate-500">
                        Google 계정별로 회선 데이터가 분리되어 안전하게 저장됩니다.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 간단한 이용 가이드 */}
                <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-center space-y-4">
                  <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    간단한 이용 가이드
                  </h3>
                  <ol className="space-y-3 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        <strong className="text-slate-200">Google 로그인 &amp; PIN 설정:</strong>{' '}
                        로그인 후 최초 1회 본인만 사용할 6자리 보안 PIN을 설정합니다.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        <strong className="text-slate-200">회선 등록:</strong> 일반 약정 또는
                        쌀먹 회선을 등록하며, 비슷한 조건은{' '}
                        <strong className="text-slate-200">복사</strong>로 빠르게 추가할 수 있습니다.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        <strong className="text-slate-200">일정 · 페이백 확인:</strong>{' '}
                        대시보드에서 30일 이내 도래 일정을 확인하고 매월 페이백{' '}
                        <strong className="text-slate-200">수령확인</strong>을 기록하세요.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                        4
                      </span>
                      <span>
                        <strong className="text-slate-200">앱처럼 사용(PWA):</strong> 모바일
                        브라우저 메뉴에서{' '}
                        <strong className="text-slate-200">홈 화면에 추가 / 앱 설치</strong>를
                        하면 전체 화면 앱으로 바로 실행됩니다.
                      </span>
                    </li>
                  </ol>
                </div>
              </div>

              {/* 회선 매니저 주요 기능 */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <LayoutDashboard className="w-4 h-4 text-indigo-400 shrink-0" />
                  회선 매니저 주요 기능
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-100">
                      <Smartphone className="w-4 h-4 text-indigo-400 shrink-0" />
                      약정 회선 관리
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      의무유지·요금제 하향일 D-Day, 부가서비스·예상 위약금·순 유지비를 자동
                      계산합니다.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-100">
                      <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                      쌀먹 · 페이백 결산
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      가입일 일할 청구요금과 공휴일 보정 페이백 일정, 월별 순 현금흐름을
                      정리합니다.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-100">
                      <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                      보안 · 마스킹 공유
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      6자리 PIN 암호화, 전화번호 자동 마스킹 이미지 공유 및 JSON 백업을 지원합니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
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
                  onSortModeChange={(mode: MvnoSortMode) =>
                    updateDisplaySortPrefs((prev) => ({ ...prev, mvnoSortMode: mode }))
                  }
                  onCustomOrderChange={(order: string[]) =>
                    updateDisplaySortPrefs((prev) => ({ ...prev, mvnoCustomOrder: order }))
                  }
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
              <span className="text-[15px] font-bold text-slate-100">메뉴 및 데이터 관리</span>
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
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 leading-tight">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>6자리 PIN 종단간 암호화 보호</span>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 pb-0.5">
                  <Database className="w-3 h-3" />
                  데이터 백업 및 관리
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    handleExportJSON();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                >
                  <Download className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-tight">내보내기</div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      JSON 백업 파일 저장
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleImportClick();
                    setIsMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                >
                  <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-tight">가져오기</div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      JSON 백업 파일 복원
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    handleClearAll();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 hover:bg-rose-500/20 transition-colors text-left"
                >
                  <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-tight">전체삭제</div>
                    <div className="text-[11px] text-rose-400/70 leading-tight mt-0.5">
                      모든 회선 데이터 비우기
                    </div>
                  </div>
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 pb-0.5">
                  <BookOpen className="w-3 h-3" />
                  서비스 안내
                </div>
                <button
                  type="button"
                  onClick={() => {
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
                </button>
                <button
                  type="button"
                  onClick={() => {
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
                </button>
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
                    <KeyRound className="w-3 h-3" />
                    지원 및 보안 설정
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
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      setIsChangePinModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                  >
                    <KeyRound className="w-4 h-4 text-indigo-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold leading-tight">PIN 변경</div>
                      <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                        6자리 보안 PIN 재설정
                      </div>
                    </div>
                  </button>
                  {isPinUnlocked && (
                    <>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoPinLockEnabled}
                        onClick={handleToggleAutoPinLock}
                        className="w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 transition-colors text-left"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Lock className="w-4 h-4 text-indigo-400 shrink-0" />
                          <span className="min-w-0">
                            <span className="block text-[13.5px] font-semibold leading-tight">
                              자동 PIN 잠금
                            </span>
                            <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                              {autoPinLockEnabled
                                ? '10분 미사용 시 자동 잠금 (켜짐)'
                                : '10분 미사용 자동 잠금 꺼짐 (기본값)'}
                            </span>
                          </span>
                        </span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            autoPinLockEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              autoPinLockEnabled ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={biometricEnabled && biometricSupported}
                        disabled={!biometricSupported || biometricToggling}
                        onClick={() => void handleToggleBiometric()}
                        className="w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-200 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Fingerprint className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="min-w-0">
                            <span className="block text-[13.5px] font-semibold leading-tight">
                              생체 인증 잠금 해제
                            </span>
                            <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                              {!biometricSupported
                                ? '이 기기·브라우저는 생체 인증 미지원'
                                : biometricToggling
                                  ? '생체 인증 등록 확인 중...'
                                  : biometricEnabled
                                    ? '10분 자동·즉시 잠금 시 사용 (켜짐)'
                                    : 'Face ID / 지문으로 잠금 해제 (꺼짐)'}
                            </span>
                          </span>
                        </span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            biometricEnabled && biometricSupported
                              ? 'bg-emerald-600'
                              : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              biometricEnabled && biometricSupported
                                ? 'translate-x-4.5'
                                : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    </>
                  )}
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
                      PIN 잠금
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
              {user && !isAdmin && (
                <button
                  type="button"
                  disabled={pinSubmitting}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    void handleWithdrawAccount();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium bg-rose-500/10 text-rose-300 border border-rose-500/25 hover:bg-rose-500/20 transition-colors"
                >
                  <UserX className="w-3.5 h-3.5" />
                  회원탈퇴
                </button>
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
                  onClick={() => void checkForAppUpdate({ force: true, manual: true })}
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

      {user && isPinUnlocked && storageService instanceof FirestoreStorageService && (
        <NotificationPanel
          isOpen={isNotificationOpen}
          notifications={notifications}
          unreadCount={unreadNotificationCount}
          soundEnabled={notificationSoundEnabled}
          onToggleSound={handleToggleNotificationSound}
          onClose={() => setIsNotificationOpen(false)}
          onSelectNotification={handleSelectNotification}
          onMarkAllRead={handleMarkAllNotificationsRead}
        />
      )}

      {user && storageService instanceof FirestoreStorageService && (
        <InfoContentModal
          isOpen={infoContentModal !== null}
          initialType={infoContentModal || 'notice'}
          items={managedContent}
          onClose={() => setInfoContentModal(null)}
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
        onChangePin={handleChangePin}
      />

      <FirebaseConfigModal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
      />

      <Modal
        isOpen={isIosInstallGuideOpen}
        onClose={() => setIsIosInstallGuideOpen(false)}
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
