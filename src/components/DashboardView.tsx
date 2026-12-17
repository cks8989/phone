import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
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
  summarizeMvnoPaybacks,
} from '../utils/calculations';
import { addYearMonths, getCurrentYearMonth, getRemainingDays } from '../utils/date';
import { CarrierBadge, DDayBadge } from './common/Badges';
import { MonthlyPaybackRows } from './MonthlyPaybackList';

export type ActiveTab = 'dashboard' | 'carrier' | 'mvno' | 'admin';

interface DashboardViewProps {
  carrierLines: CarrierLine[];
  mvnoLines: MvnoLine[];
  onNavigate: (tab: ActiveTab) => void;
  onToggleMvnoPayback: (line: MvnoLine, itemId?: string, yearMonth?: string) => void;
}

interface UpcomingEventItem {
  id: string;
  source: 'carrier' | 'mvno';
  title: string;
  subtitle: string;
  eventLabel: string;
  date: string;
  remainingDays: number;
  carrier?: CarrierLine['carrier'];
  mvnoCarrierName?: string;
  mvnoNetwork?: CarrierNetworkType;
}

export function DashboardView({
  carrierLines,
  mvnoLines,
  onNavigate,
  onToggleMvnoPayback,
}: DashboardViewProps) {
  const currentMonth = getCurrentYearMonth();
  const [selectedPaybackMonth, setSelectedPaybackMonth] = useState<string>(currentMonth);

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

  // 선택 월 기준 페이백 지급 내역 (수령완료/미수령 모두 목록 유지)
  const selectedMonthCashflow = calculateMonthlyCashflow(mvnoLines, selectedPaybackMonth);
  const selectedMonthEntries = selectedMonthCashflow.paybackEntries;
  const selectedMonthTotal = selectedMonthCashflow.paybackSum;
  const selectedMonthPendingTotal = selectedMonthEntries
    .filter((e) => !e.isReceived)
    .reduce((sum, e) => sum + e.amount, 0);

  // 30일 내 만료/변경 가능 임박 회선 목록 (일반 + 쌀먹)
  const upcomingEvents: UpcomingEventItem[] = [];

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
        upcomingEvents.push({
          id: `${line.id}-${check.label}`,
          source: 'carrier',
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

  for (const line of mvnoLines) {
    if (line.status === '해지완료' || !line.cancellableDate) continue;
    const days = getRemainingDays(line.cancellableDate);
    if (days >= 0 && days <= 30) {
      upcomingEvents.push({
        id: `${line.id}-cancellable`,
        source: 'mvno',
        title: line.phoneNumber,
        subtitle: `${line.mvnoName} · ${line.planName}`,
        eventLabel: '해지 가능일',
        date: line.cancellableDate,
        remainingDays: days,
      });
    }
  }

  upcomingEvents.sort((a, b) => a.remainingDays - b.remainingDays);

  return (
    <div className="space-y-6">
      {/* 상단 요약 카드 - 일반 회선 */}
      <section>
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
              <span className="text-2xl font-bold text-slate-100">{upcomingEvents.length}건</span>
              {upcomingEvents.filter((e) => e.remainingDays <= 7).length > 0 && (
                <span className="text-xs font-semibold text-rose-400">
                  7일 이내 {upcomingEvents.filter((e) => e.remainingDays <= 7).length}건!
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              의무유지·요금제 하향·약정만료·해지가능일 합산
            </p>
          </div>
        </div>
      </section>

      {/* 상단 요약 카드 - 쌀먹 회선 */}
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

      {/* 하단 상세 패널 2열 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 30일 내 임박 일정 */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h3 className="font-semibold text-slate-100 text-sm sm:text-base">
                30일 내 만료 · 변경 가능 임박 목록
              </h3>
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
              {upcomingEvents.length}건
            </span>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              30일 이내에 도래하는 약정 만료 또는 변경 가능 일정이 없습니다.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {upcomingEvents.map((item) => (
                <li
                  key={item.id}
                  onClick={() => onNavigate(item.source)}
                  className="px-5 py-3.5 hover:bg-slate-800/60 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {item.carrier ? (
                        <CarrierBadge
                          carrier={item.carrier}
                          mvnoCarrierName={item.mvnoCarrierName}
                          mvnoNetwork={item.mvnoNetwork}
                        />
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          쌀먹
                        </span>
                      )}
                      <span className="font-semibold text-sm text-slate-100">{item.title}</span>
                      <span className="text-xs font-medium px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                        {item.eventLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 truncate">{item.subtitle}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <DDayBadge date={item.date} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 월별 페이백 지급 현황 (기본: 이번 달, 수령완료 클릭 시 버튼 변경 & 목록 유지) */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-emerald-400" />
                <h3 className="font-semibold text-slate-100 text-sm sm:text-base">
                  페이백 지급 현황 ({selectedPaybackMonth})
                </h3>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedPaybackMonth((prev) => addYearMonths(prev, -1))}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
                  title="이전달"
                  aria-label="이전달"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  이전달
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPaybackMonth((prev) => addYearMonths(prev, 1))}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
                  title="다음달"
                  aria-label="다음달"
                >
                  다음달
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                총 <strong className="text-slate-200">{selectedMonthEntries.length}건</strong> ·{' '}
                합계 <strong className="text-emerald-400">{formatCurrency(selectedMonthTotal)}</strong>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full font-medium border ${
                  selectedMonthPendingTotal === 0
                    ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                {selectedMonthPendingTotal === 0
                  ? '지급 모두 수령완료'
                  : `미수령 ${formatCurrency(selectedMonthPendingTotal)}`}
              </span>
            </div>
          </div>

          <MonthlyPaybackRows
            yearMonth={selectedPaybackMonth}
            entries={selectedMonthEntries}
            onTogglePayback={onToggleMvnoPayback}
          />
        </section>
      </div>
    </div>
  );
}
