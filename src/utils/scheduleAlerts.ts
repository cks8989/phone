import { CarrierLine, MvnoLine } from '../types/line';
import {
  formatCurrency,
  getCurrentPlanInfo,
  getEffectivePaybacks,
  getPaybackMonths,
  getPayoutDateSortKeyForMonth,
  isNonCashPaybackItem,
} from './calculations';
import { addDaysISO, formatDateISO } from './date';

export const SCHEDULE_ALERT_HOUR = 10;
export const SCHEDULE_ALERT_MINUTE = 0;

export const ADMIN_SAMPLE_CARRIER_ID = 'sample-alert-20261226-carrier';
export const ADMIN_SAMPLE_MVNO_ID = 'sample-alert-20261226-mvno';

export interface ScheduledLineAlert {
  key: string;
  lineType: 'carrier' | 'mvno';
  lineId: string;
  kind:
    | 'plan_change'
    | 'mandatory_end'
    | 'contract_end'
    | 'addon_end'
    | 'mvno_cancellable'
    | 'mvno_payback';
  badgeLabel: string;
  title: string;
  content: string;
  scheduleDate: string; // YYYY-MM-DD
  alertTime: string; // HH:mm
  timestamp: string; // ISO string representing local scheduled time
}

interface RawScheduledEvent extends Omit<ScheduledLineAlert, 'timestamp'> {}

function parseAlertTime(raw?: string): { hour: number; minute: number; label: string } {
  if (raw && /^([01]\d|2[0-3]):([0-5]\d)$/.test(raw.trim())) {
    const [h, m] = raw.trim().split(':').map(Number);
    return {
      hour: h,
      minute: m,
      label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    };
  }
  return {
    hour: SCHEDULE_ALERT_HOUR,
    minute: SCHEDULE_ALERT_MINUTE,
    label: `${String(SCHEDULE_ALERT_HOUR).padStart(2, '0')}:${String(
      SCHEDULE_ALERT_MINUTE
    ).padStart(2, '0')}`,
  };
}

function getCarrierDisplayName(line: CarrierLine): string {
  if (line.carrier === '알뜰폰' && line.mvnoCarrierName?.trim()) {
    return `${line.mvnoCarrierName.trim()}${line.mvnoNetwork ? ` (${line.mvnoNetwork})` : ''}`;
  }
  return line.carrier;
}

function toLocalScheduledISO(dateISO: string, hour: number, minute: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  const local = new Date(y, m - 1, d, hour, minute, 0, 0);
  return local.toISOString();
}

function collectCarrierEvents(lines: CarrierLine[]): RawScheduledEvent[] {
  const events: RawScheduledEvent[] = [];

  for (const line of lines) {
    if (line.status === '해지완료') continue;
    if (line.scheduleAlertEnabled === false) continue;

    const { label: alertTime } = parseAlertTime(line.scheduleAlertTime);
    const carrierLabel = getCarrierDisplayName(line);
    const currentPlan = getCurrentPlanInfo(line);
    const lineSummary = `${line.deviceModel ? `${line.deviceModel} · ` : ''}${currentPlan.planName}${
      line.holderMemo ? ` (${line.holderMemo})` : ''
    }`;

    if (/^\d{4}-\d{2}-\d{2}$/.test(line.planChangeDate)) {
      const minFeeNote =
        (line.planChangeMinFee ?? 0) > 0
          ? ` 최소 유지 요금 ${formatCurrency(line.planChangeMinFee ?? 0)} 이상으로 변경 가능합니다.`
          : '';
      events.push({
        key: `sched_carrier_${line.id}_plan_${line.planChangeDate}_${alertTime}`,
        lineType: 'carrier',
        lineId: line.id,
        kind: 'plan_change',
        badgeLabel: '요금제 하향일',
        title: `[요금제 하향] ${carrierLabel} · ${line.phoneNumber}`,
        content: `오늘(${line.planChangeDate})은 ${lineSummary} 회선의 요금제 하향 가능일입니다.${minFeeNote}`,
        scheduleDate: line.planChangeDate,
        alertTime,
      });
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(line.mandatoryEndDate)) {
      events.push({
        key: `sched_carrier_${line.id}_mandatory_${line.mandatoryEndDate}_${alertTime}`,
        lineType: 'carrier',
        lineId: line.id,
        kind: 'mandatory_end',
        badgeLabel: '회선 유지일',
        title: `[의무유지 종료] ${carrierLabel} · ${line.phoneNumber}`,
        content: `오늘(${line.mandatoryEndDate})은 ${lineSummary} 회선의 의무유지 기간(${line.mandatoryPreset}) 종료일입니다.`,
        scheduleDate: line.mandatoryEndDate,
        alertTime,
      });
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(line.contractEndDate)) {
      events.push({
        key: `sched_carrier_${line.id}_contract_${line.contractEndDate}_${alertTime}`,
        lineType: 'carrier',
        lineId: line.id,
        kind: 'contract_end',
        badgeLabel: '약정 만료일',
        title: `[약정 만료] ${carrierLabel} · ${line.phoneNumber}`,
        content: `오늘(${line.contractEndDate})은 ${lineSummary} 회선의 전체 약정(${line.contractPreset}) 만료일입니다.`,
        scheduleDate: line.contractEndDate,
        alertTime,
      });
    }

    for (const addon of line.addonServices || []) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(addon.endDate)) continue;
      const addonName = addon.name?.trim() || '부가서비스';
      events.push({
        key: `sched_carrier_${line.id}_addon_${addon.id}_${addon.endDate}_${alertTime}`,
        lineType: 'carrier',
        lineId: line.id,
        kind: 'addon_end',
        badgeLabel: '부가서비스 종료',
        title: `[부가서비스 종료] ${addonName} · ${line.phoneNumber}`,
        content: `오늘(${addon.endDate})은 ${carrierLabel} (${line.phoneNumber}) 회선의 "${addonName}" 유지기간 종료일입니다.`,
        scheduleDate: addon.endDate,
        alertTime,
      });
    }
  }

  return events;
}

function collectMvnoEvents(lines: MvnoLine[]): RawScheduledEvent[] {
  const events: RawScheduledEvent[] = [];

  for (const line of lines) {
    if (line.status === '해지완료') continue;
    if (line.scheduleAlertEnabled === false) continue;

    const { label: alertTime } = parseAlertTime(line.scheduleAlertTime);

    if (/^\d{4}-\d{2}-\d{2}$/.test(line.cancellableDate)) {
      events.push({
        key: `sched_mvno_${line.id}_cancellable_${line.cancellableDate}_${alertTime}`,
        lineType: 'mvno',
        lineId: line.id,
        kind: 'mvno_cancellable',
        badgeLabel: '회선 유지일',
        title: `[유지기간 종료] ${line.mvnoName} · ${line.phoneNumber}`,
        content: `오늘(${line.cancellableDate})은 ${line.planName} 회선의 필수 유지기간(${line.maintenanceMonths}개월) 종료·해지 가능일입니다.`,
        scheduleDate: line.cancellableDate,
        alertTime,
      });
    }

    const paybacks = getEffectivePaybacks(line);
    for (const item of paybacks) {
      const receivedSet = new Set(item.receivedMonths || []);
      const months = getPaybackMonths(item, line);
      for (const ym of months) {
        if (receivedSet.has(ym)) continue;
        const payoutDate = getPayoutDateSortKeyForMonth(item, ym);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(payoutDate)) continue;
        const itemTitle = item.title?.trim() || item.paybackType;
        const isNonCash = isNonCashPaybackItem(item);
        const amountLabel = isNonCash
          ? '비현금성 사은품'
          : formatCurrency(Math.max(0, item.amount || 0));

        events.push({
          key: `sched_mvno_${line.id}_payback_${item.id}_${ym}_${payoutDate}_${alertTime}`,
          lineType: 'mvno',
          lineId: line.id,
          kind: 'mvno_payback',
          badgeLabel: '페이백 지급일',
          title: `[페이백 지급 당일] ${line.mvnoName} · ${itemTitle}`,
          content: `오늘(${payoutDate})은 ${line.phoneNumber} (${line.planName}) 회선의 ${ym} ${itemTitle} (${amountLabel}) 지급 예정일입니다.`,
          scheduleDate: payoutDate,
          alertTime,
        });
      }
    }
  }

  return events;
}

/**
 * 등록된 일반·쌀먹 회선에서 당일 설정 시각(기본 오전 10:00) 이후 도래한 알림과
 * 앞으로 예정된 알림 개수를 계산합니다.
 */
export function buildLineScheduleAlerts(params: {
  carrierLines: CarrierLine[];
  mvnoLines: MvnoLine[];
  now?: Date;
}): {
  arrivedAlerts: ScheduledLineAlert[];
  upcomingCount: number;
} {
  const now = params.now ?? new Date();
  const todayISO = formatDateISO(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const allEvents = [
    ...collectCarrierEvents(params.carrierLines),
    ...collectMvnoEvents(params.mvnoLines),
  ];

  const arrivedAlerts: ScheduledLineAlert[] = [];
  let upcomingCount = 0;

  for (const evt of allEvents) {
    const parsed = parseAlertTime(evt.alertTime);
    const triggerMinutes = parsed.hour * 60 + parsed.minute;
    if (evt.scheduleDate === todayISO) {
      if (nowMinutes >= triggerMinutes) {
        arrivedAlerts.push({
          ...evt,
          timestamp: toLocalScheduledISO(evt.scheduleDate, parsed.hour, parsed.minute),
        });
      } else {
        upcomingCount += 1;
      }
    } else if (evt.scheduleDate > todayISO) {
      upcomingCount += 1;
    }
  }

  return { arrivedAlerts, upcomingCount };
}

/**
 * GitHub Actions + FCM 백그라운드 푸시 발송용 비식별 날짜별 알림 건수 맵을 생성합니다.
 * 전화번호·통신사·금액·메모 등 개인정보는 포함하지 않습니다.
 */
export function buildPushScheduleDateMap(params: {
  carrierLines: CarrierLine[];
  mvnoLines: MvnoLine[];
  fromDateISO?: string;
  maxDays?: number;
  maxEntries?: number;
}): Record<string, number> {
  const fromDateISO = params.fromDateISO || formatDateISO(new Date());
  const maxDateISO = addDaysISO(fromDateISO, params.maxDays ?? 365);
  const maxEntries = params.maxEntries ?? 60;

  const allEvents = [
    ...collectCarrierEvents(params.carrierLines),
    ...collectMvnoEvents(params.mvnoLines),
  ];

  const countsByDate = new Map<string, number>();
  for (const evt of allEvents) {
    if (evt.scheduleDate < fromDateISO || evt.scheduleDate > maxDateISO) continue;
    countsByDate.set(evt.scheduleDate, (countsByDate.get(evt.scheduleDate) || 0) + 1);
  }

  const sortedDates = Array.from(countsByDate.keys()).sort().slice(0, maxEntries);
  const result: Record<string, number> = {};
  for (const date of sortedDates) {
    result[date] = countsByDate.get(date) || 0;
  }
  return result;
}
