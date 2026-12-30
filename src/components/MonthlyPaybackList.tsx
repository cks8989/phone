import { CheckCircle2, CircleDashed, Gift, RotateCcw } from 'lucide-react';
import { MvnoLine } from '../types/line';
import { MonthlyPaybackEntry, formatCurrency, isNonCashPaybackItem } from '../utils/calculations';
import { maskPhoneNumber } from '../utils/share';

interface MonthlyPaybackRowsProps {
  yearMonth: string;
  entries: MonthlyPaybackEntry[];
  onTogglePayback: (line: MvnoLine, itemId?: string, yearMonth?: string) => void;
  emptyMessage?: string;
}

/**
 * 선택한 월의 알뜰폰(쌀먹) 페이백 지급 내역 목록과 수령완료/수령취소 버튼을 렌더링합니다.
 */
export function MonthlyPaybackRows({
  yearMonth,
  entries,
  onTogglePayback,
  emptyMessage,
}: MonthlyPaybackRowsProps) {
  if (entries.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        {emptyMessage || `${yearMonth}에 예정된 페이백 지급 내역이 없습니다.`}
      </div>
    );
  }

  return (
    <ul className="divide-y divide-slate-800">
      {entries.map((entry) => (
        <li
          key={`${entry.line.id}-${entry.item.id}-${yearMonth}`}
          className={`px-2 py-2.5 sm:px-3 transition-colors flex items-center justify-between gap-2.5 ${
            entry.isReceived ? 'bg-slate-950/35' : 'hover:bg-slate-800/50'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-slate-100">{entry.line.mvnoName}</span>
              <span
                className="text-xs text-slate-400 font-mono"
                data-share-mask={maskPhoneNumber(entry.line.phoneNumber)}
              >
                {entry.line.phoneNumber}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[11px] font-medium border ${
                  isNonCashPaybackItem(entry.item)
                    ? 'bg-violet-500/15 text-violet-300 border-violet-500/25'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                }`}
              >
                {entry.item.paybackType}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
              <span className="text-slate-300 font-medium">
                {entry.item.title || entry.item.paybackType}
              </span>
              <span>·</span>
              {isNonCashPaybackItem(entry.item) ? (
                <span className="font-medium text-violet-300">비현금성 (금액 제외)</span>
              ) : (
                <span className="font-semibold text-emerald-400">
                  {formatCurrency(entry.amount)}
                </span>
              )}
              <span>·</span>
              <span className="font-mono text-slate-500">{entry.payoutDateLabel}</span>
            </div>
          </div>

          {entry.isReceived ? (
            <div className="shrink-0 flex flex-col sm:flex-row items-end sm:items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                수령완료
              </span>
              <button
                type="button"
                onClick={() => onTogglePayback(entry.line, entry.item.id, yearMonth)}
                data-share-hide="true"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700 hover:bg-rose-500/15 hover:text-rose-300 hover:border-rose-500/35 transition-colors"
                title="수령 취소 (미수령으로 되돌리기)"
              >
                <RotateCcw className="w-3 h-3" />
                수령취소
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onTogglePayback(entry.line, entry.item.id, yearMonth)}
              data-share-hide="true"
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500 shadow-xs"
              title="페이백 수령 확인 처리"
            >
              <CircleDashed className="w-3.5 h-3.5" />
              수령확인
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

interface MonthlyPaybackPanelProps {
  yearMonth: string;
  entries: MonthlyPaybackEntry[];
  totalAmount: number;
  onTogglePayback: (line: MvnoLine, itemId?: string, yearMonth?: string) => void;
}

/**
 * 쌀먹 회선 관리 페이지의 월별 수익 조회 영역에 들어가는 지급 목록 패널입니다.
 */
export function MonthlyPaybackPanel({
  yearMonth,
  entries,
  totalAmount,
  onTogglePayback,
}: MonthlyPaybackPanelProps) {
  const pendingTotal = entries
    .filter((entry) => !entry.isReceived)
    .reduce((sum, entry) => sum + entry.amount, 0);

  return (
    <div className="rounded-xl bg-slate-950/60 border border-slate-800 overflow-hidden">
      <div className="px-2 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Gift className="w-4 h-4 text-emerald-400" />
          <h4 className="text-xs sm:text-sm font-semibold text-slate-100">
            {yearMonth} 페이백 지급 목록
          </h4>
        </div>
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <span className="text-slate-400">
            총 <strong className="text-slate-200">{entries.length}건</strong> · 합계{' '}
            <strong className="text-emerald-400">{formatCurrency(totalAmount)}</strong>
          </span>
          {entries.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full font-medium border ${
                pendingTotal === 0
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {pendingTotal === 0 ? '지급 모두 수령완료' : `미수령 ${formatCurrency(pendingTotal)}`}
            </span>
          )}
        </div>
      </div>

      <MonthlyPaybackRows
        yearMonth={yearMonth}
        entries={entries}
        onTogglePayback={onTogglePayback}
      />
    </div>
  );
}
