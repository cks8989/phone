const PBKDF2_ITERATIONS = 150_000;
const PIN_CHECK_MAGIC = 'PHONE_MANAGE_E2EE_V1';
const ENCRYPTED_BACKUP_FORMAT = 'phone-manage-encrypted-backup';
const ENCRYPTED_BACKUP_MAGIC = 'PHONE_MANAGE_BACKUP_V2';
const SESSION_STORAGE_PREFIX = 'phone_manage_e2ee_jwk_v1_';
const SESSION_ACTIVITY_PREFIX = 'phone_manage_e2ee_activity_v1_';
const AUTO_PIN_LOCK_PREFIX = 'phone_manage_auto_pin_lock_v1_';
export const PIN_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

export interface EncryptedPayload {
  id: string;
  v: 1;
  iv: string;
  ct: string;
  updatedAt?: string;
}

export interface PinCheckData {
  iv: string;
  ct: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export function isValidSixDigitPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function generateSaltBase64(): string {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return bytesToBase64(salt);
}

export async function deriveKeyFromPin(pin: string, saltBase64: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const saltBytes = base64ToBytes(saltBase64);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(saltBytes),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJsonWithKey(
  value: unknown,
  key: CryptoKey
): Promise<{ iv: string; ct: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    encoded
  );
  return {
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptJsonWithKey<T>(
  ivBase64: string,
  ctBase64: string,
  key: CryptoKey
): Promise<T> {
  const iv = base64ToBytes(ivBase64);
  const ct = base64ToBytes(ctBase64);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ct)
  );
  const decoded = new TextDecoder().decode(plainBuffer);
  return JSON.parse(decoded) as T;
}

export async function createPinCheck(uid: string, key: CryptoKey): Promise<PinCheckData> {
  return encryptJsonWithKey({ magic: PIN_CHECK_MAGIC, uid }, key);
}

export async function verifyPinCheck(
  uid: string,
  pinCheck: PinCheckData,
  key: CryptoKey
): Promise<boolean> {
  try {
    const parsed = await decryptJsonWithKey<{ magic?: string; uid?: string }>(
      pinCheck.iv,
      pinCheck.ct,
      key
    );
    return parsed?.magic === PIN_CHECK_MAGIC && parsed?.uid === uid;
  } catch {
    return false;
  }
}

export function isEncryptedPayload(docData: unknown): docData is EncryptedPayload {
  if (!docData || typeof docData !== 'object') return false;
  const record = docData as Record<string, unknown>;
  return typeof record.iv === 'string' && typeof record.ct === 'string' && record.v === 1;
}

export async function cacheSessionCryptoKey(uid: string, key: CryptoKey): Promise<void> {
  try {
    const jwk = await crypto.subtle.exportKey('jwk', key);
    window.localStorage.setItem(`${SESSION_STORAGE_PREFIX}${uid}`, JSON.stringify(jwk));
    touchSessionActivity(uid);
  } catch {
    // localStorage 사용 불가 환경에서는 메모리 키만 유지
  }
}

export async function loadSessionCryptoKey(uid: string): Promise<CryptoKey | null> {
  try {
    const raw =
      window.localStorage.getItem(`${SESSION_STORAGE_PREFIX}${uid}`) ||
      window.sessionStorage.getItem(`${SESSION_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const jwk = JSON.parse(raw) as JsonWebKey;
    return await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  } catch {
    return null;
  }
}

export function touchSessionActivity(uid: string, timestampMs: number = Date.now()): void {
  try {
    window.localStorage.setItem(`${SESSION_ACTIVITY_PREFIX}${uid}`, String(timestampMs));
  } catch {
    // ignore
  }
}

export function getSessionActivityTimestamp(uid: string): number | null {
  try {
    const raw =
      window.localStorage.getItem(`${SESSION_ACTIVITY_PREFIX}${uid}`) ||
      window.sessionStorage.getItem(`${SESSION_ACTIVITY_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function isSessionActivityExpired(
  uid: string,
  maxIdleMs: number = PIN_IDLE_TIMEOUT_MS
): boolean {
  const ts = getSessionActivityTimestamp(uid);
  if (ts === null) return true;
  return Date.now() - ts >= maxIdleMs;
}

export function clearSessionCryptoKey(uid?: string): void {
  const clearFromStorage = (storage: Storage) => {
    if (uid) {
      storage.removeItem(`${SESSION_STORAGE_PREFIX}${uid}`);
      storage.removeItem(`${SESSION_ACTIVITY_PREFIX}${uid}`);
      return;
    }
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (
        k &&
        (k.startsWith(SESSION_STORAGE_PREFIX) || k.startsWith(SESSION_ACTIVITY_PREFIX))
      ) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      storage.removeItem(k);
    }
  };

  try {
    clearFromStorage(window.localStorage);
  } catch {
    // ignore
  }
  try {
    clearFromStorage(window.sessionStorage);
  } catch {
    // ignore
  }
}

export function loadLocalAutoPinLockEnabled(uid?: string | null): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(`${AUTO_PIN_LOCK_PREFIX}${uid}`) === 'true';
  } catch {
    return false;
  }
}

export function saveLocalAutoPinLockEnabled(
  uid: string | null | undefined,
  enabled: boolean
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${AUTO_PIN_LOCK_PREFIX}${uid}`, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export interface EncryptedBackupPayload {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  version: 2;
  encrypted: true;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ct: string;
  exportedAt: string;
}

export function isEncryptedBackupPayload(value: unknown): value is EncryptedBackupPayload {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    r.format === ENCRYPTED_BACKUP_FORMAT &&
    r.version === 2 &&
    r.encrypted === true &&
    typeof r.salt === 'string' &&
    typeof r.iv === 'string' &&
    typeof r.ct === 'string'
  );
}

export async function encryptBackupPayload<T>(
  payload: T,
  pin: string
): Promise<EncryptedBackupPayload> {
  if (!isValidSixDigitPin(pin)) {
    throw new Error('숫자 6자리 PIN 번호를 입력해 주세요.');
  }
  const salt = generateSaltBase64();
  const key = await deriveKeyFromPin(pin, salt);
  const { iv, ct } = await encryptJsonWithKey(
    { magic: ENCRYPTED_BACKUP_MAGIC, payload },
    key
  );
  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    version: 2,
    encrypted: true,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt,
    iv,
    ct,
    exportedAt: new Date().toISOString(),
  };
}

export async function decryptBackupPayload<T>(
  encrypted: EncryptedBackupPayload,
  pin: string
): Promise<T> {
  if (!isValidSixDigitPin(pin)) {
    throw new Error('숫자 6자리 PIN 번호를 입력해 주세요.');
  }
  const key = await deriveKeyFromPin(pin, encrypted.salt);
  const parsed = await decryptJsonWithKey<{ magic?: string; payload?: T }>(
    encrypted.iv,
    encrypted.ct,
    key
  );
  if (parsed?.magic !== ENCRYPTED_BACKUP_MAGIC || !parsed.payload) {
    throw new Error('백업 파일 복호화 검증에 실패했습니다.');
  }
  return parsed.payload;
}
