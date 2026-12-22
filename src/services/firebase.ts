import { FirebaseApp, FirebaseOptions, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

const LOCAL_CONFIG_KEY = 'phone_manage_firebase_config_v1';

export type FirebaseConfigSource = 'env' | 'local' | 'none';

function readEnvConfig(): FirebaseOptions | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();

  if (!apiKey || !authDomain || !projectId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || undefined,
  };
}

export function readLocalFirebaseConfig(): FirebaseOptions | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirebaseOptions;
    if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getFirebaseConfigInfo(): {
  config: FirebaseOptions | null;
  source: FirebaseConfigSource;
} {
  const envConfig = readEnvConfig();
  if (envConfig) {
    return { config: envConfig, source: 'env' };
  }
  const localConfig = readLocalFirebaseConfig();
  if (localConfig) {
    return { config: localConfig, source: 'local' };
  }
  return { config: null, source: 'none' };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfigInfo().config !== null;
}

export function saveLocalFirebaseConfig(config: FirebaseOptions): void {
  window.localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(config));
}

export function clearLocalFirebaseConfig(): void {
  window.localStorage.removeItem(LOCAL_CONFIG_KEY);
}

export function getFirebaseApp(): FirebaseApp | null {
  const { config } = getFirebaseConfigInfo();
  if (!config) return null;
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp(config);
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  return getAuth(app);
}

export function getFirestoreDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  return getFirestore(app);
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});
