import { User } from 'firebase/auth';
import {
  Firestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BackupPayload,
  CarrierLine,
  FeedbackReport,
  FeedbackStatus,
  FeedbackType,
  MemberProfile,
  MvnoLine,
} from '../types/line';
import { InfoContentDraft, InfoContentItem } from '../types/infoContent';
import {
  PinCheckData,
  cacheSessionCryptoKey,
  clearSessionCryptoKey,
  createPinCheck,
  decryptJsonWithKey,
  deriveKeyFromPin,
  encryptJsonWithKey,
  generateSaltBase64,
  isEncryptedPayload,
  isSessionActivityExpired,
  isValidSixDigitPin,
  loadLocalAutoPinLockEnabled,
  loadSessionCryptoKey,
  touchSessionActivity,
  verifyPinCheck,
} from '../utils/crypto';
import {
  getEffectivePaybacks,
  getPaybackMonths,
  summarizeMvnoPaybacks,
} from '../utils/calculations';
import { getCurrentPushDeviceInfo, hashPushToken, triggerGasPushWebhook } from './push';
import { getCurrentYearMonth } from '../utils/date';
import {
  DEFAULT_DISPLAY_SORT_PREFERENCES,
  DisplaySortPreferences,
} from '../utils/sortOrder';
import { getFirestoreDb } from './firebase';

export function subscribeInfoContents(
  onUpdate: (items: InfoContentItem[]) => void,
  onError?: (error: Error) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'infoContents'),
    (snap) => {
      const items = snap.docs
        .map((item) => item.data() as InfoContentItem)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onUpdate(items);
    },
    (error) => onError?.(error)
  );
}

export const PRIMARY_ACCOUNT_EMAIL = 'byongchanjeon@gmail.com';
export const ADMIN_EMAIL = 'byongchanjeon@gmail.com';

export function isAdminUser(user: User | null): boolean {
  return Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);
}

export interface PinStatusInfo {
  pinConfigured: boolean;
  existingCarrierCount: number;
  existingMvnoCount: number;
  pinVersion?: string | number | null;
  pinUpdatedAt?: string | null;
}

export interface InitializeStorageResult {
  carrierLines: CarrierLine[];
  mvnoLines: MvnoLine[];
  pinVersion?: string | number | null;
  migratedFromLocal?: {
    carrierCount: number;
    mvnoCount: number;
  };
}

/**
 * 데이터 접근 계층 (Repository Pattern)
 *
 * - 미로그인 상태: 브라우저 localStorage (`LocalStorageService`)
 * - Google 로그인 상태: Cloud Firestore `users/{uid}/carrierLines`, `users/{uid}/mvnoLines` (`FirestoreStorageService`)
 */
export interface PushDeviceEntry {
  id: string;
  deviceLabel: string;
  platform?: string;
  browser?: string;
  standalone?: boolean;
  updatedAt: string;
  isCurrentDevice: boolean;
}

export interface StorageService {
  // 초기 로드 (계정 상태 초기화 및 byongchanjeon@gmail.com 로컬 데이터 자동 연동)
  initializeIfNeeded(): Promise<InitializeStorageResult>;

  // 일반 약정 회선 CRUD
  getCarrierLines(): Promise<CarrierLine[]>;
  saveCarrierLine(line: CarrierLine): Promise<CarrierLine[]>;
  deleteCarrierLine(id: string): Promise<CarrierLine[]>;

  // 쌀먹(알뜰폰) 회선 CRUD
  getMvnoLines(): Promise<MvnoLine[]>;
  saveMvnoLine(line: MvnoLine): Promise<MvnoLine[]>;
  deleteMvnoLine(id: string): Promise<MvnoLine[]>;

  // 백업(내보내기/가져오기)
  clearAllData(): Promise<{ carrierLines: CarrierLine[]; mvnoLines: MvnoLine[] }>;
  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<{ carrierLines: CarrierLine[]; mvnoLines: MvnoLine[] }>;
}

const STORAGE_KEYS = {
  CARRIER_LINES: 'phone_manage_carrier_lines_v1',
  MVNO_LINES: 'phone_manage_mvno_lines_v1',
  INITIALIZED: 'phone_manage_initialized_v1',
  PAST_PAYBACKS_SETTLED: 'phone_manage_past_paybacks_settled_v1',
  MIGRATED_TO_UID: 'phone_manage_migrated_uid_v1',
} as const;

function settlePastMonthsOnMvnoLines(lines: MvnoLine[], currentMonth: string): MvnoLine[] {
  return lines.map((line) => {
    const items = getEffectivePaybacks(line);
    if (items.length === 0) return line;

    let changed = false;
    const nextItems = items.map((item) => {
      const months = getPaybackMonths(item, line);
      const pastMonths = months.filter((ym) => ym < currentMonth);
      if (pastMonths.length === 0) return item;

      const receivedSet = new Set(item.receivedMonths || []);
      let itemChanged = false;
      for (const ym of pastMonths) {
        if (!receivedSet.has(ym)) {
          receivedSet.add(ym);
          itemChanged = true;
        }
      }
      if (!itemChanged) return item;
      changed = true;
      return { ...item, receivedMonths: Array.from(receivedSet).sort() };
    });

    if (!changed) return line;

    const candidate: MvnoLine = {
      ...line,
      paybacks: nextItems,
      updatedAt: new Date().toISOString(),
    };
    const summary = summarizeMvnoPaybacks(candidate);
    const nextStatus =
      summary.allReceived && (line.status === '유지중' || line.status === '지급대기')
        ? '지급완료'
        : line.status;

    return {
      ...candidate,
      paybackAmount: summary.totalPaybackAmount,
      paybackExpectedMonth: summary.earliestMonth || line.paybackExpectedMonth,
      isPaybackReceived: summary.allReceived,
      status: nextStatus,
    };
  });
}

function safeReadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Failed to read localStorage key "${key}":`, err);
    return fallback;
  }
}

function safeWriteJSON<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export class LocalStorageService implements StorageService {
  async initializeIfNeeded(): Promise<InitializeStorageResult> {
    const initialized = window.localStorage.getItem(STORAGE_KEYS.INITIALIZED);
    if (!initialized) {
      safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, []);
      safeWriteJSON(STORAGE_KEYS.MVNO_LINES, []);
      window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
      window.localStorage.setItem(STORAGE_KEYS.PAST_PAYBACKS_SETTLED, 'true');
      return { carrierLines: [], mvnoLines: [] };
    }

    const carrierLines = safeReadJSON<CarrierLine[]>(STORAGE_KEYS.CARRIER_LINES, []);
    let mvnoLines = safeReadJSON<MvnoLine[]>(STORAGE_KEYS.MVNO_LINES, []);

    if (!window.localStorage.getItem(STORAGE_KEYS.PAST_PAYBACKS_SETTLED)) {
      mvnoLines = settlePastMonthsOnMvnoLines(mvnoLines, getCurrentYearMonth());
      safeWriteJSON(STORAGE_KEYS.MVNO_LINES, mvnoLines);
      window.localStorage.setItem(STORAGE_KEYS.PAST_PAYBACKS_SETTLED, 'true');
    }

    return {
      carrierLines,
      mvnoLines,
    };
  }

  async getCarrierLines(): Promise<CarrierLine[]> {
    return safeReadJSON<CarrierLine[]>(STORAGE_KEYS.CARRIER_LINES, []);
  }

  async saveCarrierLine(line: CarrierLine): Promise<CarrierLine[]> {
    const lines = await this.getCarrierLines();
    const existsIndex = lines.findIndex((item) => item.id === line.id);
    const next =
      existsIndex >= 0
        ? lines.map((item) => (item.id === line.id ? line : item))
        : [line, ...lines];
    safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, next);
    return next;
  }

  async deleteCarrierLine(id: string): Promise<CarrierLine[]> {
    const lines = await this.getCarrierLines();
    const next = lines.filter((item) => item.id !== id);
    safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, next);
    return next;
  }

  async getMvnoLines(): Promise<MvnoLine[]> {
    return safeReadJSON<MvnoLine[]>(STORAGE_KEYS.MVNO_LINES, []);
  }

  async saveMvnoLine(line: MvnoLine): Promise<MvnoLine[]> {
    const lines = await this.getMvnoLines();
    const existsIndex = lines.findIndex((item) => item.id === line.id);
    const next =
      existsIndex >= 0
        ? lines.map((item) => (item.id === line.id ? line : item))
        : [line, ...lines];
    safeWriteJSON(STORAGE_KEYS.MVNO_LINES, next);
    return next;
  }

  async deleteMvnoLine(id: string): Promise<MvnoLine[]> {
    const lines = await this.getMvnoLines();
    const next = lines.filter((item) => item.id !== id);
    safeWriteJSON(STORAGE_KEYS.MVNO_LINES, next);
    return next;
  }

  async clearAllData(): Promise<{ carrierLines: CarrierLine[]; mvnoLines: MvnoLine[] }> {
    safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, []);
    safeWriteJSON(STORAGE_KEYS.MVNO_LINES, []);
    window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    return { carrierLines: [], mvnoLines: [] };
  }

  async exportBackup(): Promise<BackupPayload> {
    const [carrierLines, mvnoLines] = await Promise.all([
      this.getCarrierLines(),
      this.getMvnoLines(),
    ]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      carrierLines,
      mvnoLines,
    };
  }

  async importBackup(
    payload: BackupPayload
  ): Promise<{ carrierLines: CarrierLine[]; mvnoLines: MvnoLine[] }> {
    const carrierLines = Array.isArray(payload.carrierLines) ? payload.carrierLines : [];
    const mvnoLines = Array.isArray(payload.mvnoLines) ? payload.mvnoLines : [];
    safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, carrierLines);
    safeWriteJSON(STORAGE_KEYS.MVNO_LINES, mvnoLines);
    window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    return { carrierLines, mvnoLines };
  }
}

export const localStorageService = new LocalStorageService();

export class PinSessionStaleError extends Error {
  constructor() {
    super('다른 기기에서 보안 PIN이 변경되었습니다. 새 PIN으로 다시 잠금 해제해 주세요.');
    this.name = 'PinSessionStaleError';
  }
}

function getLatestLineCreatedAt(
  carrierLines: Array<Pick<CarrierLine, 'createdAt'>>,
  mvnoLines: Array<Pick<MvnoLine, 'createdAt'>>
): string {
  let latest = '';
  for (const line of carrierLines) {
    if (line.createdAt && line.createdAt > latest) {
      latest = line.createdAt;
    }
  }
  for (const line of mvnoLines) {
    if (line.createdAt && line.createdAt > latest) {
      latest = line.createdAt;
    }
  }
  return latest;
}

function normalizePinVersion(raw: unknown): string | number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim();
  }
  return null;
}

function computeNextPinVersion(currentRaw: unknown): number {
  if (typeof currentRaw === 'number' && Number.isFinite(currentRaw) && currentRaw >= 1) {
    return Math.floor(currentRaw) + 1;
  }
  if (typeof currentRaw === 'string') {
    const trimmed = currentRaw.trim();
    if (/^\d+$/.test(trimmed)) {
      return Number(trimmed) + 1;
    }
    if (trimmed.length > 0) {
      return 2;
    }
  }
  return 1;
}

function toValidIsoTimestamp(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function pickEarliestIsoTimestamp(
  ...candidates: Array<string | null | undefined>
): string | null {
  let earliestMs: number | null = null;
  let earliestIso: string | null = null;
  for (const raw of candidates) {
    const iso = toValidIsoTimestamp(raw);
    if (!iso) continue;
    const ms = new Date(iso).getTime();
    if (earliestMs === null || ms < earliestMs) {
      earliestMs = ms;
      earliestIso = iso;
    }
  }
  return earliestIso;
}

export class FirestoreStorageService implements StorageService {
  private db: Firestore;
  private uid: string;
  private email: string | null;
  private displayName: string | null;
  private photoURL: string | null;
  private authCreatedAt: string | null;
  private cryptoKey: CryptoKey | null = null;
  private lockedMemoryKey: CryptoKey | null = null;
  private pinVersion: string | number | null = null;
  private staleCachedKeyDetected = false;

  constructor(
    db: Firestore,
    uid: string,
    email: string | null,
    displayName: string | null = null,
    photoURL: string | null = null,
    authCreatedAt: string | null = null
  ) {
    this.db = db;
    this.uid = uid;
    this.email = email;
    this.displayName = displayName;
    this.photoURL = photoURL;
    this.authCreatedAt = toValidIsoTimestamp(authCreatedAt);
  }

  private carrierCol() {
    return collection(this.db, 'users', this.uid, 'carrierLines');
  }

  private mvnoCol() {
    return collection(this.db, 'users', this.uid, 'mvnoLines');
  }

  private metaDoc() {
    return doc(this.db, 'users', this.uid, 'meta', 'state');
  }

  private memberDoc() {
    return doc(this.db, 'memberDirectory', this.uid);
  }

  private pushTokensCol(targetUid: string = this.uid) {
    return collection(this.db, 'users', targetUid, 'pushTokens');
  }

  private scheduledPushAlertsCol() {
    return collection(this.db, 'scheduledPushAlerts');
  }

  private pushOutboxCol() {
    return collection(this.db, 'pushOutbox');
  }

  async enqueuePushOutboxEvent(input: {
    type: 'info_broadcast' | 'feedback_submitted' | 'feedback_reply' | 'member_joined' | 'member_withdrawn';
    targetUid?: string;
    title: string;
    body: string;
    tag?: string;
  }): Promise<void> {
    const id = crypto.randomUUID();
    const cleanTitle = input.title.trim().slice(0, 120) || '회선 매니저 · 알림';
    const cleanBody =
      input.body.replace(/\s+/g, ' ').trim().slice(0, 280) ||
      '앱에서 새 알림 내용을 확인해 주세요.';
    await setDoc(
      doc(this.pushOutboxCol(), id),
      stripUndefined({
        id,
        type: input.type,
        senderUid: this.uid,
        targetUid: input.targetUid,
        title: cleanTitle,
        body: cleanBody,
        url: 'https://phone.ckeis.com/',
        tag: input.tag || `${input.type}-${id.slice(0, 8)}`,
        status: 'pending',
        createdAt: new Date().toISOString(),
      })
    );
    void triggerGasPushWebhook(id);
  }

  lockSession(): void {
    this.cryptoKey = null;
    this.lockedMemoryKey = null;
    this.pinVersion = null;
    clearSessionCryptoKey(this.uid);
  }

  hasLockedMemoryKey(): boolean {
    return Boolean(this.lockedMemoryKey);
  }

  getCurrentPinVersion(): string | number | null {
    return this.pinVersion;
  }

  consumeStaleCachedKeyDetected(): boolean {
    const detected = this.staleCachedKeyDetected;
    this.staleCachedKeyDetected = false;
    return detected;
  }

  /**
   * 서버(Firestore)의 최신 pinVersion을 안전하게 조회합니다.
   * 오프라인이나 일시적 네트워크 오류 시에는 null을 반환해 로컬 생체인증이 강제 초기화되지 않게 합니다.
   */
  async fetchServerPinVersion(): Promise<string | number | null> {
    try {
      const metaSnap = await getDoc(this.metaDoc());
      if (!metaSnap.exists()) return null;
      const meta = metaSnap.data() as { pinVersion?: unknown };
      return normalizePinVersion(meta.pinVersion);
    } catch {
      return null;
    }
  }

  /**
   * 메모리에 보유 중인 복호화 키만 메모리 내 잠금 슬롯으로 보관(저장소 평문 저장 없음)하고
   * 활성 복호화 상태 및 저장소 세션 캐시를 잠급니다.
   */
  lockMemoryForBiometric(): boolean {
    const activeKey = this.cryptoKey || this.lockedMemoryKey;
    if (!activeKey) return false;
    this.lockedMemoryKey = activeKey;
    this.cryptoKey = null;
    clearSessionCryptoKey(this.uid);
    return true;
  }

  /**
   * WebAuthn 생체 인증 통과 후 메모리에 보관 중이던 복호화 키로 세션을 재개합니다.
   */
  async resumeMemoryWithBiometric(): Promise<InitializeStorageResult> {
    if (!this.lockedMemoryKey) {
      throw new Error('메모리에 복호화 키가 없습니다. PIN 번호를 입력해 주세요.');
    }
    this.cryptoKey = this.lockedMemoryKey;
    try {
      await this.assertPinVersionCurrent();
      this.lockedMemoryKey = null;
      await cacheSessionCryptoKey(this.uid, this.cryptoKey);
      touchSessionActivity(this.uid);
      return await this.loadUnlockedAndMigrateIfNeeded();
    } catch (err) {
      this.cryptoKey = null;
      throw err;
    }
  }

  updateUserProfile(
    email: string | null,
    displayName: string | null = null,
    photoURL: string | null = null
  ): void {
    this.email = email;
    this.displayName = displayName;
    this.photoURL = photoURL;
  }

  private async assertPinVersionCurrent(): Promise<void> {
    if (!this.cryptoKey) {
      throw new Error('보안 PIN 잠금 해제가 필요합니다.');
    }
    const metaSnap = await getDoc(this.metaDoc());
    if (!metaSnap.exists()) {
      this.lockSession();
      throw new PinSessionStaleError();
    }
    const meta = metaSnap.data() as { pinVersion?: unknown; pinCheck?: PinCheckData };
    const serverPinVersion = normalizePinVersion(meta.pinVersion);
    if (
      this.pinVersion !== null &&
      serverPinVersion !== null &&
      String(serverPinVersion) !== String(this.pinVersion)
    ) {
      this.lockSession();
      throw new PinSessionStaleError();
    }
    if (meta.pinCheck) {
      const valid = await verifyPinCheck(this.uid, meta.pinCheck, this.cryptoKey);
      if (!valid) {
        this.lockSession();
        throw new PinSessionStaleError();
      }
    }
  }

  private async serializeLine<T extends { id: string; updatedAt?: string }>(
    line: T
  ): Promise<Record<string, unknown>> {
    if (!this.cryptoKey) {
      throw new Error('보안 PIN 잠금 해제가 필요합니다.');
    }
    const { iv, ct } = await encryptJsonWithKey(stripUndefined(line), this.cryptoKey);
    return {
      id: line.id,
      v: 1,
      iv,
      ct,
      updatedAt: line.updatedAt || new Date().toISOString(),
    };
  }

  private async deserializeDocs<T>(
    docs: Array<{ data: () => unknown }>
  ): Promise<{ items: T[]; hasPlaintext: boolean }> {
    const items: T[] = [];
    let hasPlaintext = false;

    for (const d of docs) {
      const raw = d.data();
      if (isEncryptedPayload(raw)) {
        if (!this.cryptoKey) {
          throw new Error('보안 PIN 잠금 해제가 필요합니다.');
        }
        const decrypted = await decryptJsonWithKey<T>(raw.iv, raw.ct, this.cryptoKey);
        items.push(decrypted);
      } else {
        hasPlaintext = true;
        items.push(raw as T);
      }
    }

    return { items, hasPlaintext };
  }

  private async recordMemberDirectory(
    counts?: { carrierCount: number; mvnoCount: number },
    pinEnabled?: boolean,
    touchLastLogin = false,
    touchLineActivity = false,
    explicitLastLineRegisteredAt?: string
  ): Promise<{ isNewMember: boolean; isRejoined: boolean } | null> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return null;
    }
    try {
      const nowISO = new Date().toISOString();
      const existingSnap = await getDocFromServer(this.memberDoc());
      const existingData = existingSnap.exists()
        ? (existingSnap.data() as Partial<MemberProfile>)
        : {};
      const isNewMember = !existingSnap.exists();
      const isRejoined = existingData.withdrawn === true;

      const resolvedLastLineRegisteredAt =
        explicitLastLineRegisteredAt !== undefined
          ? explicitLastLineRegisteredAt
          : touchLineActivity
            ? nowISO
            : counts && counts.carrierCount + counts.mvnoCount === 0
              ? ''
              : existingData.lastLineRegisteredAt;

      const resolvedFirstLoginAt =
        pickEarliestIsoTimestamp(existingData.firstLoginAt, this.authCreatedAt) || nowISO;

      const payload: Record<string, unknown> = {
        uid: this.uid,
        email: this.email || existingData.email || '',
        displayName: this.displayName || existingData.displayName || '',
        photoURL: this.photoURL || existingData.photoURL || '',
        firstLoginAt: resolvedFirstLoginAt,
        lastLoginAt: touchLastLogin
          ? nowISO
          : existingData.lastLoginAt || nowISO,
        lastLineRegisteredAt: resolvedLastLineRegisteredAt,
        lastLineUpdatedAt: touchLineActivity
          ? nowISO
          : existingData.lastLineUpdatedAt,
        withdrawn: touchLastLogin ? false : existingData.withdrawn,
        withdrawnAt: touchLastLogin ? '' : existingData.withdrawnAt,
        updatedAt: nowISO,
      };

      if (pinEnabled !== undefined) {
        payload.pinEnabled = pinEnabled;
      } else if (existingData.pinEnabled !== undefined) {
        payload.pinEnabled = existingData.pinEnabled;
      } else {
        payload.pinEnabled = Boolean(this.cryptoKey);
      }

      if (counts) {
        payload.carrierCount = counts.carrierCount;
        payload.mvnoCount = counts.mvnoCount;
      }

      await setDoc(this.memberDoc(), stripUndefined(payload), { merge: true });
      return { isNewMember, isRejoined };
    } catch (err) {
      console.warn('Failed to update memberDirectory:', err);
      return null;
    }
  }

  private async replaceAllLines(
    carrierLines: CarrierLine[],
    mvnoLines: MvnoLine[],
    pinMeta?: {
      pinSalt: string;
      pinCheck: PinCheckData;
      pinVersion: string | number;
      pinUpdatedAt?: string;
    },
    touchLineActivity = false
  ): Promise<void> {
    const [carrierSnap, mvnoSnap] = await Promise.all([
      getDocs(this.carrierCol()),
      getDocs(this.mvnoCol()),
    ]);

    const serializedCarriers = await Promise.all(
      carrierLines.map((line) => this.serializeLine(line))
    );
    const serializedMvnos = await Promise.all(
      mvnoLines.map((line) => this.serializeLine(line))
    );

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const d of carrierSnap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
    for (const d of mvnoSnap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
    for (let i = 0; i < carrierLines.length; i++) {
      ops.push((b) => b.set(doc(this.carrierCol(), carrierLines[i].id), serializedCarriers[i]));
    }
    for (let i = 0; i < mvnoLines.length; i++) {
      ops.push((b) => b.set(doc(this.mvnoCol(), mvnoLines[i].id), serializedMvnos[i]));
    }
    ops.push((b) =>
      b.set(
        this.metaDoc(),
        stripUndefined({
          initialized: true,
          email: this.email || '',
          updatedAt: new Date().toISOString(),
          ...(pinMeta
            ? {
                pinSalt: pinMeta.pinSalt,
                pinCheck: pinMeta.pinCheck,
                pinVersion: pinMeta.pinVersion,
                ...(pinMeta.pinUpdatedAt ? { pinUpdatedAt: pinMeta.pinUpdatedAt } : {}),
              }
            : {}),
        }),
        { merge: true }
      )
    );

    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(this.db);
      for (const op of ops.slice(i, i + CHUNK)) {
        op(batch);
      }
      await batch.commit();
    }

    await this.recordMemberDirectory(
      {
        carrierCount: carrierLines.length,
        mvnoCount: mvnoLines.length,
      },
      undefined,
      false,
      touchLineActivity
    );
  }

  private async readPlaintextLinesWithLocalMigration(): Promise<{
    carrierLines: CarrierLine[];
    mvnoLines: MvnoLine[];
    migratedFromLocal?: { carrierCount: number; mvnoCount: number };
  }> {
    const [carrierSnap, mvnoSnap] = await Promise.all([
      getDocs(this.carrierCol()),
      getDocs(this.mvnoCol()),
    ]);

    const { items: cloudCarriers } = await this.deserializeDocs<CarrierLine>(carrierSnap.docs);
    const { items: cloudMvnos } = await this.deserializeDocs<MvnoLine>(mvnoSnap.docs);

    const isPrimaryUser = this.email?.toLowerCase() === PRIMARY_ACCOUNT_EMAIL;
    const alreadyMigratedLocal =
      window.localStorage.getItem(STORAGE_KEYS.MIGRATED_TO_UID) === this.uid;
    const localInitFlag = window.localStorage.getItem(STORAGE_KEYS.INITIALIZED);

    if (isPrimaryUser && !alreadyMigratedLocal && localInitFlag) {
      const localResult = await localStorageService.initializeIfNeeded();
      const existingCarrierIds = new Set(cloudCarriers.map((l) => l.id));
      const existingMvnoIds = new Set(cloudMvnos.map((l) => l.id));
      const toAddCarriers = localResult.carrierLines.filter(
        (l) => !existingCarrierIds.has(l.id)
      );
      const toAddMvnos = localResult.mvnoLines.filter((l) => !existingMvnoIds.has(l.id));

      window.localStorage.setItem(STORAGE_KEYS.MIGRATED_TO_UID, this.uid);
      safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, []);
      safeWriteJSON(STORAGE_KEYS.MVNO_LINES, []);

      return {
        carrierLines: [...toAddCarriers, ...cloudCarriers],
        mvnoLines: [...toAddMvnos, ...cloudMvnos],
        migratedFromLocal:
          toAddCarriers.length > 0 || toAddMvnos.length > 0
            ? { carrierCount: toAddCarriers.length, mvnoCount: toAddMvnos.length }
            : undefined,
      };
    }

    if (isPrimaryUser && alreadyMigratedLocal) {
      safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, []);
      safeWriteJSON(STORAGE_KEYS.MVNO_LINES, []);
    }

    return {
      carrierLines: cloudCarriers,
      mvnoLines: cloudMvnos,
    };
  }

  async getPinStatus(): Promise<PinStatusInfo> {
    const [metaSnap, carrierSnap, mvnoSnap] = await Promise.all([
      getDoc(this.metaDoc()),
      getDocs(this.carrierCol()),
      getDocs(this.mvnoCol()),
    ]);

    const meta = metaSnap.exists()
      ? (metaSnap.data() as {
          pinSalt?: string;
          pinCheck?: PinCheckData;
          pinVersion?: unknown;
          pinUpdatedAt?: unknown;
        })
      : {};

    const pinConfigured = Boolean(meta.pinSalt && meta.pinCheck);

    // 신규 가입 또는 탈퇴 후 재가입 시에는 6자리 PIN 설정을 마칠 때까지 회원 등록을 보류합니다.
    if (pinConfigured) {
      await this.recordMemberDirectory(
        {
          carrierCount: carrierSnap.size,
          mvnoCount: mvnoSnap.size,
        },
        true,
        true
      );
    }

    return {
      pinConfigured,
      existingCarrierCount: carrierSnap.size,
      existingMvnoCount: mvnoSnap.size,
      pinVersion: normalizePinVersion(meta.pinVersion),
      pinUpdatedAt: typeof meta.pinUpdatedAt === 'string' ? meta.pinUpdatedAt : null,
    };
  }

  async tryAutoUnlockFromSession(options?: {
    allowBiometricOnExpiry?: boolean;
  }): Promise<InitializeStorageResult | 'biometric_pending' | null> {
    const cachedKey = await loadSessionCryptoKey(this.uid);
    if (!cachedKey) return null;

    const metaSnap = await getDoc(this.metaDoc());
    if (!metaSnap.exists()) {
      clearSessionCryptoKey(this.uid);
      return null;
    }

    const meta = metaSnap.data() as {
      pinSalt?: string;
      pinCheck?: PinCheckData;
      pinVersion?: unknown;
    };
    const serverPinVersion = normalizePinVersion(meta.pinVersion);

    if (!meta.pinSalt || !meta.pinCheck) {
      clearSessionCryptoKey(this.uid);
      return null;
    }

    const valid = await verifyPinCheck(this.uid, meta.pinCheck, cachedKey);
    if (!valid) {
      this.staleCachedKeyDetected = true;
      clearSessionCryptoKey(this.uid);
      return null;
    }
    this.staleCachedKeyDetected = false;

    const effectiveAutoLock = loadLocalAutoPinLockEnabled(this.uid);
    if (effectiveAutoLock && isSessionActivityExpired(this.uid)) {
      clearSessionCryptoKey(this.uid);
      if (options?.allowBiometricOnExpiry) {
        this.pinVersion = serverPinVersion;
        this.lockedMemoryKey = cachedKey;
        this.cryptoKey = null;
        return 'biometric_pending';
      }
      return null;
    }

    this.pinVersion = serverPinVersion;
    this.cryptoKey = cachedKey;
    this.lockedMemoryKey = null;
    touchSessionActivity(this.uid);
    return this.loadUnlockedAndMigrateIfNeeded();
  }

  async setupPin(pin: string): Promise<InitializeStorageResult> {
    const beforeMemberSnap = await getDocFromServer(this.memberDoc()).catch(() => null);
    const wasNewMember = beforeMemberSnap ? !beforeMemberSnap.exists() : false;
    const wasRejoined = beforeMemberSnap?.exists()
      ? (beforeMemberSnap.data() as Partial<MemberProfile>).withdrawn === true
      : false;

    const existing = await this.readPlaintextLinesWithLocalMigration();
    const pinSalt = generateSaltBase64();
    const key = await deriveKeyFromPin(pin, pinSalt);
    const pinCheck = await createPinCheck(this.uid, key);
    const pinVersion = 1;
    const pinUpdatedAt = new Date().toISOString();

    this.cryptoKey = key;
    this.lockedMemoryKey = null;
    this.pinVersion = pinVersion;
    await cacheSessionCryptoKey(this.uid, key);
    touchSessionActivity(this.uid);
    await this.replaceAllLines(existing.carrierLines, existing.mvnoLines, {
      pinSalt,
      pinCheck,
      pinVersion,
      pinUpdatedAt,
    });
    const memberStatus = await this.recordMemberDirectory(
      {
        carrierCount: existing.carrierLines.length,
        mvnoCount: existing.mvnoLines.length,
      },
      true,
      true,
      Boolean(existing.migratedFromLocal)
    );

    const isNewMember = beforeMemberSnap ? wasNewMember : Boolean(memberStatus?.isNewMember);
    const isRejoined = beforeMemberSnap ? wasRejoined : Boolean(memberStatus?.isRejoined);

    if (
      (isNewMember || isRejoined) &&
      (this.email || '').toLowerCase() !== PRIMARY_ACCOUNT_EMAIL
    ) {
      const memberLabel = this.displayName
        ? `${this.displayName} (${this.email || this.uid.slice(0, 8)})`
        : this.email || this.uid.slice(0, 8);
      await this.enqueuePushOutboxEvent({
        type: 'member_joined',
        title: isRejoined
          ? '회선 매니저 · 회원 재가입'
          : '회선 매니저 · 신규 회원 가입',
        body: isRejoined
          ? `${memberLabel} 님이 재가입(PIN 설정 완료)했습니다.`
          : `${memberLabel} 님이 신규 가입(PIN 설정 완료)했습니다.`,
        tag: `member-joined-${this.uid.slice(0, 8)}-${Date.now()}`,
      }).catch((err) => {
        console.warn('Failed to enqueue member_joined push:', err);
      });
    }

    return { ...existing, pinVersion };
  }

  async unlockWithPin(pin: string): Promise<InitializeStorageResult> {
    const metaSnap = await getDoc(this.metaDoc());
    if (!metaSnap.exists()) {
      throw new Error('PIN 설정 정보를 찾을 수 없습니다.');
    }
    const meta = metaSnap.data() as {
      pinSalt?: string;
      pinCheck?: PinCheckData;
      pinVersion?: unknown;
    };
    if (!meta.pinSalt || !meta.pinCheck) {
      throw new Error('PIN 설정이 되어 있지 않습니다.');
    }

    const key = await deriveKeyFromPin(pin, meta.pinSalt);
    const valid = await verifyPinCheck(this.uid, meta.pinCheck, key);
    if (!valid) {
      throw new Error('PIN 번호 6자리가 일치하지 않습니다.');
    }

    this.cryptoKey = key;
    this.lockedMemoryKey = null;
    this.pinVersion = normalizePinVersion(meta.pinVersion);
    await cacheSessionCryptoKey(this.uid, key);
    touchSessionActivity(this.uid);
    return this.loadUnlockedAndMigrateIfNeeded();
  }

  async verifyCurrentPin(pin: string): Promise<void> {
    if (!isValidSixDigitPin(pin)) {
      throw new Error('숫자 6자리 PIN 번호를 입력해 주세요.');
    }
    const metaSnap = await getDoc(this.metaDoc());
    if (!metaSnap.exists()) {
      throw new Error('PIN 설정 정보를 찾을 수 없습니다.');
    }
    const meta = metaSnap.data() as {
      pinSalt?: string;
      pinCheck?: PinCheckData;
    };
    if (!meta.pinSalt || !meta.pinCheck) {
      throw new Error('PIN 설정이 되어 있지 않습니다.');
    }
    const key = await deriveKeyFromPin(pin, meta.pinSalt);
    const valid = await verifyPinCheck(this.uid, meta.pinCheck, key);
    if (!valid) {
      throw new Error('현재 PIN 번호 6자리가 일치하지 않습니다.');
    }
  }

  async changePin(currentPin: string, newPin: string): Promise<number> {
    const metaSnap = await getDoc(this.metaDoc());
    if (!metaSnap.exists()) {
      throw new Error('PIN 설정 정보를 찾을 수 없습니다.');
    }
    const meta = metaSnap.data() as {
      pinSalt?: string;
      pinCheck?: PinCheckData;
      pinVersion?: unknown;
    };
    if (!meta.pinSalt || !meta.pinCheck) {
      throw new Error('PIN 설정이 되어 있지 않습니다.');
    }

    const currentKey = await deriveKeyFromPin(currentPin, meta.pinSalt);
    const valid = await verifyPinCheck(this.uid, meta.pinCheck, currentKey);
    if (!valid) {
      throw new Error('현재 PIN 번호 6자리가 일치하지 않습니다.');
    }

    // 다른 기기에서 이미 변경된 최신 상태여도 입력한 currentPin이 최신 pinCheck와 일치하므로 현재 키로 복호화
    this.cryptoKey = currentKey;
    const [carrierSnap, mvnoSnap] = await Promise.all([
      getDocs(this.carrierCol()),
      getDocs(this.mvnoCol()),
    ]);
    const carrierRes = await this.deserializeDocs<CarrierLine>(carrierSnap.docs);
    const mvnoRes = await this.deserializeDocs<MvnoLine>(mvnoSnap.docs);

    const newSalt = generateSaltBase64();
    const newKey = await deriveKeyFromPin(newPin, newSalt);
    const newCheck = await createPinCheck(this.uid, newKey);
    const newPinVersion = computeNextPinVersion(meta.pinVersion);
    const pinUpdatedAt = new Date().toISOString();

    this.cryptoKey = newKey;
    this.lockedMemoryKey = null;
    this.pinVersion = newPinVersion;
    await cacheSessionCryptoKey(this.uid, newKey);
    await this.replaceAllLines(carrierRes.items, mvnoRes.items, {
      pinSalt: newSalt,
      pinCheck: newCheck,
      pinVersion: newPinVersion,
      pinUpdatedAt,
    });
    return newPinVersion;
  }

  async resetPinAndClearAllData(): Promise<void> {
    this.lockSession();
    const [carrierSnap, mvnoSnap, pushTokenSnap, pushScheduleSnap] = await Promise.all([
      getDocs(this.carrierCol()),
      getDocs(this.mvnoCol()),
      getDocs(this.pushTokensCol()),
      getDocs(query(this.scheduledPushAlertsCol(), where('uid', '==', this.uid))),
    ]);

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const d of carrierSnap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
    for (const d of mvnoSnap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
    for (const d of pushTokenSnap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
    for (const d of pushScheduleSnap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
    ops.push((b) => b.delete(this.metaDoc()));

    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(this.db);
      for (const op of ops.slice(i, i + CHUNK)) {
        op(batch);
      }
      await batch.commit();
    }

    await this.recordMemberDirectory({ carrierCount: 0, mvnoCount: 0 }, false, true);
    await this.syncMemberFeatureStatus({
      biometricEnabled: false,
      pushEnabled: false,
      pushTokenCount: 0,
    });
  }

  private async loadUnlockedAndMigrateIfNeeded(): Promise<InitializeStorageResult> {
    const [carrierSnap, mvnoSnap] = await Promise.all([
      getDocs(this.carrierCol()),
      getDocs(this.mvnoCol()),
    ]);

    const carrierRes = await this.deserializeDocs<CarrierLine>(carrierSnap.docs);
    const mvnoRes = await this.deserializeDocs<MvnoLine>(mvnoSnap.docs);

    let carrierLines = carrierRes.items;
    let mvnoLines = mvnoRes.items;
    let migratedFromLocal: { carrierCount: number; mvnoCount: number } | undefined;

    const isPrimaryUser = this.email?.toLowerCase() === PRIMARY_ACCOUNT_EMAIL;
    const alreadyMigratedLocal =
      window.localStorage.getItem(STORAGE_KEYS.MIGRATED_TO_UID) === this.uid;
    const localInitFlag = window.localStorage.getItem(STORAGE_KEYS.INITIALIZED);

    if (isPrimaryUser && !alreadyMigratedLocal && localInitFlag) {
      const localResult = await localStorageService.initializeIfNeeded();
      const existingCarrierIds = new Set(carrierLines.map((l) => l.id));
      const existingMvnoIds = new Set(mvnoLines.map((l) => l.id));
      const toAddCarriers = localResult.carrierLines.filter(
        (l) => !existingCarrierIds.has(l.id)
      );
      const toAddMvnos = localResult.mvnoLines.filter((l) => !existingMvnoIds.has(l.id));
      if (toAddCarriers.length > 0 || toAddMvnos.length > 0) {
        carrierLines = [...toAddCarriers, ...carrierLines];
        mvnoLines = [...toAddMvnos, ...mvnoLines];
        migratedFromLocal = {
          carrierCount: toAddCarriers.length,
          mvnoCount: toAddMvnos.length,
        };
      }
      window.localStorage.setItem(STORAGE_KEYS.MIGRATED_TO_UID, this.uid);
      safeWriteJSON(STORAGE_KEYS.CARRIER_LINES, []);
      safeWriteJSON(STORAGE_KEYS.MVNO_LINES, []);
    }

    const latestCreatedAt = getLatestLineCreatedAt(carrierLines, mvnoLines);

    // 평문 상태 문서가 남아 있거나 로컬에서 추가된 경우 즉시 암호화 저장
    if (carrierRes.hasPlaintext || mvnoRes.hasPlaintext || migratedFromLocal) {
      await this.replaceAllLines(
        carrierLines,
        mvnoLines,
        undefined,
        Boolean(migratedFromLocal)
      );
      if (latestCreatedAt) {
        await this.recordMemberDirectory(
          { carrierCount: carrierLines.length, mvnoCount: mvnoLines.length },
          undefined,
          false,
          false,
          latestCreatedAt
        );
      }
    } else {
      await this.recordMemberDirectory(
        { carrierCount: carrierLines.length, mvnoCount: mvnoLines.length },
        true,
        true,
        false,
        latestCreatedAt
      );
    }

    return {
      carrierLines,
      mvnoLines,
      pinVersion: this.pinVersion,
      migratedFromLocal,
    };
  }

  async initializeIfNeeded(): Promise<InitializeStorageResult> {
    if (!this.cryptoKey) {
      throw new Error('보안 PIN 잠금 해제가 필요합니다.');
    }
    return this.loadUnlockedAndMigrateIfNeeded();
  }

  async syncMemberFeatureStatus(input: {
    biometricEnabled?: boolean;
    pushEnabled?: boolean;
    pushTokenCount?: number;
  }): Promise<void> {
    try {
      const payload: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
      };
      if (input.biometricEnabled !== undefined) {
        payload.biometricEnabled = input.biometricEnabled;
      }
      if (input.pushEnabled !== undefined) {
        payload.pushEnabled = input.pushEnabled;
      }
      if (input.pushTokenCount !== undefined) {
        payload.pushTokenCount = input.pushTokenCount;
      }
      await setDoc(this.memberDoc(), stripUndefined(payload), { merge: true });
    } catch (err) {
      console.warn('Failed to sync member feature status:', err);
    }
  }

  async getAllMembers(): Promise<MemberProfile[]> {
    const snap = await getDocs(collection(this.db, 'memberDirectory'));
    const list = snap.docs
      .map((d) => d.data() as MemberProfile)
      .sort((a, b) => (b.lastLoginAt || '').localeCompare(a.lastLoginAt || ''));

    const missingPushTargets = list.filter(
      (m) => !m.withdrawn && m.pushTokenCount === undefined
    );
    if (missingPushTargets.length > 0) {
      await Promise.allSettled(
        missingPushTargets.map(async (member) => {
          try {
            const tokenSnap = await getDocs(this.pushTokensCol(member.uid));
            member.pushTokenCount = tokenSnap.size;
            if (member.pushEnabled === undefined) {
              member.pushEnabled = tokenSnap.size > 0;
            }
          } catch {
            // ignore individual lookup errors
          }
        })
      );
    }

    return list;
  }

  async saveInfoContent(
    draft: InfoContentDraft,
    existing?: InfoContentItem
  ): Promise<InfoContentItem> {
    if (this.email?.toLowerCase() !== ADMIN_EMAIL) {
      throw new Error('관리자만 공지사항과 이용가이드를 작성할 수 있습니다.');
    }
    const nowISO = new Date().toISOString();
    const item: InfoContentItem = {
      id: existing?.id || crypto.randomUUID(),
      type: draft.type,
      category: draft.category.trim(),
      title: draft.title.trim(),
      content: draft.content.trim(),
      notifyUsers: draft.notifyUsers,
      notificationAt: draft.notifyUsers ? nowISO : existing?.notificationAt,
      createdAt: existing?.createdAt || nowISO,
      updatedAt: nowISO,
    };
    if (!item.category || !item.title || !item.content) {
      throw new Error('말머리, 제목, 내용을 모두 입력해 주세요.');
    }
    await setDoc(doc(this.db, 'infoContents', item.id), stripUndefined(item));
    if (draft.sendPush) {
      await this.enqueuePushOutboxEvent({
        type: 'info_broadcast',
        title: `[${item.category}] ${item.title}`,
        body: item.content,
        tag: `info-${item.id}-${Date.now()}`,
      }).catch((err) => {
        console.warn('Failed to enqueue info push:', err);
      });
    }
    return item;
  }

  async deleteInfoContent(id: string): Promise<void> {
    if (this.email?.toLowerCase() !== ADMIN_EMAIL) {
      throw new Error('관리자만 공지사항과 이용가이드를 삭제할 수 있습니다.');
    }
    await deleteDoc(doc(this.db, 'infoContents', id));
  }

  async deleteMember(memberUid: string): Promise<void> {
    if (!memberUid || memberUid === this.uid) {
      throw new Error('관리자 본인 계정은 목록에서 삭제할 수 없습니다.');
    }
    if (this.email?.toLowerCase() !== ADMIN_EMAIL) {
      throw new Error('관리자만 회원 데이터를 삭제할 수 있습니다.');
    }

    await setDoc(
      doc(this.db, 'revokedAccounts', memberUid),
      {
        uid: memberUid,
        deletedAt: new Date().toISOString(),
        deletedBy: this.uid,
        revocationAt: serverTimestamp(),
        deletionInProgress: true,
      },
      { merge: true }
    );

    const [carrierSnap, mvnoSnap, metaSnap, feedbackSnap, pushTokenSnap, pushScheduleSnap] =
      await Promise.all([
        getDocs(collection(this.db, 'users', memberUid, 'carrierLines')),
        getDocs(collection(this.db, 'users', memberUid, 'mvnoLines')),
        getDocs(collection(this.db, 'users', memberUid, 'meta')),
        getDocs(query(collection(this.db, 'feedbackReports'), where('uid', '==', memberUid))),
        getDocs(this.pushTokensCol(memberUid)),
        getDocs(query(this.scheduledPushAlertsCol(), where('uid', '==', memberUid))),
      ]);

    const documentRefs = [
      ...carrierSnap.docs.map((item) => item.ref),
      ...mvnoSnap.docs.map((item) => item.ref),
      ...metaSnap.docs.map((item) => item.ref),
      ...feedbackSnap.docs.map((item) => item.ref),
      ...pushTokenSnap.docs.map((item) => item.ref),
      ...pushScheduleSnap.docs.map((item) => item.ref),
      doc(this.db, 'memberDirectory', memberUid),
    ];

    for (let offset = 0; offset < documentRefs.length; offset += 450) {
      const batch = writeBatch(this.db);
      for (const ref of documentRefs.slice(offset, offset + 450)) {
        batch.delete(ref);
      }
      if (offset + 450 >= documentRefs.length) {
        batch.update(doc(this.db, 'revokedAccounts', memberUid), {
          revocationAt: serverTimestamp(),
          deletionInProgress: false,
        });
      }
      await batch.commit();
    }
  }

  async deleteOwnAccountData(): Promise<void> {
    const nowISO = new Date().toISOString();
    await setDoc(
      doc(this.db, 'revokedAccounts', this.uid),
      {
        uid: this.uid,
        deletedAt: nowISO,
        deletedBy: this.uid,
        revokedAt: serverTimestamp(),
        revocationAt: serverTimestamp(),
        deletionInProgress: true,
      },
      { merge: true }
    );

    const [carrierSnap, mvnoSnap, metaSnap, feedbackSnap, pushTokenSnap, pushScheduleSnap] =
      await Promise.all([
        getDocs(this.carrierCol()),
        getDocs(this.mvnoCol()),
        getDocs(collection(this.db, 'users', this.uid, 'meta')),
        getDocs(query(this.feedbackCol(), where('uid', '==', this.uid))),
        getDocs(this.pushTokensCol()),
        getDocs(query(this.scheduledPushAlertsCol(), where('uid', '==', this.uid))),
      ]);
    const documentRefs = [
      ...carrierSnap.docs.map((item) => item.ref),
      ...mvnoSnap.docs.map((item) => item.ref),
      ...metaSnap.docs.map((item) => item.ref),
      ...feedbackSnap.docs.map((item) => item.ref),
      ...pushTokenSnap.docs.map((item) => item.ref),
      ...pushScheduleSnap.docs.map((item) => item.ref),
    ];

    const memberRecord = stripUndefined({
      uid: this.uid,
      email: this.email || '',
      displayName: this.displayName || '',
      photoURL: this.photoURL || '',
      pinEnabled: false,
      biometricEnabled: false,
      pushEnabled: false,
      pushTokenCount: 0,
      carrierCount: 0,
      mvnoCount: 0,
      lastLineRegisteredAt: '',
      withdrawn: true,
      withdrawnAt: nowISO,
      updatedAt: nowISO,
    });

    if (documentRefs.length === 0) {
      const batch = writeBatch(this.db);
      batch.set(doc(this.db, 'memberDirectory', this.uid), memberRecord, { merge: true });
      batch.update(doc(this.db, 'revokedAccounts', this.uid), {
        revokedAt: serverTimestamp(),
        revocationAt: serverTimestamp(),
        deletionInProgress: false,
      });
      await batch.commit();
    } else {
      for (let offset = 0; offset < documentRefs.length; offset += 450) {
        const batch = writeBatch(this.db);
        for (const ref of documentRefs.slice(offset, offset + 450)) {
          batch.delete(ref);
        }
        if (offset + 450 >= documentRefs.length) {
          batch.set(doc(this.db, 'memberDirectory', this.uid), memberRecord, { merge: true });
          batch.update(doc(this.db, 'revokedAccounts', this.uid), {
            revokedAt: serverTimestamp(),
            revocationAt: serverTimestamp(),
            deletionInProgress: false,
          });
        }
        await batch.commit();
      }
    }

    if ((this.email || '').toLowerCase() !== PRIMARY_ACCOUNT_EMAIL) {
      const memberLabel = this.displayName
        ? `${this.displayName} (${this.email || this.uid.slice(0, 8)})`
        : this.email || this.uid.slice(0, 8);
      await this.enqueuePushOutboxEvent({
        type: 'member_withdrawn',
        title: '회선 매니저 · 회원 탈퇴',
        body: `${memberLabel} 님이 회원 탈퇴했습니다. (삭제된 회선: 일반 ${carrierSnap.size}건 · 쌀먹 ${mvnoSnap.size}건)`,
        tag: `member-withdrawn-${this.uid.slice(0, 8)}-${Date.now()}`,
      }).catch((err) => {
        console.warn('Failed to enqueue member_withdrawn push:', err);
      });
    }
  }

  private feedbackCol() {
    return collection(this.db, 'feedbackReports');
  }

  async getMyFeedbackReports(): Promise<FeedbackReport[]> {
    const q = query(this.feedbackCol(), where('uid', '==', this.uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as FeedbackReport)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async getAllFeedbackReports(): Promise<FeedbackReport[]> {
    const snap = await getDocs(this.feedbackCol());
    return snap.docs
      .map((d) => d.data() as FeedbackReport)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async createFeedbackReport(input: {
    type: FeedbackType;
    title: string;
    content: string;
    sendPush?: boolean;
  }): Promise<FeedbackReport> {
    const nowISO = new Date().toISOString();
    const report: FeedbackReport = {
      id: crypto.randomUUID(),
      uid: this.uid,
      email: this.email || '',
      displayName: this.displayName || '',
      type: input.type,
      title: input.title.trim(),
      content: input.content.trim(),
      status: '접수대기',
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    await setDoc(doc(this.feedbackCol(), report.id), stripUndefined(report));

    const isSenderAdmin = this.email?.toLowerCase() === ADMIN_EMAIL;
    if (!isSenderAdmin) {
      await this.enqueuePushOutboxEvent({
        type: 'feedback_submitted',
        title: `새 ${report.type} 접수`,
        body: `${report.displayName || report.email || '회원'}: ${report.title}`,
        tag: `feedback-new-${report.id}`,
      }).catch((err) => {
        console.warn('Failed to enqueue admin feedback push:', err);
      });
    } else if (input.sendPush) {
      await this.enqueuePushOutboxEvent({
        type: 'info_broadcast',
        title: `[${report.type}] ${report.title}`,
        body: report.content,
        tag: `feedback-admin-${report.id}`,
      }).catch((err) => {
        console.warn('Failed to enqueue feedback broadcast push:', err);
      });
    }

    return report;
  }

  async replyFeedbackReport(
    id: string,
    status: FeedbackStatus,
    adminReply: string,
    options?: {
      sendPush?: boolean;
      targetUid?: string;
      reportTitle?: string;
    }
  ): Promise<void> {
    const nowISO = new Date().toISOString();
    const trimmedReply = adminReply.trim();
    await setDoc(
      doc(this.feedbackCol(), id),
      stripUndefined({
        status,
        adminReply: trimmedReply,
        repliedAt: trimmedReply ? nowISO : '',
        updatedAt: nowISO,
      }),
      { merge: true }
    );

    if (
      options?.sendPush &&
      options.targetUid &&
      this.email?.toLowerCase() === ADMIN_EMAIL
    ) {
      await this.enqueuePushOutboxEvent({
        type: 'feedback_reply',
        targetUid: options.targetUid,
        title: `문의하신 "${options.reportTitle || '제보'}" ${trimmedReply ? '답변 등록' : `상태: ${status}`}`,
        body: trimmedReply || `처리 상태가 "${status}"(으)로 변경되었습니다.`,
        tag: `feedback-reply-${id}-${Date.now()}`,
      }).catch((err) => {
        console.warn('Failed to enqueue feedback reply push:', err);
      });
    }
  }

  async deleteFeedbackReport(id: string): Promise<void> {
    await deleteDoc(doc(this.feedbackCol(), id));
  }

  subscribeFeedbackReports(
    isAdmin: boolean,
    onUpdate: (reports: FeedbackReport[]) => void
  ): () => void {
    const q = isAdmin
      ? this.feedbackCol()
      : query(this.feedbackCol(), where('uid', '==', this.uid));

    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as FeedbackReport)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        onUpdate(list);
      },
      (err) => {
        console.warn('Feedback subscription error:', err);
      }
    );
  }

  async getSeenNotificationKeys(): Promise<string[]> {
    try {
      const snap = await getDoc(this.metaDoc());
      if (!snap.exists()) return [];
      const data = snap.data() as { seenNotificationKeys?: unknown };
      return Array.isArray(data.seenNotificationKeys)
        ? (data.seenNotificationKeys as string[])
        : [];
    } catch {
      return [];
    }
  }

  async markNotificationsSeen(keys: string[]): Promise<string[]> {
    const existing = await this.getSeenNotificationKeys();
    const mergedSet = new Set([...existing, ...keys]);
    const merged = Array.from(mergedSet).slice(-200);
    await setDoc(
      this.metaDoc(),
      stripUndefined({
        seenNotificationKeys: merged,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return merged;
  }

  async getDisplaySortPreferences(): Promise<DisplaySortPreferences | null> {
    try {
      const snap = await getDoc(this.metaDoc());
      if (!snap.exists()) return null;
      const data = snap.data() as { displaySortPrefs?: Partial<DisplaySortPreferences> };
      if (!data.displaySortPrefs || typeof data.displaySortPrefs !== 'object') return null;
      const p = data.displaySortPrefs;
      return {
        carrierSortMode: p.carrierSortMode || DEFAULT_DISPLAY_SORT_PREFERENCES.carrierSortMode,
        mvnoSortMode: p.mvnoSortMode || DEFAULT_DISPLAY_SORT_PREFERENCES.mvnoSortMode,
        carrierCustomOrder: Array.isArray(p.carrierCustomOrder)
          ? p.carrierCustomOrder.filter((v): v is string => typeof v === 'string')
          : [],
        mvnoCustomOrder: Array.isArray(p.mvnoCustomOrder)
          ? p.mvnoCustomOrder.filter((v): v is string => typeof v === 'string')
          : [],
      };
    } catch {
      return null;
    }
  }

  async saveDisplaySortPreferences(prefs: DisplaySortPreferences): Promise<void> {
    await setDoc(
      this.metaDoc(),
      stripUndefined({
        displaySortPrefs: prefs,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
  }

  async savePushToken(token: string): Promise<void> {
    const tokenId = await hashPushToken(token);
    const deviceInfo = getCurrentPushDeviceInfo();
    await setDoc(
      doc(this.pushTokensCol(), tokenId),
      {
        token,
        deviceLabel: deviceInfo.deviceLabel,
        platform: deviceInfo.platform,
        browser: deviceInfo.browser,
        standalone: deviceInfo.standalone,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    const tokenCount = await this.getPushTokenCount();
    await this.syncMemberFeatureStatus({
      pushEnabled: tokenCount > 0,
      pushTokenCount: tokenCount,
    });
  }

  async getPushDevices(currentToken?: string | null): Promise<PushDeviceEntry[]> {
    const snap = await getDocsFromServer(this.pushTokensCol());
    const currentTokenId = currentToken ? await hashPushToken(currentToken) : null;
    const items: PushDeviceEntry[] = snap.docs.map((d) => {
      const data = d.data() as {
        deviceLabel?: unknown;
        platform?: unknown;
        browser?: unknown;
        standalone?: unknown;
        updatedAt?: unknown;
      };
      return {
        id: d.id,
        deviceLabel:
          typeof data.deviceLabel === 'string' && data.deviceLabel.trim()
            ? data.deviceLabel.trim()
            : '기존 등록 기기',
        platform: typeof data.platform === 'string' ? data.platform : undefined,
        browser: typeof data.browser === 'string' ? data.browser : undefined,
        standalone: typeof data.standalone === 'boolean' ? data.standalone : undefined,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
        isCurrentDevice: Boolean(currentTokenId && d.id === currentTokenId),
      };
    });
    return items.sort((a, b) => {
      if (a.isCurrentDevice !== b.isCurrentDevice) return a.isCurrentDevice ? -1 : 1;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
  }

  async removePushTokenById(tokenId: string): Promise<number> {
    await deleteDoc(doc(this.pushTokensCol(), tokenId));
    const tokenCount = await this.getPushTokenCount();
    await this.syncMemberFeatureStatus({
      pushEnabled: tokenCount > 0,
      pushTokenCount: tokenCount,
    });
    return tokenCount;
  }

  async removePushToken(token?: string): Promise<void> {
    if (token) {
      const tokenId = await hashPushToken(token);
      await deleteDoc(doc(this.pushTokensCol(), tokenId));
      const tokenCount = await this.getPushTokenCount();
      await this.syncMemberFeatureStatus({
        pushEnabled: tokenCount > 0,
        pushTokenCount: tokenCount,
      });
      return;
    }
    const snap = await getDocs(this.pushTokensCol());
    if (snap.empty) {
      await this.syncMemberFeatureStatus({ pushEnabled: false, pushTokenCount: 0 });
      return;
    }
    const batch = writeBatch(this.db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    await this.syncMemberFeatureStatus({ pushEnabled: false, pushTokenCount: 0 });
  }

  async getPushTokenCount(): Promise<number> {
    try {
      const snap = await getDocs(this.pushTokensCol());
      return snap.size;
    } catch {
      return 0;
    }
  }

  /**
   * 서버 기준으로 현재 기기의 푸시 토큰 존재 여부 및 전체 토큰 수를 조회합니다.
   * 오프라인이거나 서버 조회에 실패하면 verified: false를 반환해 오탐을 방지합니다.
   */
  async checkPushTokenStatus(storedToken?: string | null): Promise<{
    verified: boolean;
    tokenCount: number;
    hasStoredToken: boolean;
  }> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { verified: false, tokenCount: 0, hasStoredToken: true };
    }
    try {
      const snap = await getDocsFromServer(this.pushTokensCol());
      let hasStoredToken = false;
      if (storedToken) {
        const tokenId = await hashPushToken(storedToken);
        hasStoredToken = snap.docs.some((d) => d.id === tokenId);
      }
      return {
        verified: true,
        tokenCount: snap.size,
        hasStoredToken,
      };
    } catch {
      return { verified: false, tokenCount: 0, hasStoredToken: true };
    }
  }

  /**
   * 비식별 날짜별 일정 건수만 `scheduledPushAlerts/{uid}_{date}`에 동기화합니다.
   * 개인정보(전화번호·금액·요금제·메모)는 전혀 기록하지 않습니다.
   */
  async syncScheduledPushAlerts(
    dateCounts: Record<string, number>,
    enabled: boolean
  ): Promise<void> {
    const existingSnap = await getDocs(
      query(this.scheduledPushAlertsCol(), where('uid', '==', this.uid))
    );

    const existingMap = new Map<string, { ref: (typeof existingSnap.docs)[number]['ref']; count: number }>();
    for (const d of existingSnap.docs) {
      const data = d.data() as { date?: unknown; count?: unknown };
      if (typeof data.date === 'string') {
        existingMap.set(data.date, {
          ref: d.ref,
          count: typeof data.count === 'number' ? data.count : 0,
        });
      }
    }

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    const targetEntries = enabled ? Object.entries(dateCounts) : [];
    const targetDates = new Set(targetEntries.map(([date]) => date));

    for (const d of existingSnap.docs) {
      const data = d.data() as { date?: unknown };
      const dateStr = typeof data.date === 'string' ? data.date : '';
      if (!enabled || !dateStr || !targetDates.has(dateStr)) {
        ops.push((b) => b.delete(d.ref));
      }
    }

    if (enabled) {
      const nowISO = new Date().toISOString();
      for (const [date, count] of targetEntries) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || count <= 0) continue;
        const existing = existingMap.get(date);
        if (existing && existing.count === count) continue;
        const docRef = doc(this.scheduledPushAlertsCol(), `${this.uid}_${date}`);
        ops.push((b) =>
          b.set(
            docRef,
            {
              uid: this.uid,
              date,
              count,
              updatedAt: nowISO,
            },
            { merge: true }
          )
        );
      }
    }

    if (ops.length === 0) return;

    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(this.db);
      for (const op of ops.slice(i, i + CHUNK)) {
        op(batch);
      }
      await batch.commit();
    }
  }

  async getCarrierLines(): Promise<CarrierLine[]> {
    await this.assertPinVersionCurrent();
    const snap = await getDocs(this.carrierCol());
    const { items } = await this.deserializeDocs<CarrierLine>(snap.docs);
    return items;
  }

  async saveCarrierLine(line: CarrierLine): Promise<CarrierLine[]> {
    await this.assertPinVersionCurrent();
    const lineRef = doc(this.carrierCol(), line.id);
    const existingSnap = await getDoc(lineRef);
    const isNewLine = !existingSnap.exists();
    const encrypted = await this.serializeLine(line);
    await setDoc(lineRef, encrypted);
    const all = await this.getCarrierLines();
    const mvnoSnap = await getDocs(this.mvnoCol());
    await this.recordMemberDirectory(
      {
        carrierCount: all.length,
        mvnoCount: mvnoSnap.size,
      },
      undefined,
      false,
      isNewLine,
      isNewLine ? line.createdAt || new Date().toISOString() : undefined
    );
    return all;
  }

  async deleteCarrierLine(id: string): Promise<CarrierLine[]> {
    await this.assertPinVersionCurrent();
    await deleteDoc(doc(this.carrierCol(), id));
    const all = await this.getCarrierLines();
    const mvnoSnap = await getDocs(this.mvnoCol());
    await this.recordMemberDirectory({
      carrierCount: all.length,
      mvnoCount: mvnoSnap.size,
    });
    return all;
  }

  async getMvnoLines(): Promise<MvnoLine[]> {
    await this.assertPinVersionCurrent();
    const snap = await getDocs(this.mvnoCol());
    const { items } = await this.deserializeDocs<MvnoLine>(snap.docs);
    return items;
  }

  async saveMvnoLine(line: MvnoLine): Promise<MvnoLine[]> {
    await this.assertPinVersionCurrent();
    const lineRef = doc(this.mvnoCol(), line.id);
    const existingSnap = await getDoc(lineRef);
    const isNewLine = !existingSnap.exists();
    const encrypted = await this.serializeLine(line);
    await setDoc(lineRef, encrypted);
    const all = await this.getMvnoLines();
    const carrierSnap = await getDocs(this.carrierCol());
    await this.recordMemberDirectory(
      {
        carrierCount: carrierSnap.size,
        mvnoCount: all.length,
      },
      undefined,
      false,
      isNewLine,
      isNewLine ? line.createdAt || new Date().toISOString() : undefined
    );
    return all;
  }

  async deleteMvnoLine(id: string): Promise<MvnoLine[]> {
    await this.assertPinVersionCurrent();
    await deleteDoc(doc(this.mvnoCol(), id));
    const all = await this.getMvnoLines();
    const carrierSnap = await getDocs(this.carrierCol());
    await this.recordMemberDirectory({
      carrierCount: carrierSnap.size,
      mvnoCount: all.length,
    });
    return all;
  }

  async clearAllData(): Promise<{ carrierLines: CarrierLine[]; mvnoLines: MvnoLine[] }> {
    await this.assertPinVersionCurrent();
    await this.replaceAllLines([], []);
    return { carrierLines: [], mvnoLines: [] };
  }

  async exportBackup(): Promise<BackupPayload> {
    const [carrierLines, mvnoLines] = await Promise.all([
      this.getCarrierLines(),
      this.getMvnoLines(),
    ]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      carrierLines,
      mvnoLines,
    };
  }

  async importBackup(
    payload: BackupPayload
  ): Promise<{ carrierLines: CarrierLine[]; mvnoLines: MvnoLine[] }> {
    await this.assertPinVersionCurrent();
    const carrierLines = Array.isArray(payload.carrierLines) ? payload.carrierLines : [];
    const mvnoLines = Array.isArray(payload.mvnoLines) ? payload.mvnoLines : [];
    const [existingCarrierSnap, existingMvnoSnap] = await Promise.all([
      getDocs(this.carrierCol()),
      getDocs(this.mvnoCol()),
    ]);
    const existingCarrierIds = new Set(existingCarrierSnap.docs.map((d) => d.id));
    const existingMvnoIds = new Set(existingMvnoSnap.docs.map((d) => d.id));
    const hasNewLine =
      carrierLines.some((l) => !existingCarrierIds.has(l.id)) ||
      mvnoLines.some((l) => !existingMvnoIds.has(l.id));
    await this.replaceAllLines(carrierLines, mvnoLines, undefined, hasNewLine);
    return { carrierLines, mvnoLines };
  }
}

export function createStorageService(user: User | null): StorageService {
  if (user) {
    const db = getFirestoreDb();
    if (db) {
      return new FirestoreStorageService(
        db,
        user.uid,
        user.email,
        user.displayName,
        user.photoURL,
        user.metadata?.creationTime || null
      );
    }
  }
  return localStorageService;
}

export const storageService: StorageService = localStorageService;
