import React, { createContext, useContext, useEffect, useState } from 'react';
import { FirebaseOptions } from 'firebase/app';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  FirebaseConfigSource,
  clearLocalFirebaseConfig,
  getFirebaseAuth,
  getFirebaseConfigInfo,
  googleProvider,
  saveLocalFirebaseConfig,
} from '../services/firebase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authError: string | null;
  firebaseReady: boolean;
  configSource: FirebaseConfigSource;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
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
    case 'auth/popup-blocked':
      return '브라우저에서 로그인 팝업이 차단되었습니다. 팝업 허용 후 다시 시도해 주세요.';
    case 'auth/unauthorized-domain':
      return 'Firebase Console > Authentication > 설정 > 승인된 도메인에 현재 주소(localhost)를 추가해 주세요.';
    case 'auth/operation-not-allowed':
      return 'Firebase Console에서 Google 로그인 공급업체를 활성화해 주세요.';
    case 'auth/invalid-api-key':
      return 'Firebase API Key가 올바르지 않습니다. 설정값을 확인해 주세요.';
    default:
      return err instanceof Error ? err.message : 'Google 로그인 중 오류가 발생했습니다.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [{ config, source }, setConfigInfo] = useState(() => getFirebaseConfigInfo());
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(config));
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setLoading(false);
      },
      (err) => {
        setAuthError(translateFirebaseAuthError(err));
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [config]);

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthError(null);
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError('Firebase 설정이 아직 입력되지 않았습니다.');
      return false;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      setAuthError(translateFirebaseAuthError(err));
      return false;
    }
  };

  const signOutUser = async (): Promise<void> => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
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
        authError,
        firebaseReady: Boolean(config),
        configSource: source,
        signInWithGoogle,
        signOutUser,
        saveConfigAndReload,
        resetLocalConfig,
        clearAuthError: () => setAuthError(null),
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
