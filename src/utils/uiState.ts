import type { CarrierLineStatus, CarrierType, MvnoLineStatus } from '../types/line';

export type PersistedTab =
  | 'dashboard'
  | 'carrier'
  | 'mvno'
  | 'mypage'
  | 'notices'
  | 'guide'
  | 'about'
  | 'privacy'
  | 'feedback'
  | 'admin';
export type PersistedLifecycleFilter = 'active' | 'terminated' | 'all';
export type PersistedMvnoProfitMode = 'cashflow' | 'cohort';

export interface CarrierUiState {
  search: string;
  lifecycleFilter: PersistedLifecycleFilter;
  statusFilter: '전체' | CarrierLineStatus;
  carrierFilter: '전체' | CarrierType;
}

export interface MvnoUiState {
  profitMode: PersistedMvnoProfitMode;
  search: string;
  lifecycleFilter: PersistedLifecycleFilter;
  statusFilter: '전체' | MvnoLineStatus;
}

interface StoredUiSnapshot {
  activeTab: PersistedTab;
  scrollByTab: Partial<Record<PersistedTab, { y: number; updatedAt: number }>>;
  carrier: CarrierUiState;
  mvno: MvnoUiState;
  updatedAt: number;
}

const UI_STATE_STORAGE_KEY = 'phone_manage_ui_state_v1';
const SCROLL_RESTORE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간
const ACTIVE_TAB_RESTORE_TTL_MS = 60 * 60 * 1000; // 1시간 미사용 후 대시보드로 시작

const VALID_TABS: ReadonlySet<PersistedTab> = new Set([
  'dashboard',
  'carrier',
  'mvno',
  'mypage',
  'notices',
  'guide',
  'about',
  'privacy',
  'feedback',
  'admin',
]);
const VALID_LIFECYCLES: ReadonlySet<PersistedLifecycleFilter> = new Set(['active', 'terminated', 'all']);

function getDefaultSnapshot(): StoredUiSnapshot {
  return {
    activeTab: 'dashboard',
    scrollByTab: {},
    carrier: {
      search: '',
      lifecycleFilter: 'active',
      statusFilter: '전체',
      carrierFilter: '전체',
    },
    mvno: {
      profitMode: 'cashflow',
      search: '',
      lifecycleFilter: 'active',
      statusFilter: '전체',
    },
    updatedAt: Date.now(),
  };
}

function readSnapshot(): StoredUiSnapshot {
  const fallback = getDefaultSnapshot();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(UI_STATE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredUiSnapshot>;
    const activeTab = VALID_TABS.has(parsed.activeTab as PersistedTab)
      ? (parsed.activeTab as PersistedTab)
      : 'dashboard';

    const carrier = parsed.carrier;
    const mvno = parsed.mvno;
    return {
      activeTab,
      scrollByTab: parsed.scrollByTab && typeof parsed.scrollByTab === 'object' ? parsed.scrollByTab : {},
      carrier: {
        search: typeof carrier?.search === 'string' ? carrier.search : '',
        lifecycleFilter: VALID_LIFECYCLES.has(carrier?.lifecycleFilter as PersistedLifecycleFilter)
          ? (carrier!.lifecycleFilter as PersistedLifecycleFilter)
          : 'active',
        statusFilter:
          carrier?.statusFilter === '유지중' ||
          carrier?.statusFilter === '정지' ||
          carrier?.statusFilter === '해지완료'
            ? carrier.statusFilter
            : '전체',
        carrierFilter:
          carrier?.carrierFilter === 'SKT' ||
          carrier?.carrierFilter === 'KT' ||
          carrier?.carrierFilter === 'LGU+' ||
          carrier?.carrierFilter === '알뜰폰'
            ? carrier.carrierFilter
            : '전체',
      },
      mvno: {
        profitMode: mvno?.profitMode === 'cohort' ? 'cohort' : 'cashflow',
        search: typeof mvno?.search === 'string' ? mvno.search : '',
        lifecycleFilter: VALID_LIFECYCLES.has(mvno?.lifecycleFilter as PersistedLifecycleFilter)
          ? (mvno!.lifecycleFilter as PersistedLifecycleFilter)
          : 'active',
        statusFilter:
          mvno?.statusFilter === '유지중' ||
          mvno?.statusFilter === '지급대기' ||
          mvno?.statusFilter === '지급완료' ||
          mvno?.statusFilter === '해지완료'
            ? mvno.statusFilter
            : '전체',
      },
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return fallback;
  }
}

function writeSnapshot(snapshot: StoredUiSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    snapshot.updatedAt = Date.now();
    window.localStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
}

export function loadSavedActiveTab(): PersistedTab {
  const snapshot = readSnapshot();
  if (Date.now() - snapshot.updatedAt > ACTIVE_TAB_RESTORE_TTL_MS) {
    return 'dashboard';
  }
  return snapshot.activeTab;
}

export function saveActiveTab(tab: PersistedTab): void {
  const snapshot = readSnapshot();
  snapshot.activeTab = tab;
  writeSnapshot(snapshot);
}

export function loadSavedScrollY(tab: PersistedTab): number {
  const entry = readSnapshot().scrollByTab?.[tab];
  if (!entry || typeof entry.y !== 'number' || typeof entry.updatedAt !== 'number') {
    return 0;
  }
  if (Date.now() - entry.updatedAt > SCROLL_RESTORE_TTL_MS) {
    return 0;
  }
  return Math.max(0, Math.round(entry.y));
}

export function saveScrollY(tab: PersistedTab, y: number): void {
  const snapshot = readSnapshot();
  snapshot.scrollByTab = {
    ...snapshot.scrollByTab,
    [tab]: { y: Math.max(0, Math.round(y)), updatedAt: Date.now() },
  };
  writeSnapshot(snapshot);
}

export function loadCarrierUiState(): CarrierUiState {
  return readSnapshot().carrier;
}

export function saveCarrierUiState(state: CarrierUiState): void {
  const snapshot = readSnapshot();
  snapshot.carrier = state;
  writeSnapshot(snapshot);
}

export function loadMvnoUiState(): MvnoUiState {
  return readSnapshot().mvno;
}

export function saveMvnoUiState(state: MvnoUiState): void {
  const snapshot = readSnapshot();
  snapshot.mvno = state;
  writeSnapshot(snapshot);
}

export function clearAllUiState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(UI_STATE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
