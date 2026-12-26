const BIOMETRIC_CREDENTIAL_KEY_PREFIX = 'biometric_credential_id';
const BIOMETRIC_PIN_VERSION_KEY_PREFIX = 'biometric_pin_version';
const BIOMETRIC_REREGISTER_PENDING_PREFIX = 'biometric_reregister_pending';

export interface BiometricRegisterResult {
  status: 'success' | 'cancelled' | 'unsupported' | 'error';
  credentialId?: string;
  message?: string;
}

export interface BiometricVerifyResult {
  status: 'success' | 'cancelled' | 'not_registered' | 'unsupported' | 'error';
  message?: string;
}

function getBiometricStorageKey(uid?: string | null): string {
  return uid ? `${BIOMETRIC_CREDENTIAL_KEY_PREFIX}_${uid}` : BIOMETRIC_CREDENTIAL_KEY_PREFIX;
}

function getBiometricPinVersionKey(uid?: string | null): string {
  return uid ? `${BIOMETRIC_PIN_VERSION_KEY_PREFIX}_${uid}` : BIOMETRIC_PIN_VERSION_KEY_PREFIX;
}

function getBiometricReregisterPendingKey(uid?: string | null): string {
  return uid
    ? `${BIOMETRIC_REREGISTER_PENDING_PREFIX}_${uid}`
    : BIOMETRIC_REREGISTER_PENDING_PREFIX;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    view[i] = binary.charCodeAt(i);
  }
  return buffer;
}

function randomChallengeBuffer(byteLength = 32): ArrayBuffer {
  const buffer = new ArrayBuffer(byteLength);
  crypto.getRandomValues(new Uint8Array(buffer));
  return buffer;
}

function utf8Buffer(text: string, maxBytes = 64): ArrayBuffer {
  const encoded = new TextEncoder().encode(text).slice(0, maxBytes);
  const buffer = new ArrayBuffer(encoded.byteLength);
  new Uint8Array(buffer).set(encoded);
  return buffer;
}

export function isWebAuthnApiAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  );
}

export async function isBiometricSupported(): Promise<boolean> {
  if (!isWebAuthnApiAvailable()) return false;
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function getStoredBiometricCredentialId(uid?: string | null): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(getBiometricStorageKey(uid)) || null;
  } catch {
    return null;
  }
}

export function hasBiometricCredential(uid?: string | null): boolean {
  return Boolean(getStoredBiometricCredentialId(uid));
}

export function getStoredBiometricPinVersion(uid?: string | null): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getBiometricPinVersionKey(uid));
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function saveBiometricPinVersion(
  uid: string | null | undefined,
  pinVersion: string | number | null | undefined
): void {
  if (typeof window === 'undefined' || !uid) return;
  if (pinVersion === null || pinVersion === undefined) return;
  const normalized = String(pinVersion).trim();
  if (!normalized) return;
  try {
    window.localStorage.setItem(getBiometricPinVersionKey(uid), normalized);
  } catch {
    // ignore
  }
}

export function isBiometricPinVersionMismatch(
  serverPinVersion: string | number | null | undefined,
  localPinVersion: string | null | undefined
): boolean {
  if (
    serverPinVersion === null ||
    serverPinVersion === undefined ||
    localPinVersion === null ||
    localPinVersion === undefined
  ) {
    return false;
  }
  const serverStr = String(serverPinVersion).trim();
  const localStr = String(localPinVersion).trim();
  if (!serverStr || !localStr) return false;

  if (/^\d+$/.test(serverStr) && /^\d+$/.test(localStr)) {
    return Number(serverStr) !== Number(localStr);
  }
  return serverStr !== localStr;
}

export function hasPendingBiometricReregister(uid?: string | null): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(getBiometricReregisterPendingKey(uid)) === 'true';
  } catch {
    return false;
  }
}

export function setPendingBiometricReregister(
  uid: string | null | undefined,
  pending: boolean
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    if (pending) {
      window.localStorage.setItem(getBiometricReregisterPendingKey(uid), 'true');
    } else {
      window.localStorage.removeItem(getBiometricReregisterPendingKey(uid));
    }
  } catch {
    // ignore
  }
}

export function clearBiometricCredential(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getBiometricStorageKey(uid));
    window.localStorage.removeItem(getBiometricPinVersionKey(uid));
  } catch {
    // ignore
  }
}

export async function registerBiometric(params: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  pinVersion?: string | number | null;
}): Promise<BiometricRegisterResult> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return {
      status: 'unsupported',
      message: '이 기기 또는 브라우저에서는 플랫폼 생체 인증을 지원하지 않습니다.',
    };
  }

  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: randomChallengeBuffer(),
        rp: {
          name: '회선 매니저',
          id: window.location.hostname,
        },
        user: {
          id: utf8Buffer(params.uid),
          name: params.email || params.uid,
          displayName: params.displayName || params.email || '사용자',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return {
        status: 'error',
        message: '생체 인증 등록 응답을 받지 못했습니다.',
      };
    }

    const credentialId = bufferToBase64Url(credential.rawId);
    window.localStorage.setItem(getBiometricStorageKey(params.uid), credentialId);
    saveBiometricPinVersion(params.uid, params.pinVersion);
    setPendingBiometricReregister(params.uid, false);
    return {
      status: 'success',
      credentialId,
    };
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
      return {
        status: 'cancelled',
        message: '생체 인증 등록이 취소되었거나 시간이 초과되었습니다.',
      };
    }
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `생체 인증 등록 중 오류가 발생했습니다: ${err.message}`
          : '생체 인증 등록 중 오류가 발생했습니다.',
    };
  }
}

export async function verifyBiometric(uid?: string | null): Promise<BiometricVerifyResult> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return {
      status: 'unsupported',
      message: '이 기기 또는 브라우저에서는 플랫폼 생체 인증을 지원하지 않습니다.',
    };
  }

  const storedCredentialId = getStoredBiometricCredentialId(uid);
  if (!storedCredentialId) {
    return {
      status: 'not_registered',
      message: '등록된 생체 인증 정보가 없습니다. PIN으로 해제해 주세요.',
    };
  }

  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomChallengeBuffer(),
        rpId: window.location.hostname,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToBuffer(storedCredentialId),
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return {
        status: 'error',
        message: '생체 인증 검증 응답을 받지 못했습니다.',
      };
    }

    return { status: 'success' };
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
      return {
        status: 'cancelled',
        message: '생체 인증이 취소되었습니다. 다시 시도하거나 PIN으로 해제하세요.',
      };
    }
    if (
      err instanceof DOMException &&
      (err.name === 'InvalidStateError' || err.name === 'NotFoundError')
    ) {
      return {
        status: 'error',
        message:
          '이 기기에서 등록된 생체 인증을 사용할 수 없습니다. PIN으로 해제 후 다시 설정해 주세요.',
      };
    }
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `생체 인증 확인 중 오류가 발생했습니다: ${err.message}`
          : '생체 인증 확인 중 오류가 발생했습니다.',
    };
  }
}
