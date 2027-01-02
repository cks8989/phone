import { useEffect, useState } from 'react';
import { ArrowRightLeft, Coins, Smartphone } from 'lucide-react';
import { CarrierLine, MvnoLine } from '../types/line';
import {
  calculateAddonServicesAccrued,
  calculateCarrierAccruedAmounts,
  estimateCarrierPenalty,
  formatCurrency,
} from '../utils/calculations';
import { diffDays, getDaysInMonth, getTodayISO, toYearMonth } from '../utils/date';
import { CurrencyInput } from './common/CurrencyInput';
import { Modal } from './common/Modal';

export interface PendingNumberPort {
  sourceType: 'carrier' | 'mvno';
  sourceLineId: string;
  targetType: 'carrier' | 'mvno';
  transferDate: string;
  phoneNumber: string;
  previousCarrierFee: number;
  previousCarrierPenalty: number;
  sourceLabel: string;
  nonce: number;
}

interface NumberPortModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceType: 'carrier' | 'mvno';
  sourceLine: CarrierLine | MvnoLine | null;
  onConfirm: (port: PendingNumberPort) => void;
}

function getSourceLabel(sourceType: 'carrier' | 'mvno', line: CarrierLine | MvnoLine): string {
  if (sourceType === 'carrier') {
    const carrierLine = line as CarrierLine;
    return carrierLine.carrier === '알뜰폰' && carrierLine.mvnoCarrierName?.trim()
      ? carrierLine.mvnoCarrierName.trim()
      : carrierLine.carrier;
  }
  return (line as MvnoLine).mvnoName;
}

function estimateTransferMonthCarryoverFee(
  sourceType: 'carrier' | 'mvno',
  line: CarrierLine | MvnoLine,
  transferDate: string
): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transferDate)) return 0;
  const ym = toYearMonth(transferDate);
  if (!ym) return 0;
  const monthStart = `${ym}-01`;

  if (sourceType === 'carrier') {
    const carrierLine = line as CarrierLine;
    const prevEnd = (() => {
      const d = new Date(`${monthStart}T00:00:00`);
      d.setDate(d.getDate() - 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    })();
    const throughTransfer = calculateCarrierAccruedAmounts(carrierLine, transferDate);
    const beforeMonth =
      carrierLine.openDate <= prevEnd
        ? calculateCarrierAccruedAmounts(carrierLine, prevEnd)
        : { totalBilledFee: 0 };
    const addonThroughTransfer = calculateAddonServicesAccrued(carrierLine, transferDate);
    const addonBeforeMonth =
      carrierLine.openDate <= prevEnd
        ? calculateAddonServicesAccrued(carrierLine, prevEnd)
        : { totalFee: 0 };
    const planFee = Math.max(0, throughTransfer.totalBilledFee - beforeMonth.totalBilledFee);
    const addonFee = Math.max(0, addonThroughTransfer.totalFee - addonBeforeMonth.totalFee);
    return Math.floor((planFee + addonFee) / 10) * 10;
  }

  const mvnoLine = line as MvnoLine;
  const effectiveStart =
    mvnoLine.joinDate && mvnoLine.joinDate > monthStart ? mvnoLine.joinDate : monthStart;
  if (effectiveStart > transferDate) return 0;
  const [yearNum, monthNum] = ym.split('-').map(Number);
  const daysInMonth = Math.max(1, getDaysInMonth(yearNum, monthNum - 1));
  const usedDays = Math.min(daysInMonth, Math.max(1, diffDays(effectiveStart, transferDate) + 1));
  return Math.floor(((Math.max(0, mvnoLine.monthlyFee) * usedDays) / daysInMonth) / 10) * 10;
}

function estimateTransferPenalty(
  sourceType: 'carrier' | 'mvno',
  line: CarrierLine | MvnoLine,
  transferDate: string
): number {
  if (sourceType !== 'carrier') return 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transferDate)) return 0;
  return estimateCarrierPenalty(line as CarrierLine, transferDate).effectivePenalty;
}

export function NumberPortModal({
  isOpen,
  onClose,
  sourceType,
  sourceLine,
  onConfirm,
}: NumberPortModalProps) {
  const [transferDate, setTransferDate] = useState(getTodayISO);
  const [carryoverFee, setCarryoverFee] = useState<number>(0);
  const [carryoverPenalty, setCarryoverPenalty] = useState<number>(0);

  useEffect(() => {
    if (!isOpen || !sourceLine) return;
    const today = getTodayISO();
    setTransferDate(today);
    setCarryoverFee(estimateTransferMonthCarryoverFee(sourceType, sourceLine, today));
    setCarryoverPenalty(estimateTransferPenalty(sourceType, sourceLine, today));
  }, [isOpen, sourceLine, sourceType]);

  if (!sourceLine) return null;

  const sourceLabel = getSourceLabel(sourceType, sourceLine);

  const handleDateChange = (nextDate: string) => {
    setTransferDate(nextDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      setCarryoverFee(estimateTransferMonthCarryoverFee(sourceType, sourceLine, nextDate));
      setCarryoverPenalty(estimateTransferPenalty(sourceType, sourceLine, nextDate));
    }
  };

  const handleSelectTarget = (targetType: 'carrier' | 'mvno') => {
    onConfirm({
      sourceType,
      sourceLineId: sourceLine.id,
      targetType,
      transferDate: transferDate || getTodayISO(),
      phoneNumber: sourceLine.phoneNumber,
      previousCarrierFee: Math.max(0, carryoverFee),
      previousCarrierPenalty: Math.max(0, carryoverPenalty),
      sourceLabel,
      nonce: Date.now(),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="번호이동 등록"
      subtitle="기존 회선을 해지완료 처리하고 번호·이월 요금·위약금을 새 회선으로 넘깁니다."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">기존 회선</span>
            <span className="font-semibold text-slate-100">
              [{sourceLabel}] <span className="font-mono">{sourceLine.phoneNumber}</span>
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            새 회선 저장을 완료하면 기존 회선은 자동으로 <strong className="text-rose-300">해지완료</strong>로 변경됩니다.
            등록을 취소하면 기존 회선은 변경되지 않습니다.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              번호이동(해지) 날짜
            </label>
            <input
              type="date"
              value={transferDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                이월 요금 (당월 일할 추정치)
              </label>
              <CurrencyInput
                value={carryoverFee}
                onChange={(val) => setCarryoverFee(val ?? 0)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                이전 회선 위약금 (해지일 기준)
              </label>
              <CurrencyInput
                value={carryoverPenalty}
                onChange={(val) => setCarryoverPenalty(val ?? 0)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>

          <div className="text-[11px] text-slate-400 px-2.5 py-2 rounded-lg bg-slate-950/70 border border-slate-800/80">
            이월 합계 참고:{' '}
            <strong className="text-slate-100">
              {formatCurrency(Math.max(0, carryoverFee) + Math.max(0, carryoverPenalty))}
            </strong>{' '}
            (요금 {formatCurrency(Math.max(0, carryoverFee))} + 위약금{' '}
            {formatCurrency(Math.max(0, carryoverPenalty))}) — 필요 시 위 금액을 직접 수정할 수 있습니다.
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-400" />
            새로 등록할 회선 유형 선택
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSelectTarget('carrier')}
              className="flex flex-col items-start gap-1 p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 hover:bg-indigo-500/20 text-left transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-indigo-200">
                <Smartphone className="w-4 h-4 text-indigo-400" />
                일반회선으로 이동
              </span>
              <span className="text-[11px] text-slate-400">
                SKT / KT / LGU+ / 알뜰폰 약정 회선
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTarget('mvno')}
              className="flex flex-col items-start gap-1 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 text-left transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-200">
                <Coins className="w-4 h-4 text-emerald-400" />
                쌀먹회선으로 이동
              </span>
              <span className="text-[11px] text-slate-400">
                알뜰폰 페이백·수익 정산 회선
              </span>
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
          >
            취소
          </button>
        </div>
      </div>
    </Modal>
  );
}
