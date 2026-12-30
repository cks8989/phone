import { useEffect, useMemo, useState } from 'react';
import { Calculator, CalendarDays, RotateCcw, Wallet } from 'lucide-react';
import { CarrierLine } from '../types/line';
import {
  calculateCarrierMaintenanceCost,
  estimateCarrierPenalty,
  formatCurrency,
} from '../utils/calculations';
import { getTodayISO } from '../utils/date';
import { Modal } from './common/Modal';
import { CurrencyInput } from './common/CurrencyInput';

interface CarrierPenaltySimulatorModalProps {
  line: CarrierLine | null;
  onClose: () => void;
  onReopen?: () => void;
}

function getInitialDate(): string {
  return getTodayISO();
}

export function CarrierPenaltySimulatorModal({
  line,
  onClose,
  onReopen,
}: CarrierPenaltySimulatorModalProps) {
  const [terminationDate, setTerminationDate] = useState('');
  const [downgradeDate, setDowngradeDate] = useState('');
  const [downgradedMonthlyFee, setDowngradedMonthlyFee] = useState(0);

  useEffect(() => {
    if (!line) return;
    setTerminationDate(getInitialDate());
    setDowngradeDate(line.planChangeDate || line.openDate);
    setDowngradedMonthlyFee(line.planChangeMinFee ?? line.monthlyFee);
  }, [line]);

  const simulatedLine = useMemo(() => {
    if (!line || !downgradeDate) return null;
    const priorChanges = (line.planChanges || []).filter(
      (change) => change.changeDate < downgradeDate
    );
    const planChanges =
      downgradedMonthlyFee > 0
        ? [
            ...priorChanges,
            {
              id: 'penalty-simulation',
              changeDate: downgradeDate,
              planName: '시뮬레이션 하향 요금제',
              monthlyFee: downgradedMonthlyFee,
            },
          ]
        : priorChanges;

    return {
      ...line,
      status: '유지중' as const,
      manualPenalty: null,
      planChanges,
    };
  }, [
    line,
    downgradeDate,
    downgradedMonthlyFee,
  ]);

  const estimate = useMemo(
    () =>
      simulatedLine && terminationDate
        ? estimateCarrierPenalty(simulatedLine, terminationDate)
        : null,
    [simulatedLine, terminationDate]
  );

  const maintenance = useMemo(
    () =>
      simulatedLine && terminationDate
        ? calculateCarrierMaintenanceCost(simulatedLine, terminationDate)
        : null,
    [simulatedLine, terminationDate]
  );

  if (!line) return null;

  const resetToLine = () => {
    setTerminationDate(getInitialDate());
    setDowngradeDate(line.planChangeDate || line.openDate);
    setDowngradedMonthlyFee(line.planChangeMinFee ?? line.monthlyFee);
  };

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500';

  return (
    <Modal
      isOpen
      onClose={onClose}
      historyId={`carrier-penalty:${line.id}`}
      onReopen={onReopen}
      title="위약금 계산"
      subtitle={`${line.phoneNumber} · ${line.carrier}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="grid gap-3">
          <label className="text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-indigo-400" />
              예상 해지일
            </span>
            <input
              type="date"
              value={terminationDate}
              min={line.openDate}
              onChange={(event) => setTerminationDate(event.target.value)}
              className={inputClass}
            />
            <span className="mt-1 block text-[11px] text-slate-500">기본값: 오늘 날짜</span>
          </label>

          <label className="text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-indigo-400" />
              요금제 하향일
            </span>
            <input
              type="date"
              value={downgradeDate}
              min={line.openDate}
              max={terminationDate || undefined}
              onChange={(event) => setDowngradeDate(event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="text-xs font-medium text-slate-400">
            하향 후 월 요금
            <CurrencyInput
              value={downgradedMonthlyFee}
              onChange={(value) => setDowngradedMonthlyFee(value || 0)}
              className={inputClass}
              allowEmpty
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              0원 또는 비워두면 요금제 변경 없이 계속 사용한 것으로 계산합니다.
            </span>
          </label>
        </div>

        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-2.5 py-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-rose-200">
              <Calculator className="h-4 w-4" />
              예상 위약금
            </span>
            <span className="text-2xl font-black text-rose-300">
              {formatCurrency(estimate?.estimatedPenalty || 0)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-sky-200">
              <Wallet className="h-4 w-4" />
              해지일까지 순 유지비
            </span>
            <span
              className={`text-2xl font-black ${
                (maintenance?.netMaintenanceCost || 0) <= 0
                  ? 'text-emerald-300'
                  : 'text-sky-300'
              }`}
            >
              {formatCurrency(maintenance?.netMaintenanceCost || 0)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={resetToLine}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            원래값으로
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            닫기
          </button>
        </div>
      </div>
    </Modal>
  );
}
