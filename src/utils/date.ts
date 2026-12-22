export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseDateISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(dateStr: string, days: number): string {
  if (!dateStr) return '';
  const date = parseDateISO(dateStr);
  date.setDate(date.getDate() + days);
  return formatDateISO(date);
}

export function addMonthsISO(dateStr: string, months: number): string {
  if (!dateStr) return '';
  const date = parseDateISO(dateStr);
  const originalDay = date.getDate();
  date.setMonth(date.getMonth() + months);
  // 월말 보정 (예: 1월 31일 + 1개월 -> 2월 말일)
  if (date.getDate() < originalDay) {
    date.setDate(0);
  }
  return formatDateISO(date);
}

/**
 * M+3 기준 종료일 계산 (개통월 기준 +3개월 뒤의 말일, 또는 익익익월 말일)
 * 실무에서는 개통월 포함 4개월째 말일(M+3개월 말일) 또는 개통일+93일 중 정책에 따름.
 * 여기서는 개통월 기준 +3개월 말일(예: 1월 15일 개통 -> 4월 30일, M+3개월 말)로 계산.
 */
export function calcMPlusMonthsEndISO(dateStr: string, plusMonths: number): string {
  if (!dateStr) return '';
  const date = parseDateISO(dateStr);
  // M+3 -> 개통월 + 3개월의 마지막 날 (date.getMonth() + plusMonths + 1, day = 0)
  const endOfTargetMonth = new Date(date.getFullYear(), date.getMonth() + plusMonths + 1, 0);
  return formatDateISO(endOfTargetMonth);
}

export function diffDays(fromISO: string, toISO: string): number {
  const from = parseDateISO(fromISO);
  const to = parseDateISO(toISO);
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

/**
 * 오늘 날짜 기준 D-Day 숫자 반환
 * - 양수: 앞으로 남은 일수 (D-5 => 5)
 * - 0: 오늘 (D-Day)
 * - 음수: 지난 일수 (D+3 => -3)
 */
export function getRemainingDays(targetDateISO: string, baseDateISO: string = getTodayISO()): number {
  if (!targetDateISO) return 0;
  return diffDays(baseDateISO, targetDateISO);
}

export function formatDDayLabel(remainingDays: number): string {
  if (remainingDays === 0) return 'D-Day';
  if (remainingDays > 0) return `D-${remainingDays}`;
  return `D+${Math.abs(remainingDays)}`;
}

export function toYearMonth(dateISO: string): string {
  if (!dateISO || dateISO.length < 7) return '';
  return dateISO.slice(0, 7);
}

export function addYearMonths(yearMonth: string, deltaMonths: number): string {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return '';
  const [y, m] = yearMonth.split('-').map(Number);
  const date = new Date(y, m - 1 + deltaMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function enumerateYearMonths(startYM: string, endYM: string, maxCount = 60): string[] {
  if (!/^\d{4}-\d{2}$/.test(startYM) || !/^\d{4}-\d{2}$/.test(endYM)) return [];
  if (startYM > endYM) return [];
  const result: string[] = [];
  let cursor = startYM;
  while (cursor <= endYM && result.length < maxCount) {
    result.push(cursor);
    cursor = addYearMonths(cursor, 1);
  }
  return result;
}

export function getElapsedMonths(startISO: string, endISO: string = getTodayISO()): number {
  const start = parseDateISO(startISO);
  const end = parseDateISO(endISO);
  if (end < start) return 0;
  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  if (end.getDate() >= start.getDate()) {
    months += 1;
  }
  return Math.max(0, months);
}

export function getDaysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

export function isDateWithinYearMonth(startISO: string, endISO: string, targetYearMonth: string): boolean {
  if (!startISO || !targetYearMonth) return false;
  const [ty, tm] = targetYearMonth.split('-').map(Number);
  const monthStart = formatDateISO(new Date(ty, tm - 1, 1));
  const monthEnd = formatDateISO(new Date(ty, tm, 0));
  const effectiveEnd = endISO || '9999-12-31';
  return startISO <= monthEnd && effectiveEnd >= monthStart;
}
