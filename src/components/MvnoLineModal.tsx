import React, { useEffect, useId, useState } from 'react';
import {
  Bell,
  CalendarRange,
  Calculator,
  CheckCircle2,
  CircleDashed,
  Gift,
  HelpCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  MvnoJoinType,
  MvnoLine,
  MvnoLineStatus,
  PaybackDayMode,
  PaybackItem,
  PaybackPeriodMode,
  PaybackType,
  PaybackWeekOption,
} from '../types/line';
import {
  calculateMvnoCancellableDate,
  calculateMvnoMetrics,
  formatCurrency,
  formatPayoutDayRule,
  getEffectivePaybacks,
  getPaybackMonths,
  getPayoutDateLabelForMonth,
  isNonCashPaybackItem,
  summarizeMvnoPaybacks,
  syncPlanPaybacksWithJoinInfo,
} from '../utils/calculations';
import { addMonthsISO, addYearMonths, getTodayISO, toYearMonth } from '../utils/date';
import { formatPhoneNumberInput } from '../utils/format';
import { DDayBadge } from './common/Badges';
import { CurrencyInput } from './common/CurrencyInput';
import { Modal } from './common/Modal';

interface MvnoLineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (line: MvnoLine) => void;
  initialLine: MvnoLine | null;
  isCopyMode?: boolean;
  numberPortNotice?: string | null;
}

const MVNO_PRESETS = ['유모바일', '헬로모바일', 'KTM모바일'] as const;
type MvnoPresetOption = (typeof MVNO_PRESETS)[number] | '직접입력';

const JOIN_TYPES: MvnoJoinType[] = ['번호이동', '신규'];
const STATUSES: MvnoLineStatus[] = ['유지중', '지급대기', '지급완료', '해지완료'];
const PAYBACK_TYPES: PaybackType[] = [
  '요금제페이백',
  '신세계/이마트',
  '네이버페이',
  '포인트',
  '컬쳐랜드',
  '현금/기타',
  '비현금성 상품',
];
const WEEK_OPTIONS: { value: PaybackWeekOption; label: string }[] = [
  { value: 1, label: '1째주' },
  { value: 2, label: '2째주' },
  { value: 3, label: '3째주' },
  { value: 4, label: '4째주' },
  { value: 5, label: '5째주' },
  { value: 'last', label: '마지막주' },
];
const WEEKDAY_OPTIONS: { value: string; label: string }[] = [
  { value: 'none', label: '요일 무관' },
  { value: '1', label: '월요일' },
  { value: '2', label: '화요일' },
  { value: '3', label: '수요일' },
  { value: '4', label: '목요일' },
  { value: '5', label: '금요일' },
  { value: '6', label: '토요일' },
  { value: '0', label: '일요일' },
];

function createDefaultForm(): MvnoLine {
  const today = getTodayISO();
  const nowISO = new Date().toISOString();
  const defaultMonths = 0;
  const expectedMonth = toYearMonth(addMonthsISO(today, 2));
  const defaultItem: PaybackItem = {
    id: crypto.randomUUID(),
    title: '',
    paybackType: '네이버페이',
    amount: 0,
    periodMode: 'specific_months',
    specificMonths: [expectedMonth],
    payoutDayMode: 'specific_day',
    dayOfMonth: 25,
    receivedMonths: [],
  };

  return {
    id: crypto.randomUUID(),
    mvnoName: '유모바일',
    phoneNumber: '',
    joinDate: today,
    joinType: '번호이동',
    planName: '',
    eventCode: '',
    status: '유지중',
    monthlyFee: 0,
    previousCarrierFee: 0,
    usimFee: 0,
    maintenanceMonths: defaultMonths,
    cancellableDate: calculateMvnoCancellableDate(today, defaultMonths),
    paybacks: [defaultItem],
    paybackType: defaultItem.paybackType,
    paybackAmount: defaultItem.amount,
    paybackExpectedMonth: expectedMonth,
    isPaybackReceived: false,
    memo: '',
    scheduleAlertEnabled: true,
    createdAt: nowISO,
    updatedAt: nowISO,
  };
}

const inputClass =
  'w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500';

export function MvnoLineModal({
  isOpen,
  onClose,
  onSave,
  initialLine,
  isCopyMode = false,
  numberPortNotice = null,
}: MvnoLineModalProps) {
  const formId = useId();
  const [form, setForm] = useState<MvnoLine>(createDefaultForm);
  const [monthlyFeeInput, setMonthlyFeeInput] = useState<number | null>(null);
  const [mvnoSelect, setMvnoSelect] = useState<MvnoPresetOption>('유모바일');
  const [monthDrafts, setMonthDrafts] = useState<Record<string, string>>({});
  const [durationDrafts, setDurationDrafts] = useState<Record<string, string>>({});
  const [emptyAmountIds, setEmptyAmountIds] = useState<Record<string, boolean>>({});
  const [showProfitHelp, setShowProfitHelp] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setShowProfitHelp(false);
    setMonthDrafts({});
    setDurationDrafts({});
    if (initialLine) {
      const nowISO = new Date().toISOString();
      const copiedPaybacks = getEffectivePaybacks(initialLine).map((item) => ({
        ...item,
        id: isCopyMode ? crypto.randomUUID() : item.id,
        specificMonths: item.specificMonths ? [...item.specificMonths] : undefined,
        receivedMonths: item.receivedMonths ? [...item.receivedMonths] : [],
      }));
      setForm({
        ...initialLine,
        id: isCopyMode ? crypto.randomUUID() : initialLine.id,
        createdAt: isCopyMode ? nowISO : initialLine.createdAt,
        updatedAt: nowISO,
        eventCode: initialLine.eventCode ?? '',
        previousCarrierFee: initialLine.previousCarrierFee ?? 0,
        previousCarrierPenalty: initialLine.previousCarrierPenalty ?? 0,
        signupCashPaybackTitle: initialLine.signupCashPaybackTitle ?? '',
        signupCashPaybackAmount: initialLine.signupCashPaybackAmount ?? 0,
        scheduleAlertEnabled: initialLine.scheduleAlertEnabled ?? true,
        paybacks: copiedPaybacks,
      });
      setEmptyAmountIds({});
      setMonthlyFeeInput(initialLine.monthlyFee);
      const isPreset = (MVNO_PRESETS as readonly string[]).includes(initialLine.mvnoName);
      setMvnoSelect(isPreset ? (initialLine.mvnoName as MvnoPresetOption) : '직접입력');
    } else {
      const fresh = createDefaultForm();
      setForm(fresh);
      const firstId = fresh.paybacks?.[0]?.id;
      setEmptyAmountIds(firstId ? { [firstId]: true } : {});
      setMonthlyFeeInput(null);
      setMvnoSelect('유모바일');
    }
  }, [isOpen, initialLine, isCopyMode]);

  const paybacks = form.paybacks || [];
  const joinMonth = toYearMonth(form.joinDate) || toYearMonth(getTodayISO());

  const handleJoinDateChange = (newJoinDate: string) => {
    setForm((prev) => {
      const nextPaybacks = syncPlanPaybacksWithJoinInfo(
        prev.paybacks || [],
        newJoinDate,
        prev.maintenanceMonths
      );
      return {
        ...prev,
        joinDate: newJoinDate,
        cancellableDate: calculateMvnoCancellableDate(newJoinDate, prev.maintenanceMonths),
        paybacks: nextPaybacks,
      };
    });
  };

  const handleMaintenanceMonthsChange = (months: number) => {
    const safeMonths = Math.max(0, months);
    setForm((prev) => {
      const nextPaybacks = syncPlanPaybacksWithJoinInfo(
        prev.paybacks || [],
        prev.joinDate,
        safeMonths
      );
      return {
        ...prev,
        maintenanceMonths: safeMonths,
        cancellableDate: calculateMvnoCancellableDate(prev.joinDate, safeMonths),
        paybacks: nextPaybacks,
      };
    });
  };

  const handleAddPlanPayback = () => {
    const newItem: PaybackItem = {
      id: crypto.randomUUID(),
      title: '',
      paybackType: '요금제페이백',
      amount: 0,
      periodMode: 'ongoing',
      startMonth: addYearMonths(joinMonth, 1),
      autoSyncPlanPeriod: true,
      payoutDayMode: 'end_of_month',
      receivedMonths: [],
    };
    setEmptyAmountIds((prev) => ({ ...prev, [newItem.id]: true }));
    setForm((prev) => ({
      ...prev,
      paybacks: [...(prev.paybacks || []), newItem],
    }));
  };

  const handleAddEventPayback = () => {
    const nextMonth = addYearMonths(joinMonth, 1);
    const newItem: PaybackItem = {
      id: crypto.randomUUID(),
      title: '',
      paybackType: '네이버페이',
      amount: 0,
      periodMode: 'specific_months',
      specificMonths: [nextMonth],
      payoutDayMode: 'specific_day',
      dayOfMonth: 25,
      receivedMonths: [],
    };
    setEmptyAmountIds((prev) => ({ ...prev, [newItem.id]: true }));
    setForm((prev) => ({
      ...prev,
      paybacks: [...(prev.paybacks || []), newItem],
    }));
  };

  const handleUpdatePayback = (id: string, patch: Partial<PaybackItem>) => {
    setForm((prev) => ({
      ...prev,
      paybacks: (prev.paybacks || []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const handleRemovePayback = (id: string) => {
    setForm((prev) => ({
      ...prev,
      paybacks: (prev.paybacks || []).filter((item) => item.id !== id),
    }));
  };

  const handleAddSpecificMonth = (itemId: string, monthToAdd: string) => {
    if (!/^\d{4}-\d{2}$/.test(monthToAdd)) return;
    setForm((prev) => ({
      ...prev,
      paybacks: (prev.paybacks || []).map((item) => {
        if (item.id !== itemId) return item;
        const existing = item.specificMonths || [];
        if (existing.includes(monthToAdd)) return item;
        return {
          ...item,
          specificMonths: [...existing, monthToAdd].sort(),
        };
      }),
    }));
  };

  const handleRemoveSpecificMonth = (itemId: string, monthToRemove: string) => {
    setForm((prev) => ({
      ...prev,
      paybacks: (prev.paybacks || []).map((item) => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          specificMonths: (item.specificMonths || []).filter((m) => m !== monthToRemove),
          receivedMonths: (item.receivedMonths || []).filter((m) => m !== monthToRemove),
        };
      }),
    }));
  };

  const handleToggleReceivedMonth = (itemId: string, ym: string) => {
    setForm((prev) => ({
      ...prev,
      paybacks: (prev.paybacks || []).map((item) => {
        if (item.id !== itemId) return item;
        const set = new Set(item.receivedMonths || []);
        if (set.has(ym)) set.delete(ym);
        else set.add(ym);
        return { ...item, receivedMonths: Array.from(set).sort() };
      }),
    }));
  };

  const handleSetAllReceivedForItem = (itemId: string, markAll: boolean) => {
    setForm((prev) => ({
      ...prev,
      paybacks: (prev.paybacks || []).map((item) => {
        if (item.id !== itemId) return item;
        const months = getPaybackMonths(item, prev);
        return { ...item, receivedMonths: markAll ? months : [] };
      }),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.mvnoName.trim()) {
      setError('알뜰통신사명을 입력해 주세요.');
      return;
    }
    if (!form.phoneNumber.trim()) {
      setError('가입번호(전화번호)를 입력해 주세요.');
      return;
    }
    if (!form.planName.trim()) {
      setError('요금제명을 입력해 주세요.');
      return;
    }
    if (!form.joinDate) {
      setError('가입일을 입력해 주세요.');
      return;
    }

    const cleanedPaybacks: PaybackItem[] = paybacks.map((item) => ({
      ...item,
      title: item.title.trim() || `${item.paybackType}`,
      amount: Math.max(0, Number(item.amount) || 0),
      specificMonths: item.specificMonths ? [...item.specificMonths].sort() : undefined,
      receivedMonths: (item.receivedMonths || []).filter((m) =>
        getPaybackMonths(item, form).includes(m)
      ),
    }));

    for (const item of cleanedPaybacks) {
      if (item.periodMode === 'range' && item.startMonth && item.endMonth && item.startMonth > item.endMonth) {
        setError(`[${item.title}] 지급 시작월은 종료월보다 이전이어야 합니다.`);
        return;
      }
    }

    const candidate: MvnoLine = {
      ...form,
      mvnoName: form.mvnoName.trim(),
      phoneNumber: form.phoneNumber.trim(),
      planName: form.planName.trim(),
      eventCode: (form.eventCode || '').trim(),
      paybacks: cleanedPaybacks,
      memo: (form.memo || '').trim(),
      scheduleAlertEnabled: form.scheduleAlertEnabled !== false,
      updatedAt: new Date().toISOString(),
    };

    const summary = summarizeMvnoPaybacks(candidate);
    const firstItem = cleanedPaybacks[0];

    onSave({
      ...candidate,
      paybackType: firstItem ? firstItem.paybackType : candidate.paybackType,
      paybackAmount: summary.totalPaybackAmount,
      paybackExpectedMonth: summary.earliestMonth || joinMonth,
      isPaybackReceived: summary.allReceived,
    });
    onClose();
  };

  const metrics = calculateMvnoMetrics(form);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        initialLine
          ? isCopyMode
            ? '쌀먹(알뜰폰) 회선 복사 등록'
            : '쌀먹(알뜰폰) 회선 수정'
          : '새 쌀먹(알뜰폰) 회선 등록'
      }
      subtitle="요금제 페이백(익월~) 및 복수 상품권/네이버페이 지급 기간·지급일을 설정합니다."
      maxWidthClass="max-w-4xl"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
          >
            취소
          </button>
          <button
            type="submit"
            form={formId}
            className="px-5 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors shadow-sm"
          >
            {initialLine && !isCopyMode ? '수정 저장' : '쌀먹 회선 등록'}
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3.5">
        {numberPortNotice && (
          <div className="px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
            {numberPortNotice}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium">
            {error}
          </div>
        )}

        {/* 1. 기본 정보 */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">기본 정보</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                알뜰통신사명 *
              </label>
              <select
                value={mvnoSelect}
                onChange={(e) => {
                  const next = e.target.value as MvnoPresetOption;
                  setMvnoSelect(next);
                  if (next === '직접입력') {
                    setForm((prev) => ({
                      ...prev,
                      mvnoName: (MVNO_PRESETS as readonly string[]).includes(prev.mvnoName)
                        ? ''
                        : prev.mvnoName,
                    }));
                  } else {
                    setForm((prev) => ({ ...prev, mvnoName: next }));
                  }
                }}
                className={inputClass}
              >
                {MVNO_PRESETS.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                <option value="직접입력">직접입력</option>
              </select>
              {mvnoSelect === '직접입력' && (
                <input
                  type="text"
                  placeholder="알뜰통신사명 직접 입력 (예: 모빙, 프리티)"
                  value={form.mvnoName}
                  onChange={(e) => setForm({ ...form, mvnoName: e.target.value })}
                  className={`${inputClass} mt-2`}
                  autoFocus
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                가입번호(전화번호) *
              </label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={13}
                placeholder="010-1234-5678 (# 마스킹 가능)"
                value={form.phoneNumber}
                onChange={(e) =>
                  setForm({ ...form, phoneNumber: formatPhoneNumberInput(e.target.value) })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">상태</label>
              <select
                value={form.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as MvnoLineStatus;
                  setForm({
                    ...form,
                    status: nextStatus,
                    terminationDate:
                      nextStatus === '해지완료'
                        ? form.terminationDate || getTodayISO()
                        : '',
                  });
                }}
                className={inputClass}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {form.status === '해지완료' && (
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  해지 일자
                </label>
                <input
                  type="date"
                  value={form.terminationDate || ''}
                  onChange={(e) => setForm({ ...form, terminationDate: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="text-xs text-slate-300 space-y-0.5">
                <div className="font-semibold text-slate-200">
                  해지일 기준 총 유지비 요약
                </div>
                <div className="text-sm font-bold text-rose-400">
                  총 유지비 {formatCurrency(metrics.totalExpectedCost)}
                  <span
                    className={`ml-2 text-xs font-semibold ${
                      metrics.expectedNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-300'
                    }`}
                  >
                    (순수익 {metrics.expectedNetProfit >= 0 ? '+' : ''}
                    {formatCurrency(metrics.expectedNetProfit)})
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {form.joinDate && form.terminationDate
                    ? `${form.joinDate} ~ ${form.terminationDate} 기준 (요금 ${formatCurrency(metrics.expectedPlanFee)}${form.usimFee > 0 ? ` + 유심 ${formatCurrency(form.usimFee)}` : ''})`
                    : '해지 일자를 입력하면 해당 날짜까지의 총 유지비를 계산합니다.'}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">가입일 *</label>
              <input
                type="date"
                value={form.joinDate}
                onChange={(e) => handleJoinDateChange(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">가입유형</label>
              <select
                value={form.joinType}
                onChange={(e) => setForm({ ...form, joinType: e.target.value as MvnoJoinType })}
                className={inputClass}
              >
                {JOIN_TYPES.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">요금제명 *</label>
              <input
                type="text"
                placeholder="예: 데이터 15GB+1Mbps"
                value={form.planName}
                onChange={(e) => setForm({ ...form, planName: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                이벤트코드 (선택)
              </label>
              <input
                type="text"
                placeholder="예: MOYO-2612, EVT01"
                value={form.eventCode || ''}
                onChange={(e) => setForm({ ...form, eventCode: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        </div>

        <hr className="border-slate-800" />

        {/* 2. 비용 · 유지 기간 */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            비용 및 필수 유지 기간
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                한 달 요금 (원)
              </label>
              <CurrencyInput
                allowEmpty
                placeholder="예: 2,200"
                value={monthlyFeeInput}
                onChange={(val) => {
                  setMonthlyFeeInput(val);
                  setForm((prev) => ({ ...prev, monthlyFee: val ?? 0 }));
                }}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                유심비 / 가입비 (원)
              </label>
              <CurrencyInput
                value={form.usimFee}
                onChange={(val) => setForm({ ...form, usimFee: val ?? 0 })}
                className={inputClass}
              />
            </div>

            {form.joinType === '번호이동' && (
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    이전 통신사 요금 (원)
                  </label>
                  <CurrencyInput
                    value={form.previousCarrierFee ?? 0}
                    onChange={(val) => setForm({ ...form, previousCarrierFee: val ?? 0 })}
                    placeholder="예: 35,000"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    이전 회선 위약금 (원)
                  </label>
                  <CurrencyInput
                    value={form.previousCarrierPenalty ?? 0}
                    onChange={(val) => setForm({ ...form, previousCarrierPenalty: val ?? 0 })}
                    placeholder="예: 0"
                    className={inputClass}
                  />
                </div>
                <p className="sm:col-span-2 text-[11px] text-slate-500">
                  첫 달 요금·참고용. 유지비·전체 페이백 금액에는 포함되지 않음
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                필수 유지 개월 수
              </label>
              <input
                type="number"
                min={0}
                max={36}
                value={form.maintenanceMonths}
                onChange={(e) => handleMaintenanceMonthsChange(Number(e.target.value))}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                해지 가능일 (자동계산)
              </label>
              <input
                type="date"
                value={form.cancellableDate}
                onChange={(e) => setForm({ ...form, cancellableDate: e.target.value })}
                className={inputClass}
              />
              <div className="mt-1">
                <DDayBadge date={form.cancellableDate} />
              </div>
            </div>
          </div>
        </div>

        <hr className="border-slate-800" />

        {/* 3. 페이백 혜택 목록 (복수 등록) */}
        <div className="space-y-3">
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-emerald-400" />
              페이백 혜택 목록 (복수 등록 가능)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              가입 시 1회 현금 페이백, 요금제 자체 페이백(개통 다음달~), 상품권/네이버페이를 각각 설정할 수 있습니다.
            </p>
          </div>

          {/* 가입 시 1회 지급 현금 페이백 */}
          <div className="px-2.5 py-3 rounded-xl bg-amber-500/5 border border-amber-500/25 space-y-2">
            <div className="text-[11px] font-bold text-amber-300">
              가입 시 1회 현금 페이백
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-7">
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  타이틀
                </label>
                <input
                  type="text"
                  placeholder="예: 가입 축하 현금 페이백, 매장 지원금"
                  value={form.signupCashPaybackTitle || ''}
                  onChange={(e) =>
                    setForm({ ...form, signupCashPaybackTitle: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  금액 (원)
                </label>
                <CurrencyInput
                  value={form.signupCashPaybackAmount ?? 0}
                  onChange={(val) =>
                    setForm({ ...form, signupCashPaybackAmount: val ?? 0 })
                  }
                  placeholder="예: 50,000"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              가입 시 1회 지급되는 현금 페이백으로 총 페이백·수령 완료 금액·예상 순수익에 자동 반영됩니다.
            </p>
          </div>

          {paybacks.length === 0 ? (
            <div className="px-2.5 py-3 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-500 text-center">
              등록된 페이백 항목이 없습니다. 아래 버튼을 눌러 요금제 페이백이나 상품권/네이버페이를 추가하세요.
            </div>
          ) : (
            <div className="space-y-3">
              {paybacks.map((item, idx) => {
                const scheduledMonths = getPaybackMonths(item, form);
                const receivedSet = new Set(item.receivedMonths || []);
                const isNonCash = isNonCashPaybackItem(item);
                const itemTotal = isNonCash ? 0 : item.amount * scheduledMonths.length;
                const draftMonth = monthDrafts[item.id] || addYearMonths(joinMonth, 1);

                return (
                  <div
                    key={item.id}
                    className="px-2.5 py-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5"
                  >
                    {/* Row 1: 종류, 타이틀, 금액, 삭제 */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          종류 #{idx + 1}
                        </label>
                        <select
                          value={item.paybackType}
                          onChange={(e) => {
                            const nextType = e.target.value as PaybackType;
                            handleUpdatePayback(item.id, {
                              paybackType: nextType,
                              ...(nextType === '비현금성 상품' ? { amount: 0 } : {}),
                            });
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
                        >
                          {PAYBACK_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          {isNonCash ? '상품명 (실물 교환권 등)' : '타이틀'}
                        </label>
                        <input
                          type="text"
                          placeholder={
                            isNonCash
                              ? '예: 요구르트, 스타벅스 커피쿠폰, 편의점 교환권'
                              : '예: 모요 네이버페이, 요금제 월 페이백'
                          }
                          value={item.title}
                          onChange={(e) =>
                            handleUpdatePayback(item.id, { title: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          1회(월) 지급 금액 (원)
                        </label>
                        {isNonCash ? (
                          <div className="w-full rounded-lg border border-violet-500/30 bg-violet-500/10 text-violet-300 px-2.5 py-1.5 text-xs font-medium">
                            금액 계산 제외
                          </div>
                        ) : (
                          <CurrencyInput
                            allowEmpty
                            placeholder="예: 30,000"
                            value={emptyAmountIds[item.id] ? null : item.amount}
                            onChange={(val) => {
                              setEmptyAmountIds((prev) => ({
                                ...prev,
                                [item.id]: val === null,
                              }));
                              handleUpdatePayback(item.id, { amount: val ?? 0 });
                            }}
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-2.5 py-1.5 text-sm"
                          />
                        )}
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemovePayback(item.id)}
                          className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15 transition-colors"
                          title="페이백 항목 삭제"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Row 2: 지급기간 + 지급일 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      {/* 지급기간 설정 */}
                      <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                        <div className="flex flex-col gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1 whitespace-nowrap">
                            <CalendarRange className="w-3.5 h-3.5 text-emerald-400" />
                            지급기간
                          </span>
                          <div className="flex w-full rounded-lg bg-slate-950 border border-slate-800 p-0.5 gap-0.5">
                            {(
                              [
                                { mode: 'ongoing', label: '계속지급' },
                                { mode: 'range', label: '기간(시작~종료)' },
                                { mode: 'specific_months', label: '특정월 복수' },
                              ] as { mode: PaybackPeriodMode; label: string }[]
                            ).map((tab) => (
                              <button
                                key={tab.mode}
                                type="button"
                                onClick={() => {
                                  if (tab.mode === 'ongoing') {
                                    handleUpdatePayback(item.id, {
                                      periodMode: 'ongoing',
                                      startMonth:
                                        item.startMonth || addYearMonths(joinMonth, 1),
                                      endMonth: undefined,
                                      autoSyncPlanPeriod: true,
                                    });
                                  } else if (tab.mode === 'range') {
                                    handleUpdatePayback(item.id, {
                                      periodMode: 'range',
                                      startMonth:
                                        item.startMonth || addYearMonths(joinMonth, 1),
                                      endMonth:
                                        item.endMonth ||
                                        addYearMonths(
                                          joinMonth,
                                          Math.max(1, form.maintenanceMonths || 1)
                                        ),
                                    });
                                  } else {
                                    const fallback =
                                      item.specificMonths && item.specificMonths.length > 0
                                        ? item.specificMonths
                                        : [item.startMonth || addYearMonths(joinMonth, 1)];
                                    handleUpdatePayback(item.id, {
                                      periodMode: 'specific_months',
                                      autoSyncPlanPeriod: false,
                                      specificMonths: fallback,
                                    });
                                  }
                                }}
                                className={`flex-auto text-center whitespace-nowrap px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                  item.periodMode === tab.mode
                                    ? 'bg-slate-800 text-emerald-300'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {item.periodMode === 'ongoing' ? (
                          <div className="space-y-2">
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                지급 시작월 (종료일 없이 회선 유지 중 계속 지급)
                              </label>
                              <input
                                type="month"
                                value={item.startMonth || ''}
                                onChange={(e) =>
                                  handleUpdatePayback(item.id, {
                                    startMonth: e.target.value,
                                    autoSyncPlanPeriod: false,
                                  })
                                }
                                className="w-full rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-xs"
                              />
                            </div>
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={Boolean(item.autoSyncPlanPeriod)}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  handleUpdatePayback(item.id, {
                                    autoSyncPlanPeriod: checked,
                                    ...(checked
                                      ? { startMonth: addYearMonths(joinMonth, 1) }
                                      : {}),
                                  });
                                }}
                                className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-950 text-emerald-500"
                              />
                              <span>
                                개통 다음달({addYearMonths(joinMonth, 1)}) 시작일 자동 연동
                              </span>
                            </label>
                          </div>
                        ) : item.periodMode === 'range' ? (
                          <div className="space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:items-end">
                              <div className="min-w-0">
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  처음 지급 월
                                </label>
                                <input
                                  type="month"
                                  value={item.startMonth || ''}
                                  onChange={(e) => {
                                    const nextStart = e.target.value;
                                    const count = Math.max(1, scheduledMonths.length || 1);
                                    const nextEnd = nextStart
                                      ? addYearMonths(nextStart, count - 1)
                                      : item.endMonth;
                                    handleUpdatePayback(item.id, {
                                      startMonth: nextStart,
                                      endMonth: nextEnd,
                                      autoSyncPlanPeriod: false,
                                    });
                                  }}
                                  className="w-full min-w-0 max-w-full rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-xs"
                                />
                              </div>
                              <div className="min-w-0">
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  지급 개월 수 (개월)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={60}
                                  placeholder="예: 6"
                                  value={
                                    durationDrafts[item.id] !== undefined
                                      ? durationDrafts[item.id]
                                      : String(Math.max(1, scheduledMonths.length || 1))
                                  }
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setDurationDrafts((prev) => ({ ...prev, [item.id]: raw }));
                                    const parsed = Number(raw);
                                    if (!raw || Number.isNaN(parsed) || parsed < 1) return;
                                    const clamped = Math.min(60, Math.floor(parsed));
                                    const baseStart = item.startMonth || addYearMonths(joinMonth, 1);
                                    handleUpdatePayback(item.id, {
                                      startMonth: baseStart,
                                      endMonth: addYearMonths(baseStart, clamped - 1),
                                      autoSyncPlanPeriod: false,
                                    });
                                  }}
                                  onBlur={() =>
                                    setDurationDrafts((prev) => {
                                      const next = { ...prev };
                                      delete next[item.id];
                                      return next;
                                    })
                                  }
                                  className="w-full min-w-0 max-w-full rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-xs"
                                />
                              </div>
                            </div>

                            <div className="min-w-0">
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                끝나는 달 (자동 계산 · 직접 수정 가능)
                              </label>
                              <input
                                type="month"
                                value={item.endMonth || ''}
                                onChange={(e) => {
                                  setDurationDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[item.id];
                                    return next;
                                  });
                                  handleUpdatePayback(item.id, {
                                    endMonth: e.target.value,
                                    autoSyncPlanPeriod: false,
                                  });
                                }}
                                className="w-full min-w-0 max-w-full rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-xs"
                              />
                            </div>

                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={Boolean(item.autoSyncPlanPeriod)}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  const count = Math.max(1, form.maintenanceMonths || 1);
                                  setDurationDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[item.id];
                                    return next;
                                  });
                                  handleUpdatePayback(item.id, {
                                    autoSyncPlanPeriod: checked,
                                    ...(checked
                                      ? {
                                          startMonth: addYearMonths(joinMonth, 1),
                                          endMonth: addYearMonths(joinMonth, count),
                                        }
                                      : {}),
                                  });
                                }}
                                className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-950 text-emerald-500"
                              />
                              <span>
                                개통 다음달부터 유지개월({Math.max(1, form.maintenanceMonths || 1)}개월) 자동 연동
                              </span>
                            </label>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="month"
                                value={draftMonth}
                                onChange={(e) =>
                                  setMonthDrafts((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddSpecificMonth(item.id, draftMonth)}
                                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
                              >
                                + 월 추가
                              </button>
                            </div>
                            {/* 빠른 월 추가 */}
                            <div className="flex items-center flex-wrap gap-1">
                              {[
                                { label: '당월', offset: 0 },
                                { label: '+1개월', offset: 1 },
                                { label: '+2개월', offset: 2 },
                                { label: '+3개월', offset: 3 },
                                { label: '+6개월', offset: 6 },
                              ].map((preset) => {
                                const ym = addYearMonths(joinMonth, preset.offset);
                                return (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => handleAddSpecificMonth(item.id, ym)}
                                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
                                  >
                                    {preset.label}({ym.slice(2)})
                                  </button>
                                );
                              })}
                            </div>
                            {/* 선택된 특정월 칩 */}
                            <div className="flex items-center flex-wrap gap-1.5">
                              {(item.specificMonths || []).length === 0 ? (
                                <span className="text-[11px] text-slate-500">
                                  지정된 월이 없습니다.
                                </span>
                              ) : (
                                (item.specificMonths || []).map((ym) => (
                                  <span
                                    key={ym}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200"
                                  >
                                    {ym}
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSpecificMonth(item.id, ym)}
                                      className="text-slate-400 hover:text-rose-400"
                                      aria-label={`${ym} 삭제`}
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 지급일 설정 */}
                      <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-300">
                            지급일 규칙
                          </span>
                          <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
                            {(
                              [
                                { mode: 'specific_day', label: '특정일' },
                                { mode: 'end_of_month', label: '매달말일' },
                                { mode: 'nth_week', label: '몇째주' },
                              ] as { mode: PaybackDayMode; label: string }[]
                            ).map((tab) => (
                              <button
                                key={tab.mode}
                                type="button"
                                onClick={() =>
                                  handleUpdatePayback(item.id, {
                                    payoutDayMode: tab.mode,
                                    ...(tab.mode === 'specific_day' && !item.dayOfMonth
                                      ? { dayOfMonth: 25 }
                                      : {}),
                                    ...(tab.mode === 'nth_week' && !item.weekOfMonth
                                      ? { weekOfMonth: 2, weekday: 5 }
                                      : {}),
                                  })
                                }
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                                  item.payoutDayMode === tab.mode
                                    ? 'bg-slate-800 text-sky-300'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {item.payoutDayMode === 'specific_day' && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-400">매월</span>
                            <input
                              type="number"
                              min={1}
                              max={31}
                              value={item.dayOfMonth || 1}
                              onChange={(e) =>
                                handleUpdatePayback(item.id, {
                                  dayOfMonth: Math.max(
                                    1,
                                    Math.min(31, Number(e.target.value) || 1)
                                  ),
                                })
                              }
                              className="w-20 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2.5 py-1 text-xs"
                            />
                            <span className="text-xs text-slate-400">일 지급</span>
                          </div>
                        )}

                        {item.payoutDayMode === 'end_of_month' && (
                          <p className="text-xs text-slate-400 py-1">
                            해당 월의 마지막 날(28일/29일/30일/31일)에 맞춰 자동 계산됩니다.
                          </p>
                        )}

                        {item.payoutDayMode === 'nth_week' && (
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={String(item.weekOfMonth || 1)}
                              onChange={(e) => {
                                const v = e.target.value;
                                handleUpdatePayback(item.id, {
                                  weekOfMonth:
                                    v === 'last' ? 'last' : (Number(v) as 1 | 2 | 3 | 4 | 5),
                                });
                              }}
                              className="rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-xs"
                            >
                              {WEEK_OPTIONS.map((opt) => (
                                <option key={String(opt.value)} value={String(opt.value)}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <select
                              value={
                                item.weekday === null || item.weekday === undefined
                                  ? 'none'
                                  : String(item.weekday)
                              }
                              onChange={(e) => {
                                const v = e.target.value;
                                handleUpdatePayback(item.id, {
                                  weekday: v === 'none' ? null : Number(v),
                                });
                              }}
                              className="rounded-lg border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-xs"
                            >
                              {WEEKDAY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="text-[11px] text-sky-300 pt-0.5">
                          지급 기준: {formatPayoutDayRule(item)}
                        </div>
                      </div>
                    </div>

                    {/* Row 3: 월별 지급 회차 & 수령 체크 */}
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                        <span className="text-slate-300">
                          총 <strong className="text-slate-100">{scheduledMonths.length}회</strong> 지급 ·{' '}
                          {isNonCash ? (
                            <strong className="text-violet-300">비현금성 상품 (금액 제외)</strong>
                          ) : (
                            <>
                              합계 <strong className="text-emerald-400">{formatCurrency(itemTotal)}</strong>
                            </>
                          )}
                        </span>
                        {scheduledMonths.length > 0 && (
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleSetAllReceivedForItem(item.id, true)}
                              className="text-indigo-300 hover:underline"
                            >
                              전체 수령
                            </button>
                            <span className="text-slate-600">|</span>
                            <button
                              type="button"
                              onClick={() => handleSetAllReceivedForItem(item.id, false)}
                              className="text-slate-400 hover:underline"
                            >
                              전체 해제
                            </button>
                          </div>
                        )}
                      </div>

                      {scheduledMonths.length > 0 && (
                        <div className="flex items-center flex-wrap gap-1.5">
                          {scheduledMonths.map((ym) => {
                            const isReceived = receivedSet.has(ym);
                            const dateLabel = getPayoutDateLabelForMonth(item, ym);
                            return (
                              <button
                                key={ym}
                                type="button"
                                onClick={() => handleToggleReceivedMonth(item.id, ym)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                                  isReceived
                                    ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/35'
                                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-500/40'
                                }`}
                                title="클릭하여 지급 수령 여부 전환"
                              >
                                {isReceived ? (
                                  <CheckCircle2 className="w-3 h-3 text-indigo-400" />
                                ) : (
                                  <CircleDashed className="w-3 h-3 text-slate-500" />
                                )}
                                <span className="font-mono">{dateLabel}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleAddPlanPayback}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              요금제 페이백 (익월~)
            </button>
            <button
              type="button"
              onClick={handleAddEventPayback}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              상품권/페이 추가
            </button>
          </div>
        </div>

        {/* 4. 주의사항 및 메모 */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            주의사항 및 메모 (선택)
          </label>
          <textarea
            rows={3}
            placeholder="예: 모요 경유 이벤트 / 익익월 말 상품권 발송 / 최소 유지기간 내 해지 시 페이백 제외"
            value={form.memo || ''}
            onChange={(e) => setForm({ ...form, memo: e.target.value })}
            className={`${inputClass} resize-y`}
          />
        </div>

        {/* 자동 계산 지표 미리보기 */}
        <div className="px-2.5 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="flex items-start justify-between gap-3 sm:block">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1 whitespace-nowrap shrink-0">
              <Calculator className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {form.status === '해지완료' ? '총 유지비 (요금·유심)' : '총 납부 예정액'}
            </span>
            <div className="text-right sm:text-left min-w-0">
              <div className="text-base font-bold text-slate-100 sm:mt-1">
                {formatCurrency(metrics.totalExpectedCost)}
              </div>
              <div className="text-[11px] text-slate-400 break-keep leading-snug">
                요금 {formatCurrency(metrics.expectedPlanFee)}
                {form.usimFee > 0 ? ` + 유심 ${formatCurrency(form.usimFee)}` : ''}
                {metrics.appliedFeeEndDate ? ` (${metrics.appliedFeeEndDate}까지)` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:block sm:border-l sm:border-emerald-500/25 sm:pl-4">
            <span className="text-xs font-medium text-slate-300">
              총 페이백 (수령 {formatCurrency(metrics.receivedPaybackAmount)})
            </span>
            <div className="text-base font-bold text-emerald-300 sm:mt-1">
              {formatCurrency(metrics.totalPaybackAmount)}
            </div>
          </div>

          <div className="flex items-start justify-between gap-2 sm:block sm:border-l sm:border-emerald-500/25 sm:pl-4">
            <span className="text-xs font-medium text-slate-300 inline-flex items-center gap-1 flex-wrap">
              <span>예상 순수익 (페이백 - 납부액)</span>
              <button
                type="button"
                onClick={() => setShowProfitHelp((prev) => !prev)}
                className="inline-flex items-center justify-center text-slate-400 hover:text-indigo-300 transition-colors shrink-0"
                aria-label="예상 순수익 계산 기준 설명 보기"
                aria-expanded={showProfitHelp}
                title="예상 순수익 계산 기준"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </span>
            <div className="text-right sm:text-left">
              <div
                className={`text-lg font-bold sm:mt-1 ${
                  metrics.expectedNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {metrics.expectedNetProfit >= 0 ? '+' : ''}
                {formatCurrency(metrics.expectedNetProfit)}
              </div>
            </div>
          </div>
          {showProfitHelp && (
            <div className="sm:col-span-3 rounded-lg bg-slate-950/80 border border-indigo-500/30 px-3 py-2 text-[11px] text-slate-300 leading-relaxed">
              요금제 페이백 및 비현금성 상품을 제외한 마지막 페이백 지급일(
              <span className="font-mono text-indigo-300">
                {metrics.appliedFeeEndDate || form.cancellableDate || '해지 가능일'}
              </span>
              )까지의 일할 요금({formatCurrency(metrics.expectedPlanFee)})과 유심비를 차감해
              계산했습니다.
            </div>
          )}
        </div>

        {/* 일정 당일 알림 설정 */}
        <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-emerald-500/35 cursor-pointer select-none transition-colors">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-slate-100">
                일정 당일 앱·푸시 알림 등록
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                회선 유지일(해지 가능일)과 미수령 페이백 지급 당일에 앱 뱃지·배너 및
                알림 목록으로 알려줍니다.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={form.scheduleAlertEnabled !== false}
            onChange={(e) =>
              setForm({ ...form, scheduleAlertEnabled: e.target.checked })
            }
            className="w-4 h-4 mt-1 rounded border-slate-600 bg-slate-900 accent-emerald-500 shrink-0 cursor-pointer"
          />
        </label>
      </form>
    </Modal>
  );
}
