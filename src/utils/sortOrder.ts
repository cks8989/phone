import { CarrierLine, MvnoLine } from '../types/line';
import {
  calculateCarrierMaintenanceCost,
  calculateMvnoMetrics,
  estimateCarrierPenalty,
  summarizeMvnoPaybacks,
} from './calculations';
import { getTodayISO } from './date';

export type CarrierSortMode =
  | 'openDateDesc'
  | 'openDateAsc'
  | 'soonestDateAsc'
  | 'penaltyDesc'
  | 'penaltyAsc'
  | 'netCostAsc'
  | 'carrierPhoneAsc'
  | 'custom';

export type MvnoSortMode =
  | 'joinDateDesc'
  | 'joinDateAsc'
  | 'cancellableAsc'
  | 'netProfitDesc'
  | 'netProfitAsc'
  | 'pendingPaybackDesc'
  | 'mvnoPhoneAsc'
  | 'custom';

export interface DisplaySortPreferences {
  carrierSortMode: CarrierSortMode;
  mvnoSortMode: MvnoSortMode;
  carrierCustomOrder: string[];
  mvnoCustomOrder: string[];
}

export const DEFAULT_DISPLAY_SORT_PREFERENCES: DisplaySortPreferences = {
  carrierSortMode: 'openDateDesc',
  mvnoSortMode: 'joinDateDesc',
  carrierCustomOrder: [],
  mvnoCustomOrder: [],
};

const DISPLAY_PREFS_STORAGE_KEY = 'phone_manage_display_sort_prefs_v1';

export const CARRIER_SORT_OPTIONS: { value: CarrierSortMode; label: string }[] = [
  { value: 'openDateDesc', label: '정렬: 개통일 최신순' },
  { value: 'openDateAsc', label: '정렬: 개통일 오래된순' },
  { value: 'soonestDateAsc', label: '정렬: 의무·하향 임박순' },
  { value: 'penaltyDesc', label: '정렬: 예상 위약금 높은순' },
  { value: 'penaltyAsc', label: '정렬: 예상 위약금 낮은순' },
  { value: 'netCostAsc', label: '정렬: 누적 순유지비 낮은순' },
  { value: 'carrierPhoneAsc', label: '정렬: 통신사 · 번호순' },
  { value: 'custom', label: '정렬: 직접 순서 지정' },
];

export const MVNO_SORT_OPTIONS: { value: MvnoSortMode; label: string }[] = [
  { value: 'joinDateDesc', label: '정렬: 가입일 최신순' },
  { value: 'joinDateAsc', label: '정렬: 가입일 오래된순' },
  { value: 'cancellableAsc', label: '정렬: 해지 가능일 임박순' },
  { value: 'netProfitDesc', label: '정렬: 예상 순수익 높은순' },
  { value: 'netProfitAsc', label: '정렬: 예상 순수익 낮은순' },
  { value: 'pendingPaybackDesc', label: '정렬: 미수령 페이백 많은순' },
  { value: 'mvnoPhoneAsc', label: '정렬: 통신사 · 번호순' },
  { value: 'custom', label: '정렬: 직접 순서 지정' },
];

export function loadLocalDisplaySortPreferences(): DisplaySortPreferences {
  if (typeof window === 'undefined') return DEFAULT_DISPLAY_SORT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_DISPLAY_SORT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<DisplaySortPreferences>;
    return {
      carrierSortMode: CARRIER_SORT_OPTIONS.some((o) => o.value === parsed.carrierSortMode)
        ? (parsed.carrierSortMode as CarrierSortMode)
        : 'openDateDesc',
      mvnoSortMode: MVNO_SORT_OPTIONS.some((o) => o.value === parsed.mvnoSortMode)
        ? (parsed.mvnoSortMode as MvnoSortMode)
        : 'joinDateDesc',
      carrierCustomOrder: Array.isArray(parsed.carrierCustomOrder)
        ? parsed.carrierCustomOrder.filter((v): v is string => typeof v === 'string')
        : [],
      mvnoCustomOrder: Array.isArray(parsed.mvnoCustomOrder)
        ? parsed.mvnoCustomOrder.filter((v): v is string => typeof v === 'string')
        : [],
    };
  } catch {
    return DEFAULT_DISPLAY_SORT_PREFERENCES;
  }
}

export function saveLocalDisplaySortPreferences(prefs: DisplaySortPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISPLAY_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

/**
 * 전체 회선 ID 배열과 사용자 지정 순서 배열을 병합합니다.
 * 기존 customOrder에 없던 신규 회선은 fallbackOrderedIds 기준 순서대로 앞/뒤에 자연스럽게 배치됩니다.
 */
export function buildMergedCustomOrder(
  fallbackOrderedIds: string[],
  customOrder: string[]
): string[] {
  const validSet = new Set(fallbackOrderedIds);
  const seen = new Set<string>();
  const kept: string[] = [];

  for (const id of customOrder) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id);
      kept.push(id);
    }
  }

  const missing = fallbackOrderedIds.filter((id) => !seen.has(id));
  return [...missing, ...kept];
}

/**
 * 보이는(필터된) 목록 내 sourceId를 targetId 위치(또는 위/아래 한 칸)로 이동시킨 전체 customOrder를 반환합니다.
 */
export function reorderIdsRelativeToTarget(
  allOrderedIds: string[],
  sourceId: string,
  targetId: string,
  placeAfter: boolean
): string[] {
  if (sourceId === targetId) return allOrderedIds;
  const next = allOrderedIds.filter((id) => id !== sourceId);
  const targetIdx = next.indexOf(targetId);
  if (targetIdx === -1) return allOrderedIds;
  const insertAt = placeAfter ? targetIdx + 1 : targetIdx;
  next.splice(insertAt, 0, sourceId);
  return next;
}

function getCarrierNextMilestoneDate(line: CarrierLine, todayISO: string): string {
  if (line.status === '해지완료') return '9999-99-99';
  const candidates = [line.mandatoryEndDate, line.planChangeDate, line.contractEndDate]
    .filter((d): d is string => Boolean(d))
    .sort();
  if (candidates.length === 0) return '9999-99-99';
  const upcoming = candidates.find((d) => d >= todayISO);
  return upcoming ?? `9998-${candidates[0]}`;
}

function getCarrierLabelForSort(line: CarrierLine): string {
  if (line.carrier === '알뜰폰' && line.mvnoCarrierName?.trim()) {
    return line.mvnoCarrierName.trim();
  }
  return line.carrier;
}

export function sortCarrierLines(
  lines: CarrierLine[],
  mode: CarrierSortMode,
  customOrder: string[]
): CarrierLine[] {
  const defaultSorted = [...lines].sort(
    (a, b) => b.openDate.localeCompare(a.openDate) || b.createdAt.localeCompare(a.createdAt)
  );

  if (mode === 'openDateDesc') return defaultSorted;
  if (mode === 'openDateAsc') {
    return [...lines].sort(
      (a, b) => a.openDate.localeCompare(b.openDate) || a.createdAt.localeCompare(b.createdAt)
    );
  }
  if (mode === 'soonestDateAsc') {
    const today = getTodayISO();
    return [...defaultSorted].sort((a, b) =>
      getCarrierNextMilestoneDate(a, today).localeCompare(getCarrierNextMilestoneDate(b, today))
    );
  }
  if (mode === 'penaltyDesc') {
    return [...defaultSorted].sort(
      (a, b) =>
        estimateCarrierPenalty(b).effectivePenalty - estimateCarrierPenalty(a).effectivePenalty
    );
  }
  if (mode === 'penaltyAsc') {
    return [...defaultSorted].sort(
      (a, b) =>
        estimateCarrierPenalty(a).effectivePenalty - estimateCarrierPenalty(b).effectivePenalty
    );
  }
  if (mode === 'netCostAsc') {
    return [...defaultSorted].sort(
      (a, b) =>
        calculateCarrierMaintenanceCost(a).netMaintenanceCost -
        calculateCarrierMaintenanceCost(b).netMaintenanceCost
    );
  }
  if (mode === 'carrierPhoneAsc') {
    return [...defaultSorted].sort(
      (a, b) =>
        getCarrierLabelForSort(a).localeCompare(getCarrierLabelForSort(b), 'ko') ||
        a.phoneNumber.localeCompare(b.phoneNumber)
    );
  }

  // custom order
  const mergedIds = buildMergedCustomOrder(
    defaultSorted.map((l) => l.id),
    customOrder
  );
  const rank = new Map(mergedIds.map((id, idx) => [id, idx]));
  return [...defaultSorted].sort(
    (a, b) => (rank.get(a.id) ?? 999999) - (rank.get(b.id) ?? 999999)
  );
}

function getMvnoCancellableSortKey(line: MvnoLine, todayISO: string): string {
  if (line.status === '해지완료') return '9999-99-99';
  if (!line.cancellableDate) return '9999-99-98';
  if (line.cancellableDate >= todayISO) return `0-${line.cancellableDate}`;
  return `1-${line.cancellableDate}`;
}

export function sortMvnoLines(
  lines: MvnoLine[],
  mode: MvnoSortMode,
  customOrder: string[]
): MvnoLine[] {
  const defaultSorted = [...lines].sort(
    (a, b) => b.joinDate.localeCompare(a.joinDate) || b.createdAt.localeCompare(a.createdAt)
  );

  if (mode === 'joinDateDesc') return defaultSorted;
  if (mode === 'joinDateAsc') {
    return [...lines].sort(
      (a, b) => a.joinDate.localeCompare(b.joinDate) || a.createdAt.localeCompare(b.createdAt)
    );
  }
  if (mode === 'cancellableAsc') {
    const today = getTodayISO();
    return [...defaultSorted].sort((a, b) =>
      getMvnoCancellableSortKey(a, today).localeCompare(getMvnoCancellableSortKey(b, today))
    );
  }
  if (mode === 'netProfitDesc') {
    return [...defaultSorted].sort(
      (a, b) =>
        calculateMvnoMetrics(b).expectedNetProfit - calculateMvnoMetrics(a).expectedNetProfit
    );
  }
  if (mode === 'netProfitAsc') {
    return [...defaultSorted].sort(
      (a, b) =>
        calculateMvnoMetrics(a).expectedNetProfit - calculateMvnoMetrics(b).expectedNetProfit
    );
  }
  if (mode === 'pendingPaybackDesc') {
    return [...defaultSorted].sort(
      (a, b) =>
        summarizeMvnoPaybacks(b).pendingPaybackAmount -
        summarizeMvnoPaybacks(a).pendingPaybackAmount
    );
  }
  if (mode === 'mvnoPhoneAsc') {
    return [...defaultSorted].sort(
      (a, b) =>
        a.mvnoName.localeCompare(b.mvnoName, 'ko') || a.phoneNumber.localeCompare(b.phoneNumber)
    );
  }

  // custom order
  const mergedIds = buildMergedCustomOrder(
    defaultSorted.map((l) => l.id),
    customOrder
  );
  const rank = new Map(mergedIds.map((id, idx) => [id, idx]));
  return [...defaultSorted].sort(
    (a, b) => (rank.get(a.id) ?? 999999) - (rank.get(b.id) ?? 999999)
  );
}
