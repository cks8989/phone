import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { FirebaseOptions } from 'firebase/app';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import {
  FirebaseConfigSource,
  clearLocalFirebaseConfig,
  getFirebaseAuth,
  getFirebaseConfigInfo,
  getFirestoreDb,
  googleProvider,
  saveLocalFirebaseConfig,
} from '../services/firebase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signingIn: boolean;
  authError: string | null;
  canRetryWithRedirect: boolean;
  firebaseReady: boolean;
  configSource: FirebaseConfigSource;
  signInWithGoogle: () => Promise<boolean>;
  signInWithGoogleRedirect: () => Promise<void>;
  signOutUser: () => Promise<void>;
  prepareAccountDeletion: () => void;
  finishAccountDeletion: () => Promise<void>;
  cancelAccountDeletion: () => void;
  saveConfigAndReload: (config: FirebaseOptions) => void;
  resetLocalConfig: () => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google 로그인 창이 닫혔습니다.';
    case 'auth/cancelled-popup-request':
      return '로그인이 취소되었습니다.';
    case 'auth/popup-blocked':
      return '브라우저에서 로그인 팝업이 차단되었습니다. 팝업 허용 후 다시 시도해 주세요.';
    case 'auth/operation-not-supported-in-this-environment':
      return '현재 환경에서 팝업 로그인이 제한되어 있습니다. 기본 브라우저에서 로그인 후 다시 시도해 주세요.';
    case 'auth/unauthorized-domain': {
      const host =
        typeof window !== 'undefined' && window.location?.hostname
          ? window.location.hostname
          : '현재 도메인';
      return `Firebase Console > Authentication > 설정 > 승인된 도메인에 현재 주소(${host})를 추가해 주세요.`;
    }
    case 'auth/operation-not-allowed':
      return 'Firebase Console에서 Google 로그인 공급업체를 활성화해 주세요.';
    case 'auth/invalid-api-key':
      return 'Firebase API Key가 올바르지 않습니다. 설정값을 확인해 주세요.';
    case 'auth/network-request-failed':
      return '네트워크 연결이 원활하지 않아 Google 로그인에 실패했습니다. 다시 시도해 주세요.';
    default: {
      const base =
        err instanceof Error ? err.message : 'Google 로그인 중 오류가 발생했습니다.';
      return code ? `${base} (${code})` : base;
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [{ config, source }, setConfigInfo] = useState(() => getFirebaseConfigInfo());
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(config));
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [canRetryWithRedirect, setCanRetryWithRedirect] = useState<boolean>(false);
  const signingInRef = useRef(false);
  const accountDeletionInProgressRef = useRef(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    void getRedirectResult(auth).catch((err) => {
      setAuthError(translateFirebaseAuthError(err));
      setCanRetryWithRedirect(false);
    });
    let statusUnsubscribe: (() => void) | null = null;
    let statusFallbackTimer: number | null = null;
    let statusVersion = 0;
    const clearStatusFallback = () => {
      if (statusFallbackTimer !== null) {
        window.clearTimeout(statusFallbackTimer);
        statusFallbackTimer = null;
      }
    };
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        statusVersion += 1;
        clearStatusFallback();
        statusUnsubscribe?.();
        statusUnsubscribe = null;
        if (!nextUser) {
          setUser(null);
          setLoading(false);
          return;
        }

        const db = getFirestoreDb();
        if (!db) {
          setUser(nextUser);
          setLoading(false);
          return;
        }

        // 오프라인/비행기 모드 등에서 revokedAccounts 응답이 지연될 때 로딩 화면이 무한 멈추지 않도록 보호
        const initialDelayMs =
          typeof navigator !== 'undefined' && navigator.onLine === false ? 250 : 2000;
        statusFallbackTimer = window.setTimeout(() => {
          statusFallbackTimer = null;
          setUser(nextUser);
          setLoading(false);
        }, initialDelayMs);

        statusUnsubscribe = onSnapshot(
          doc(db, 'revokedAccounts', nextUser.uid),
          (snapshot) => {
            clearStatusFallback();
            const version = ++statusVersion;
            void (async () => {
              if (snapshot.exists() && !accountDeletionInProgressRef.current) {
                const deletionInProgress = snapshot.get('deletionInProgress') === true;
                const revocationAt = snapshot.get('revocationAt');
                const revokedAt = snapshot.get('revokedAt');
                const deletedAt = snapshot.get('deletedAt');
                let revokedAtSeconds = NaN;
                if (revocationAt instanceof Timestamp) {
                  revokedAtSeconds = revocationAt.seconds;
                } else if (snapshot.get('deletedBy') === nextUser.uid && revokedAt instanceof Timestamp) {
                  revokedAtSeconds = revokedAt.seconds;
                } else if (typeof deletedAt === 'string') {
                  revokedAtSeconds = Math.floor(Date.parse(deletedAt) / 1000);
                }
                if (!deletionInProgress && Number.isFinite(revokedAtSeconds)) {
                  try {
                    const token = await nextUser.getIdTokenResult();
                    if (version !== statusVersion) return;
                    if (
                      typeof token.claims.auth_time === 'number' &&
                      token.claims.auth_time > revokedAtSeconds
                    ) {
                      setUser(nextUser);
                      setLoading(false);
                      return;
                    }
                  } catch (err) {
                    console.error('Failed to check account deletion status:', err);
                    if (version !== statusVersion) return;
                    await signOut(auth);
                    setAuthError('계정 상태를 확인하지 못해 로그아웃되었습니다. 다시 시도해 주세요.');
                    return;
                  }
                }
                if (version !== statusVersion || accountDeletionInProgressRef.current) return;
                await signOut(auth);
                setAuthError(
                  deletionInProgress
                    ? '회원 정보 삭제가 진행 중입니다. 잠시 후 다시 로그인해 주세요.'
                    : '삭제된 계정입니다. 다시 이용하려면 Google 로그인 버튼을 눌러 로그인해 주세요.'
                );
                return;
              }
              setUser(nextUser);
              setLoading(false);
            })().catch((err) => {
              console.error('Failed to sign out deleted account:', err);
              setUser(null);
              setLoading(false);
              setAuthError('계정 로그아웃에 실패했습니다. 다시 시도해 주세요.');
            });
          },
          () => {
            clearStatusFallback();
            statusVersion += 1;
            setUser(nextUser);
            setLoading(false);
          }
        );
      },
      (err) => {
        clearStatusFallback();
        setAuthError(translateFirebaseAuthError(err));
        setLoading(false);
      }
    );
    return () => {
      statusVersion += 1;
      clearStatusFallback();
      statusUnsubscribe?.();
      unsubscribe();
    };
  }, [config]);

  const signInWithGoogle = async (): Promise<boolean> => {
    if (signingInRef.current) return false;
    setAuthError(null);
    setCanRetryWithRedirect(false);
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError('Firebase 설정이 아직 입력되지 않았습니다.');
      return false;
    }
    signingInRef.current = true;
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/popup-closed-by-user'
      ) {
        setCanRetryWithRedirect(true);
      }
      setAuthError(translateFirebaseAuthError(err));
      return false;
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  };

  const signInWithGoogleRedirect = async (): Promise<void> => {
    if (signingInRef.current) return;
    setAuthError(null);
    setCanRetryWithRedirect(false);
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError('Firebase 설정이 아직 입력되지 않았습니다.');
      return;
    }
    signingInRef.current = true;
    setSigningIn(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      signingInRef.current = false;
      setSigningIn(false);
      setAuthError(translateFirebaseAuthError(err));
    }
  };

  const signOutUser = async (): Promise<void> => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
  };

  const prepareAccountDeletion = (): void => {
    const auth = getFirebaseAuth();
    if (!auth?.currentUser) throw new Error('로그인 상태를 확인할 수 없습니다.');
    accountDeletionInProgressRef.current = true;
  };

  const finishAccountDeletion = async (): Promise<void> => {
    const auth = getFirebaseAuth();
    if (!auth?.currentUser) throw new Error('로그인 상태를 확인할 수 없습니다.');
    await signOut(auth);
    accountDeletionInProgressRef.current = false;
  };

  const cancelAccountDeletion = () => {
    accountDeletionInProgressRef.current = false;
  };

  const saveConfigAndReload = (nextConfig: FirebaseOptions) => {
    saveLocalFirebaseConfig(nextConfig);
    setConfigInfo(getFirebaseConfigInfo());
    window.location.reload();
  };

  const resetLocalConfig = () => {
    clearLocalFirebaseConfig();
    setConfigInfo(getFirebaseConfigInfo());
    window.location.reload();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signingIn,
        authError,
        canRetryWithRedirect,
        firebaseReady: Boolean(config),
        configSource: source,
        signInWithGoogle,
        signInWithGoogleRedirect,
        signOutUser,
        prepareAccountDeletion,
        finishAccountDeletion,
        cancelAccountDeletion,
        saveConfigAndReload,
        resetLocalConfig,
        clearAuthError: () => {
          setAuthError(null);
          setCanRetryWithRedirect(false);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
