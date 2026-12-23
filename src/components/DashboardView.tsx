import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Coins,
  Gift,
  PhoneCall,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { CarrierLine, CarrierNetworkType, MvnoLine } from '../types/line';
import {
  calculateCohortProfit,
  calculateMonthlyCashflow,
  estimateCarrierPenalty,
  formatCurrency,
  getCurrentPlanInfo,
  getEffectivePaybacks,
  getPaybackMonths,
  getPayoutDateSortKeyForMonth,
  isNonCashPaybackItem,
  summarizeMvnoPaybacks,
} from '../utils/calculations';
import { getCurrentYearMonth, getRemainingDays, getTodayISO } from '../utils/date';
import { CarrierBadge, DDayBadge } from './common/Badges';
import { InfoPreview } from './InfoPreview';
import { InfoContentItem } from '../types/infoContent';

export type ActiveTab = 'dashboard' | 'carrier' | 'mvno' | 'notices' | 'guide' | 'feedback' | 'admin';

interface DashboardViewProps {
  carrierLines: CarrierLine[];
  mvnoLines: MvnoLine[];
  onNavigate: (tab: ActiveTab) => void;
  contentItems?: InfoContentItem[];
}

interface UpcomingCarrierEventItem {
  id: string;
  title: string;
  subtitle: string;
  eventLabel: string;
  date: string;
  remainingDays: number;
  carrier: CarrierLine['carrier'];
  mvnoCarrierName?: string;
  mvnoNetwork?: CarrierNetworkType;
}

interface UpcomingMvnoPaybackItem {
  id: string;
  mvnoName: string;
  phoneNumber: string;
  planName: string;
  paybackType: string;
  title: string;
  amount: number;
  isNonCash: boolean;
  date: string;
  remainingDays: number;
}

export function DashboardView({
  carrierLines,
  mvnoLines,
  onNavigate,
  contentItems = [],
}: DashboardViewProps) {
  const currentMonth = getCurrentYearMonth();

  // 일반 회선 KPI
  const activeCarrierLines = carrierLines.filter((l) => l.status === '유지중');
  const suspendedCarrierCount = carrierLines.filter((l) => l.status === '정지').length;
  const totalEstimatedPenalty = carrierLines
    .filter((l) => l.status !== '해지완료')
    .reduce((sum, line) => sum + estimateCarrierPenalty(line).effectivePenalty, 0);

  // 쌀먹 회선 KPI
  const activeMvnoLines = mvnoLines.filter((l) => l.status !== '해지완료');
  const currentMonthCashflow = calculateMonthlyCashflow(mvnoLines, currentMonth);
  const currentMonthCohort = calculateCohortProfit(mvnoLines, currentMonth);
  const pendingPaybackLines = mvnoLines.filter(
    (l) => l.status !== '해지완료' && summarizeMvnoPaybacks(l).pendingPaybackAmount > 0
  );
  const pendingPaybackTotal = pendingPaybackLines.reduce(
    (sum, l) => sum + summarizeMvnoPaybacks(l).pendingPaybackAmount,
    0
  );

  // 30일 내 만료/변경 가능 임박 회선 목록 (일반 회선)
  const carrierUpcomingEvents: UpcomingCarrierEventItem[] = [];

  for (const line of carrierLines) {
    if (line.status === '해지완료') continue;
    const planChangeLabel =
      (line.planChangeMinFee ?? 0) > 0
        ? `요금제 하향 가능 (${formatCurrency(line.planChangeMinFee ?? 0)}↑)`
        : '요금제 하향 가능';
    const checks: { label: string; date: string }[] = [
      { label: '의무유지 종료', date: line.mandatoryEndDate },
      { label: planChangeLabel, date: line.planChangeDate },
      { label: '전체약정 만료', date: line.contractEndDate },
    ];
    for (const check of checks) {
      if (!check.date) continue;
      const days = getRemainingDays(check.date);
      if (days >= 0 && days <= 30) {
        carrierUpcomingEvents.push({
          id: `${line.id}-${check.label}`,
          title: line.phoneNumber,
          subtitle: `${line.deviceModel ? `${line.deviceModel} · ` : ''}${
            getCurrentPlanInfo(line).planName
          }${line.holderMemo ? ` · ${line.holderMemo}` : ''}`,
          eventLabel: check.label,
          date: check.date,
          remainingDays: days,
          carrier: line.carrier,
          mvnoCarrierName: line.mvnoCarrierName,
          mvnoNetwork: line.mvnoNetwork,
        });
      }
    }
  }

  carrierUpcomingEvents.sort((a, b) => a.remainingDays - b.remainingDays);

  // 30일 내 미수령 쌀먹 페이백 지급 임박 목록
  const todayISO = getTodayISO();
  const upcomingMvnoPaybacks: UpcomingMvnoPaybackItem[] = [];

  for (const line of mvnoLines) {
    const items = getEffectivePaybacks(line);
    for (const item of items) {
      const receivedSet = new Set(item.receivedMonths || []);
      const months = getPaybackMonths(item, line);
      for (const ym of months) {
        if (receivedSet.has(ym)) continue;
        const payoutDate = getPayoutDateSortKeyForMonth(item, ym);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(payoutDate)) continue;
        const days = getRemainingDays(payoutDate, todayISO);
        if (days >= 0 && days <= 30) {
          const isNonCash = isNonCashPaybackItem(item);
          upcomingMvnoPaybacks.push({
            id: `${line.id}-${item.id}-${ym}`,
            mvnoName: line.mvnoName,
            phoneNumber: line.phoneNumber,
            planName: line.planName,
            paybackType: item.paybackType,
            title: item.title || item.paybackType,
            amount: isNonCash ? 0 : Math.max(0, item.amount || 0),
            isNonCash,
            date: payoutDate,
            remainingDays: days,
          });
        }
      }
    }
  }

  upcomingMvnoPaybacks.sort(
    (a, b) => a.remainingDays - b.remainingDays || a.date.localeCompare(b.date)
  );
  const upcomingMvnoPaybackTotal = upcomingMvnoPaybacks.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  return (
    <div className="space-y-6">
      <InfoPreview onNavigate={onNavigate} contentItems={contentItems} />

      {/* 상단 요약 카드 - 일반 회선 */}
      <section className="space-y-4 rounded-2xl border border-indigo-500/20 bg-slate-950/35 p-3 sm:p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-indigo-400" />
            일반 약정 회선 요약
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('carrier')}
            className="text-xs font-medium text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
          >
            회선관리 바로가기
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-400">유지 중인 일반 회선</span>
              <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
                <PhoneCall className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-100">
                {activeCarrierLines.length}건
              </span>
              {suspendedCarrierCount > 0 && (
                <span className="text-xs text-amber-400 font-medium">
                  (정지 {suspendedCarrierCount}건)
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              전체 등록 {carrierLines.length}건 중 현재 유지중
            </p>
          </div>

          <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-400">당월 해지 시 예상 위약금</span>
              <div className="p-2 rounded-xl bg-rose-500/15 text-rose-400">
                <ShieldAlert className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-rose-400">
                {formatCurrency(totalEstimatedPenalty)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              오늘 기준 추정치 및 수동 입력값 합산
            </p>
          </div>

          <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-400">30일 내 만료·변경 임박</span>
              <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400">
                <CalendarClock className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-100">
                {carrierUpcomingEvents.length}건
              </span>
              {carrierUpcomingEvents.filter((e) => e.remainingDays <= 7).length > 0 && (
                <span className="text-xs font-semibold text-rose-400">
                  7일 이내{' '}
                  {carrierUpcomingEvents.filter((e) => e.remainingDays <= 7).length}건!
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              의무유지·요금제 하향·약정만료 합산
            </p>
          </div>
        </div>

        <section className="bg-slate-900 rounded-2xl border border-slate-800 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h3 className="font-semibold text-slate-100 text-sm sm:text-base">
                일반 회선 임박 일정
              </h3>
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
              {carrierUpcomingEvents.length}건
            </span>
          </div>
          {carrierUpcomingEvents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              30일 이내 일반 회선 일정이 없습니다.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {carrierUpcomingEvents.map((item) => (
                <li
                  key={item.id}
                  onClick={() => onNavigate('carrier')}
                  className="px-5 py-3.5 hover:bg-slate-800/60 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {item.carrier && (
                        <CarrierBadge
                          carrier={item.carrier}
                          mvnoCarrierName={item.mvnoCarrierName}
                          mvnoNetwork={item.mvnoNetwork}
                        />
                      )}
                      <span className="font-semibold text-sm text-slate-100">{item.title}</span>
                      <span className="text-xs font-medium px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                        {item.eventLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 truncate">{item.subtitle}</p>
                  </div>
                  <DDayBadge date={item.date} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>

      {/* 상단 요약 카드 - 쌀먹 회선 */}
      <div className="space-y-4 rounded-2xl border border-emerald-500/20 bg-slate-950/35 p-3 sm:p-4">
        <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-emerald-400" />
            쌀먹(알뜰폰) 회선 요약
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('mvno')}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
          >
            쌀먹회선관리 바로가기
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-400">유지 중인 쌀먹 회선</span>
              <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
                <Smartphone className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-100">{activeMvnoLines.length}건</span>
              <span className="text-xs text-slate-400">
                (해지완료 제외 / 총 {mvnoLines.length}건)
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              유지중 · 지급대기 · 지급완료(미해지) 포함
            </p>
          </div>

          <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-400">
                이번 달({currentMonth}) 예상 순수익
              </span>
              <div className="p-2 rounded-xl bg-sky-500/15 text-sky-400">
                <Coins className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <span
                className={`text-2xl font-bold ${
                  currentMonthCashflow.netCashflow >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {currentMonthCashflow.netCashflow >= 0 ? '+' : ''}
                {formatCurrency(currentMonthCashflow.netCashflow)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              지급월 현금흐름 기준 (가입월 기수 기준:{' '}
              {currentMonthCohort.totalExpectedNetProfit >= 0 ? '+' : ''}
              {formatCurrency(currentMonthCohort.totalExpectedNetProfit)})
            </p>
          </div>

          <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-400">페이백 미수령(지급대기)</span>
              <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400">
                <Gift className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-400">
                {formatCurrency(pendingPaybackTotal)}
              </span>
              <span className="text-sm font-semibold text-slate-300">
                ({pendingPaybackLines.length}회선)
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              지급 여부 미체크 및 해지 전 회선 기준
            </p>
          </div>
        </div>
        </section>

        {/* 30일 내 쌀먹 회선 페이백 지급 임박 일정 */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="w-4 h-4 text-emerald-400 shrink-0" />
              <h3 className="font-semibold text-slate-100 text-sm sm:text-base truncate">
                쌀먹 회선 페이백 지급 임박 일정
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {upcomingMvnoPaybackTotal > 0 && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                  +{formatCurrency(upcomingMvnoPaybackTotal)}
                </span>
              )}
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                {upcomingMvnoPaybacks.length}건
              </span>
            </div>
          </div>

          {upcomingMvnoPaybacks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              30일 이내 지급 예정인 미수령 쌀먹 페이백 일정이 없습니다.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {upcomingMvnoPaybacks.map((item) => (
                <li
                  key={item.id}
                  onClick={() => onNavigate('mvno')}
                  className="px-5 py-3.5 hover:bg-slate-800/60 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {item.mvnoName}
                      </span>
                      <span className="font-semibold text-sm text-slate-100 font-mono">
                        {item.phoneNumber}
                      </span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded ${
                          item.isNonCash
                            ? 'bg-violet-500/15 text-violet-300'
                            : 'bg-indigo-500/15 text-indigo-300'
                        }`}
                      >
                        {item.paybackType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 truncate">
                      {item.title} ·{' '}
                      {item.isNonCash ? '비현금성 (금액 제외)' : formatCurrency(item.amount)} ·{' '}
                      {item.planName}
                    </p>
                  </div>
                  <div className="shrink-0 flex items-center gap-2.5 text-right">
                    {!item.isNonCash && (
                      <span className="hidden sm:inline text-xs font-bold text-emerald-400">
                        +{formatCurrency(item.amount)}
                      </span>
                    )}
                    <DDayBadge date={item.date} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
