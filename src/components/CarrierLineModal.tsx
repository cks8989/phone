import React, { useEffect, useId, useState } from 'react';
import { ArrowRightLeft, Bell, Calculator, Info, Layers, Plus, Trash2 } from 'lucide-react';
import {
  AddonPeriodPreset,
  CarrierAddonService,
  CarrierJoinType,
  CarrierLine,
  CarrierLineStatus,
  CarrierNetworkType,
  CarrierType,
  ContractPeriodPreset,
  MandatoryPeriodPreset,
  PlanChangePeriodPreset,
  PlanChangeRecord,
  SupportType,
} from '../types/line';
import {
  calculateAddonEndDate,
  calculateCarrierMaintenanceCost,
  calculateContractEndDate,
  calculateMandatoryEndDate,
  calculatePlanChangeDate,
  estimateCarrierPenalty,
  formatCurrency,
} from '../utils/calculations';
import { getTodayISO } from '../utils/date';
import { DDayBadge } from './common/Badges';
import { CurrencyInput } from './common/CurrencyInput';
import { Modal } from './common/Modal';
import { formatPhoneNumberInput } from '../utils/format';

interface CarrierLineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (line: CarrierLine) => void;
  initialLine: CarrierLine | null;
  isCopyMode?: boolean;
  numberPortNotice?: string | null;
}

const CARRIERS: CarrierType[] = ['SKT', 'KT', 'LGU+', '알뜰폰'];
const CARRIER_NETWORKS: CarrierNetworkType[] = ['SKT', 'KT', 'LGU+'];
const JOIN_TYPES: CarrierJoinType[] = ['번호이동', '기기변경', '신규'];
const STATUSES: CarrierLineStatus[] = ['유지중', '정지', '해지완료'];
const SUPPORT_TYPES: SupportType[] = ['공시지원금', '선택약정'];
const MANDATORY_PRESETS: MandatoryPeriodPreset[] = [
  'M+3',
  '93일',
  '186일',
  '12개월',
  '24개월',
  '직접입력',
];
const PLAN_CHANGE_PRESETS: PlanChangePeriodPreset[] = [
  'M+3',
  '93일',
  '120일',
  '186일',
  '직접입력',
];
const CONTRACT_PRESETS: ContractPeriodPreset[] = ['12개월', '24개월', '36개월', '직접입력'];
const ADDON_PERIOD_PRESETS: AddonPeriodPreset[] = [
  '당월유지',
  'M+1',
  'M+2',
  'M+3',
  '1개월',
  '2개월',
  '3개월',
  '6개월',
  '93일',
  '186일',
  '직접입력',
];

function createDefaultForm(): CarrierLine {
  const today = getTodayISO();
  const nowISO = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    carrier: 'SKT',
    mvnoCarrierName: '',
    mvnoNetwork: 'SKT',
    phoneNumber: '',
    deviceModel: '',
    holderMemo: '',
    openDate: today,
    joinType: '번호이동',
    planName: '',
    monthlyFee: 89000,
    previousCarrierFee: 0,
    status: '유지중',
    planChanges: [],
    addonServices: [],
    supportType: '공시지원금',
    publicSubsidyAmount: 500000,
    contractDiscountRate: 25,
    extraSupportAmount: 0,
    devicePurchaseCost: 0,
    usimFee: 0,
    deviceSaleAmount: 0,
    paybackAmount: 0,
    extraSupportMemo: '',
    mandatoryPreset: '186일',
    mandatoryEndDate: calculateMandatoryEndDate(today, '186일'),
    planChangePreset: '186일',
    planChangeDate: calculatePlanChangeDate(today, '186일'),
    planChangeMinFee: null,
    contractPreset: '24개월',
    contractEndDate: calculateContractEndDate(today, '24개월'),
    manualPenalty: null,
    cautionMemo: '',
    scheduleAlertEnabled: true,
    createdAt: nowISO,
    updatedAt: nowISO,
  };
}

const inputClass =
  'w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function CarrierLineModal({
  isOpen,
  onClose,
  onSave,
  initialLine,
  isCopyMode = false,
  numberPortNotice = null,
}: CarrierLineModalProps) {
  const formId = useId();
  const [form, setForm] = useState<CarrierLine>(createDefaultForm);
  const [manualPenaltyText, setManualPenaltyText] = useState<string>('');
  const [planChangeMinFeeText, setPlanChangeMinFeeText] = useState<string>('');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialLine) {
      const nowISO = new Date().toISOString();
      setForm({
        ...initialLine,
        id: isCopyMode ? crypto.randomUUID() : initialLine.id,
        createdAt: isCopyMode ? nowISO : initialLine.createdAt,
        updatedAt: nowISO,
        mvnoCarrierName: initialLine.mvnoCarrierName ?? '',
        mvnoNetwork: initialLine.mvnoNetwork ?? 'SKT',
        deviceModel: initialLine.deviceModel ?? '',
        previousCarrierFee: initialLine.previousCarrierFee ?? 0,
        previousCarrierPenalty: initialLine.previousCarrierPenalty ?? 0,
        extraSupportAmount: initialLine.extraSupportAmount ?? 0,
        devicePurchaseCost: initialLine.devicePurchaseCost ?? 0,
        usimFee: initialLine.usimFee ?? 0,
        deviceSaleAmount: initialLine.deviceSaleAmount ?? 0,
        paybackAmount: initialLine.paybackAmount ?? 0,
        planChangeMinFee: initialLine.planChangeMinFee ?? null,
        cautionMemo: initialLine.cautionMemo ?? '',
        scheduleAlertEnabled: initialLine.scheduleAlertEnabled ?? true,
        planChanges: initialLine.planChanges
          ? initialLine.planChanges.map((item) => ({
              ...item,
              id: isCopyMode ? crypto.randomUUID() : item.id,
            }))
          : [],
        addonServices: initialLine.addonServices
          ? initialLine.addonServices.map((item) => ({
              ...item,
              id: isCopyMode ? crypto.randomUUID() : item.id,
            }))
          : [],
      });
      setManualPenaltyText(
        initialLine.manualPenalty !== null ? String(initialLine.manualPenalty) : ''
      );
      setPlanChangeMinFeeText(
        initialLine.planChangeMinFee !== null && initialLine.planChangeMinFee !== undefined
          ? String(initialLine.planChangeMinFee)
          : ''
      );
    } else {
      const fresh = createDefaultForm();
      setForm(fresh);
      setManualPenaltyText('');
      setPlanChangeMinFeeText('');
    }
  }, [isOpen, initialLine, isCopyMode]);

  const handleOpenDateChange = (newOpenDate: string) => {
    setForm((prev) => ({
      ...prev,
      openDate: newOpenDate,
      mandatoryEndDate:
        prev.mandatoryPreset !== '직접입력'
          ? calculateMandatoryEndDate(newOpenDate, prev.mandatoryPreset)
          : prev.mandatoryEndDate,
      planChangeDate:
        prev.planChangePreset !== '직접입력'
          ? calculatePlanChangeDate(newOpenDate, prev.planChangePreset)
          : prev.planChangeDate,
      contractEndDate:
        prev.contractPreset !== '직접입력'
          ? calculateContractEndDate(newOpenDate, prev.contractPreset)
          : prev.contractEndDate,
    }));
  };

  const handleMandatoryPresetChange = (preset: MandatoryPeriodPreset) => {
    setForm((prev) => ({
      ...prev,
      mandatoryPreset: preset,
      mandatoryEndDate:
        preset !== '직접입력'
          ? calculateMandatoryEndDate(prev.openDate, preset)
          : prev.mandatoryEndDate,
    }));
  };

  const handlePlanChangePresetChange = (preset: PlanChangePeriodPreset) => {
    setForm((prev) => ({
      ...prev,
      planChangePreset: preset,
      planChangeDate:
        preset !== '직접입력'
          ? calculatePlanChangeDate(prev.openDate, preset)
          : prev.planChangeDate,
    }));
  };

  const handleContractPresetChange = (preset: ContractPeriodPreset) => {
    setForm((prev) => ({
      ...prev,
      contractPreset: preset,
      contractEndDate:
        preset !== '직접입력'
          ? calculateContractEndDate(prev.openDate, preset)
          : prev.contractEndDate,
    }));
  };

  const handleAddPlanChange = () => {
    const newRecord: PlanChangeRecord = {
      id: crypto.randomUUID(),
      changeDate: form.planChangeDate || getTodayISO(),
      planName: '',
      monthlyFee: 33000,
    };
    setForm((prev) => ({
      ...prev,
      planChanges: [...(prev.planChanges || []), newRecord],
    }));
  };

  const handleUpdatePlanChange = (
    id: string,
    patch: Partial<PlanChangeRecord>
  ) => {
    setForm((prev) => ({
      ...prev,
      planChanges: (prev.planChanges || []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const handleRemovePlanChange = (id: string) => {
    setForm((prev) => ({
      ...prev,
      planChanges: (prev.planChanges || []).filter((item) => item.id !== id),
    }));
  };

  const handleAddAddonService = () => {
    const startDate = form.openDate || getTodayISO();
    const defaultPreset: AddonPeriodPreset = 'M+2';
    const newAddon: CarrierAddonService = {
      id: crypto.randomUUID(),
      name: '',
      monthlyFee: 0,
      periodPreset: defaultPreset,
      startDate,
      endDate: calculateAddonEndDate(startDate, defaultPreset),
    };
    setForm((prev) => ({
      ...prev,
      addonServices: [...(prev.addonServices || []), newAddon],
    }));
  };

  const handleUpdateAddonService = (
    id: string,
    patch: Partial<CarrierAddonService>
  ) => {
    setForm((prev) => ({
      ...prev,
      addonServices: (prev.addonServices || []).map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        if (patch.periodPreset && patch.periodPreset !== '직접입력') {
          next.endDate = calculateAddonEndDate(
            next.startDate || prev.openDate,
            patch.periodPreset
          );
        } else if (
          patch.startDate !== undefined &&
          next.periodPreset &&
          next.periodPreset !== '직접입력'
        ) {
          next.endDate = calculateAddonEndDate(patch.startDate, next.periodPreset);
        }
        return next;
      }),
    }));
  };

  const handleRemoveAddonService = (id: string) => {
    setForm((prev) => ({
      ...prev,
      addonServices: (prev.addonServices || []).filter((item) => item.id !== id),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.carrier === '알뜰폰' && !(form.mvnoCarrierName || '').trim()) {
      setError('알뜰폰 업체명을 입력해 주세요.');
      return;
    }
    if (!form.phoneNumber.trim()) {
      setError('가입번호(전화번호)를 입력해 주세요.');
      return;
    }
    if (!form.planName.trim()) {
      setError('개통 시 요금제명을 입력해 주세요.');
      return;
    }
    if (!form.openDate) {
      setError('개통일을 입력해 주세요.');
      return;
    }

    const planChanges = (form.planChanges || [])
      .map((c) => ({
        ...c,
        planName: c.planName.trim(),
        monthlyFee: Math.max(0, Number(c.monthlyFee) || 0),
      }))
      .filter((c) => Boolean(c.changeDate))
      .sort((a, b) => a.changeDate.localeCompare(b.changeDate));

    for (const change of planChanges) {
      if (change.changeDate < form.openDate) {
        setError('요금제 변경일은 개통일 이후여야 합니다.');
        return;
      }
    }

    const addonServices = (form.addonServices || [])
      .map((addon) => ({
        ...addon,
        name: addon.name.trim(),
        monthlyFee: Math.max(0, Number(addon.monthlyFee) || 0),
        startDate: addon.startDate || form.openDate,
        endDate: addon.endDate || '',
      }))
      .filter((addon) => addon.name !== '' || addon.monthlyFee > 0);

    for (const addon of addonServices) {
      if (addon.endDate && addon.endDate < addon.startDate) {
        setError(
          `부가서비스(${addon.name || '항목'})의 유지 종료일은 시작일 이후여야 합니다.`
        );
        return;
      }
    }

    const parsedManual =
      manualPenaltyText.trim() === '' ? null : Math.max(0, Number(manualPenaltyText) || 0);
    const parsedMinFee =
      planChangeMinFeeText.trim() === '' ? null : Math.max(0, Number(planChangeMinFeeText) || 0);

    onSave({
      ...form,
      mvnoCarrierName:
        form.carrier === '알뜰폰' ? (form.mvnoCarrierName || '').trim() : '',
      mvnoNetwork: form.carrier === '알뜰폰' ? form.mvnoNetwork || 'SKT' : undefined,
      phoneNumber: form.phoneNumber.trim(),
      deviceModel: (form.deviceModel || '').trim(),
      holderMemo: form.holderMemo.trim(),
      planName: form.planName.trim(),
      extraSupportAmount: Math.max(0, Number(form.extraSupportAmount) || 0),
      devicePurchaseCost: Math.max(0, Number(form.devicePurchaseCost) || 0),
      usimFee: Math.max(0, Number(form.usimFee) || 0),
      deviceSaleAmount: Math.max(0, Number(form.deviceSaleAmount) || 0),
      paybackAmount: Math.max(0, Number(form.paybackAmount) || 0),
      planChangeMinFee: parsedMinFee,
      extraSupportMemo: form.extraSupportMemo.trim(),
      cautionMemo: (form.cautionMemo || '').trim(),
      planChanges,
      addonServices,
      manualPenalty: parsedManual,
      scheduleAlertEnabled: form.scheduleAlertEnabled !== false,
      updatedAt: new Date().toISOString(),
    });
    onClose();
  };

  const previewLine: CarrierLine = {
    ...form,
    extraSupportAmount: Math.max(0, Number(form.extraSupportAmount) || 0),
    devicePurchaseCost: Math.max(0, Number(form.devicePurchaseCost) || 0),
    usimFee: Math.max(0, Number(form.usimFee) || 0),
    deviceSaleAmount: Math.max(0, Number(form.deviceSaleAmount) || 0),
    paybackAmount: Math.max(0, Number(form.paybackAmount) || 0),
    planChangeMinFee:
      planChangeMinFeeText.trim() === '' ? null : Math.max(0, Number(planChangeMinFeeText) || 0),
    manualPenalty:
      manualPenaltyText.trim() === '' ? null : Math.max(0, Number(manualPenaltyText) || 0),
  };
  const previewPenalty = estimateCarrierPenalty(previewLine);
  const previewMaintenance = calculateCarrierMaintenanceCost(previewLine);

  const planChanges = form.planChanges || [];
  const addonServices = form.addonServices || [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        initialLine
          ? isCopyMode
            ? '일반 약정 회선 복사 등록'
            : '일반 약정 회선 수정'
          : '새 일반 약정 회선 등록'
      }
      subtitle="SKT / KT / LGU+ / 알뜰폰 약정 회선 정보, 요금제 변경(하향) 이력 및 예상 위약금을 관리합니다."
      maxWidthClass="max-w-3xl"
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
            className="px-5 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors shadow-sm"
          >
            {initialLine && !isCopyMode ? '수정 저장' : '회선 등록'}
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
              <label className="block text-xs font-medium text-slate-300 mb-1">통신사</label>
              <select
                value={form.carrier}
                onChange={(e) => {
                  const nextCarrier = e.target.value as CarrierType;
                  setForm({
                    ...form,
                    carrier: nextCarrier,
                    mvnoNetwork:
                      nextCarrier === '알뜰폰' ? form.mvnoNetwork || 'SKT' : form.mvnoNetwork,
                  });
                }}
                className={inputClass}
              >
                {CARRIERS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
                  const nextStatus = e.target.value as CarrierLineStatus;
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
                  해지일 기준 총 유지비 요약 (위약금 포함)
                </div>
                <div
                  className={`text-sm font-bold ${
                    previewMaintenance.totalCostWithPenalty <= 0
                      ? 'text-emerald-400'
                      : 'text-sky-300'
                  }`}
                >
                  {previewMaintenance.totalCostWithPenalty < 0 ? '순수익 ' : ''}
                  {formatCurrency(Math.abs(previewMaintenance.totalCostWithPenalty))}
                  {previewMaintenance.totalCostWithPenalty < 0 ? ' (흑자)' : ''}
                </div>
                <div className="text-[11px] text-slate-400">
                  {form.openDate && form.terminationDate
                    ? `${form.openDate} ~ ${form.terminationDate} 일할 계산 + 위약금 ${formatCurrency(previewPenalty.effectivePenalty)}`
                    : '해지 일자를 입력하면 해당 날짜까지의 총 유지비(위약금 포함)를 계산합니다.'}
                </div>
              </div>
            </div>
          )}

          {form.carrier === '알뜰폰' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
              <div>
                <label className="block text-xs font-medium text-emerald-300 mb-1">
                  알뜰폰 업체명 *
                </label>
                <input
                  type="text"
                  placeholder="예: 유모바일, KTM모바일, 헬로모바일, 프리티"
                  value={form.mvnoCarrierName || ''}
                  onChange={(e) => setForm({ ...form, mvnoCarrierName: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-emerald-300 mb-1">
                  사용 통신망 *
                </label>
                <select
                  value={form.mvnoNetwork || 'SKT'}
                  onChange={(e) =>
                    setForm({ ...form, mvnoNetwork: e.target.value as CarrierNetworkType })
                  }
                  className={inputClass}
                >
                  {CARRIER_NETWORKS.map((net) => (
                    <option key={net} value={net}>
                      {net}망
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                개통 핸드폰 기종
              </label>
              <input
                type="text"
                placeholder="예: 갤럭시 S25, 아이폰 16 프로"
                value={form.deviceModel || ''}
                onChange={(e) => setForm({ ...form, deviceModel: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">명의자 / 메모</label>
              <input
                type="text"
                placeholder="예: 본인 메인, 가족 서브"
                value={form.holderMemo}
                onChange={(e) => setForm({ ...form, holderMemo: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">개통일 *</label>
              <input
                type="date"
                value={form.openDate}
                onChange={(e) => handleOpenDateChange(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">가입유형</label>
              <select
                value={form.joinType}
                onChange={(e) => setForm({ ...form, joinType: e.target.value as CarrierJoinType })}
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

          {form.joinType === '번호이동' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  이전 통신사 요금 (원)
                </label>
                <CurrencyInput
                  value={form.previousCarrierFee ?? 0}
                  onChange={(val) => setForm({ ...form, previousCarrierFee: val ?? 0 })}
                  placeholder="예: 45,000"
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
                번호이동 첫달 요금·위약금 확인용 참고 금액입니다. 유지비 및 다른 비용 합계에는
                포함하지 않습니다.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                개통 시 요금제명 *
              </label>
              <input
                type="text"
                placeholder="예: 5GX 프라임"
                value={form.planName}
                onChange={(e) => setForm({ ...form, planName: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                개통 시 월 요금 (원, 정상가 기준)
              </label>
              <CurrencyInput
                value={form.monthlyFee}
                onChange={(val) => setForm({ ...form, monthlyFee: val ?? 0 })}
                className={inputClass}
              />
            </div>
          </div>
        </div>

        <hr className="border-slate-800" />

        {/* 2. 정책 및 단말기 비용 정보 */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            정책 및 단말기 비용 정보
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">지원금 유형</label>
              <div className="grid grid-cols-2 gap-2">
                {SUPPORT_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setForm({ ...form, supportType: type })}
                    className={`py-2 px-3 rounded-xl text-sm font-medium border transition-colors ${
                      form.supportType === type
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {form.supportType === '공시지원금' ? (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  공시지원금 금액 (원)
                </label>
                <CurrencyInput
                  value={form.publicSubsidyAmount}
                  onChange={(val) => setForm({ ...form, publicSubsidyAmount: val ?? 0 })}
                  className={inputClass}
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  선택약정 할인율 (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.contractDiscountRate}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contractDiscountRate: Math.max(0, Math.min(100, Number(e.target.value))),
                    })
                  }
                  className={inputClass}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                추가지원금 (원, 위약금 반영)
              </label>
              <CurrencyInput
                value={form.extraSupportAmount ?? 0}
                onChange={(val) => setForm({ ...form, extraSupportAmount: val ?? 0 })}
                placeholder="0"
                className={inputClass}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                선약/공시 무관 잔여기간 위약금 합산
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                핸드폰 구입비용 (원)
              </label>
              <CurrencyInput
                value={form.devicePurchaseCost ?? 0}
                onChange={(val) => setForm({ ...form, devicePurchaseCost: val ?? 0 })}
                placeholder="0"
                className={inputClass}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                단말기 실구매가(현금완납·할부원금)
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                유심비용 (원)
              </label>
              <CurrencyInput
                value={form.usimFee ?? 0}
                onChange={(val) => setForm({ ...form, usimFee: val ?? 0 })}
                placeholder="0"
                className={inputClass}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                유심 구매·발급 비용 (유지비 합산)
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                페이백 금액 (원)
              </label>
              <CurrencyInput
                value={form.paybackAmount ?? 0}
                onChange={(val) => setForm({ ...form, paybackAmount: val ?? 0 })}
                placeholder="0"
                className={inputClass}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                판매자 차비·페이백 수령액
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                핸드폰 판매금액 (원)
              </label>
              <CurrencyInput
                value={form.deviceSaleAmount ?? 0}
                onChange={(val) => setForm({ ...form, deviceSaleAmount: val ?? 0 })}
                placeholder="0"
                className={inputClass}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                해지 후 단말기 매각 금액 (유지비 차감)
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              추가지원금 / 판매자 정책 메모
            </label>
            <input
              type="text"
              placeholder="예: 추가지원금 10만원 + 판매자 차비 30만원 / 부가서비스 2종 M+2 유지 조건"
              value={form.extraSupportMemo}
              onChange={(e) => setForm({ ...form, extraSupportMemo: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <hr className="border-slate-800" />

        {/* 3. 핵심 기간 관리 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              핵심 기간 관리 (개통일 기준 자동 계산 · 직접 수정 가능)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* 의무유지기간 */}
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">의무유지기간</span>
                <select
                  value={form.mandatoryPreset}
                  onChange={(e) =>
                    handleMandatoryPresetChange(e.target.value as MandatoryPeriodPreset)
                  }
                  className="text-xs rounded-lg border border-slate-700 bg-slate-900 text-slate-200 px-2 py-1"
                >
                  {MANDATORY_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                value={form.mandatoryEndDate}
                onChange={(e) =>
                  setForm({
                    ...form,
                    mandatoryPreset: '직접입력',
                    mandatoryEndDate: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
              />
              <DDayBadge date={form.mandatoryEndDate} />
            </div>

            {/* 요금제유지기간 */}
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">요금제 하향 가능일</span>
                <select
                  value={form.planChangePreset}
                  onChange={(e) =>
                    handlePlanChangePresetChange(e.target.value as PlanChangePeriodPreset)
                  }
                  className="text-xs rounded-lg border border-slate-700 bg-slate-900 text-slate-200 px-2 py-1"
                >
                  {PLAN_CHANGE_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                value={form.planChangeDate}
                onChange={(e) =>
                  setForm({
                    ...form,
                    planChangePreset: '직접입력',
                    planChangeDate: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
              />
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  하향 가능 최소 요금 (원 이상)
                </label>
                <CurrencyInput
                  allowEmpty
                  placeholder="예: 45,000 (제한없음 시 비움)"
                  value={planChangeMinFeeText === '' ? null : Number(planChangeMinFeeText)}
                  onChange={(val) =>
                    setPlanChangeMinFeeText(val === null ? '' : String(val))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-2.5 py-1.5 text-xs"
                />
              </div>
              <DDayBadge date={form.planChangeDate} />
            </div>

            {/* 전체약정기간 */}
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">전체약정 만료일</span>
                <select
                  value={form.contractPreset}
                  onChange={(e) =>
                    handleContractPresetChange(e.target.value as ContractPeriodPreset)
                  }
                  className="text-xs rounded-lg border border-slate-700 bg-slate-900 text-slate-200 px-2 py-1"
                >
                  {CONTRACT_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                value={form.contractEndDate}
                onChange={(e) =>
                  setForm({
                    ...form,
                    contractPreset: '직접입력',
                    contractEndDate: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
              />
              <DDayBadge date={form.contractEndDate} />
            </div>
          </div>
        </div>

        <hr className="border-slate-800" />

        {/* 4. 요금제 변경(하향) 이력 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowRightLeft className="w-3.5 h-3.5 text-sky-400" />
                요금제 변경(하향) 이력
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                중간에 요금제를 변경한 경우 변경일과 변경 후 월 요금을 입력하면 구간별 일할 계산으로 위약금에 반영됩니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddPlanChange}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              요금제 변경 추가
            </button>
          </div>

          {planChanges.length === 0 ? (
            <div className="p-3 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-500 text-center">
              등록된 요금제 변경(하향) 이력이 없습니다. 개통 시 요금제({formatCurrency(form.monthlyFee)}) 기준으로 계산됩니다.
            </div>
          ) : (
            <div className="space-y-2.5">
              {planChanges.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      변경일 #{idx + 1} (언제)
                    </label>
                    <input
                      type="date"
                      value={item.changeDate}
                      onChange={(e) =>
                        handleUpdatePlanChange(item.id, { changeDate: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      변경 후 월 요금 (원)
                    </label>
                    <CurrencyInput
                      placeholder="예: 33,000"
                      value={item.monthlyFee}
                      onChange={(val) =>
                        handleUpdatePlanChange(item.id, {
                          monthlyFee: val ?? 0,
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      변경 요금제명 (선택)
                    </label>
                    <input
                      type="text"
                      placeholder="예: 33요금제"
                      value={item.planName}
                      onChange={(e) =>
                        handleUpdatePlanChange(item.id, { planName: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemovePlanChange(item.id)}
                      className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15 transition-colors"
                      title="변경 이력 삭제"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <hr className="border-slate-800" />

        {/* 5. 부가서비스 목록 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                부가서비스 목록 (일할계산 유지비 반영)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                가입한 부가서비스명, 월 금액, 유지기간을 등록하면 기간 내 일할 계산되어 순 유지비에 합산됩니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddAddonService}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              부가서비스 추가
            </button>
          </div>

          {addonServices.length === 0 ? (
            <div className="p-3 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-500 text-center">
              등록된 부가서비스가 없습니다.
            </div>
          ) : (
            <div className="space-y-2.5">
              {addonServices.map((addon, idx) => {
                const breakdown = previewMaintenance.addonBreakdowns.find(
                  (b) => b.id === addon.id
                );
                return (
                  <div
                    key={addon.id}
                    className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          부가서비스명 #{idx + 1}
                        </label>
                        <input
                          type="text"
                          placeholder="예: 우주패스, V컬러링, 단말보험"
                          value={addon.name}
                          onChange={(e) =>
                            handleUpdateAddonService(addon.id, { name: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          월 금액 (원)
                        </label>
                        <CurrencyInput
                          placeholder="예: 9,900"
                          value={addon.monthlyFee}
                          onChange={(val) =>
                            handleUpdateAddonService(addon.id, { monthlyFee: val ?? 0 })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          유지기간
                        </label>
                        <select
                          value={addon.periodPreset || '직접입력'}
                          onChange={(e) =>
                            handleUpdateAddonService(addon.id, {
                              periodPreset: e.target.value as AddonPeriodPreset,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-sm"
                        >
                          {ADDON_PERIOD_PRESETS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveAddonService(addon.id)}
                          className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15 transition-colors"
                          title="부가서비스 삭제"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          시작일
                        </label>
                        <input
                          type="date"
                          value={addon.startDate}
                          onChange={(e) =>
                            handleUpdateAddonService(addon.id, { startDate: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          유지 종료일 (비우면 계속 유지)
                        </label>
                        <input
                          type="date"
                          value={addon.endDate}
                          onChange={(e) =>
                            handleUpdateAddonService(addon.id, {
                              periodPreset: '직접입력',
                              endDate: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-4 flex flex-col sm:items-end justify-end gap-1 pt-2 sm:pt-4">
                        {addon.endDate ? (
                          <DDayBadge date={addon.endDate} />
                        ) : (
                          <span className="text-[11px] text-slate-500">종료일 미지정 (유지중)</span>
                        )}
                        <span className="text-[11px] text-amber-300 font-medium">
                          일할 발생: {formatCurrency(breakdown?.accruedFee ?? 0)}
                          {breakdown && breakdown.appliedDays > 0
                            ? ` (${breakdown.appliedDays}일)`
                            : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <hr className="border-slate-800" />

        {/* 6. 주의사항 및 메모 */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            주의사항 및 메모
          </h3>
          <textarea
            rows={3}
            placeholder="예:&#10;• 유심 기변 / 회선 정지 금지 기간 확인&#10;• 부가서비스 해지 예정일 및 결합할인 주의사항"
            value={form.cautionMemo || ''}
            onChange={(e) => setForm({ ...form, cautionMemo: e.target.value })}
            className={`${inputClass} resize-y`}
          />
        </div>

        <hr className="border-slate-800" />

        {/* 6. 예상 위약금 & 유지비 요약 */}
        <div className="px-2.5 py-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 text-indigo-300 font-semibold text-sm">
              <Calculator className="w-4 h-4 text-indigo-400" />
              {form.status === '해지완료'
                ? form.terminationDate
                  ? `해지일(${form.terminationDate}) 기준 위약금 (참고용)`
                  : '해지완료 위약금 (해지일 미입력)'
                : '오늘 해지 시 예상 위약금 (참고용)'}
            </div>
            <span className="text-base font-bold text-rose-400">
              {formatCurrency(previewPenalty.effectivePenalty)}
            </span>
          </div>

          <p className="text-xs text-slate-300 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
            <span>
              자동 추정치: <strong className="text-slate-100">{formatCurrency(previewPenalty.estimatedPenalty)}</strong> (
              {previewPenalty.formulaDescription})
            </span>
          </p>

          {previewPenalty.segments && previewPenalty.segments.length > 1 && (
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-slate-400">
                구간별 일할 누적 요금 · 할인 내역
              </div>
              {previewPenalty.segments.map((seg, i) => (
                <div
                  key={`${seg.startDate}-${i}`}
                  className="flex items-center justify-between gap-2 text-[11px] text-slate-300 flex-wrap"
                >
                  <span>
                    <span className="font-mono text-slate-400">
                      {seg.startDate} ~ {seg.endDate}
                    </span>{' '}
                    · {seg.planName || '요금제'} (월 {formatCurrency(seg.monthlyFee)})
                  </span>
                  <span className="font-semibold text-indigo-300">
                    발생요금 {formatCurrency(seg.billedFee)} (할인 {formatCurrency(seg.discountAmount)})
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 현재까지 유지비 미리보기 */}
          <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
              <span className="font-semibold text-slate-300">
                {form.status === '해지완료'
                  ? `해지 회선 총 유지비${form.terminationDate ? ` (${form.terminationDate} 해지)` : ''} (구입비 + 유심비 + 발생요금 + 부가서비스 + 위약금 - 페이백 - 판매금액)`
                  : '현재까지 순 유지비 (구입비 + 유심비 + 발생요금 + 부가서비스 - 페이백 - 판매금액)'}
              </span>
              <span
                className={`font-bold ${
                  (form.status === '해지완료'
                    ? previewMaintenance.totalCostWithPenalty
                    : previewMaintenance.netMaintenanceCost) <= 0
                    ? 'text-emerald-400'
                    : 'text-sky-300'
                }`}
              >
                {(form.status === '해지완료'
                  ? previewMaintenance.totalCostWithPenalty
                  : previewMaintenance.netMaintenanceCost) < 0
                  ? '순수익 '
                  : ''}
                {formatCurrency(
                  Math.abs(
                    form.status === '해지완료'
                      ? previewMaintenance.totalCostWithPenalty
                      : previewMaintenance.netMaintenanceCost
                  )
                )}
                {(form.status === '해지완료'
                  ? previewMaintenance.totalCostWithPenalty
                  : previewMaintenance.netMaintenanceCost) < 0
                  ? ' (흑자)'
                  : ''}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2">
              <span>
                구입비 {formatCurrency(previewMaintenance.devicePurchaseCost)} + 유심비{' '}
                {formatCurrency(previewMaintenance.usimFee)} + 기본요금{' '}
                {formatCurrency(previewMaintenance.accruedBilledFee)} + 부가서비스{' '}
                {formatCurrency(previewMaintenance.accruedAddonFee)}
                {form.status === '해지완료'
                  ? ` + 위약금 ${formatCurrency(previewPenalty.effectivePenalty)}`
                  : ''}{' '}
                - 페이백 {formatCurrency(previewMaintenance.paybackAmount)} - 판매{' '}
                {formatCurrency(previewMaintenance.deviceSaleAmount)}
              </span>
              <span>
                {form.status === '해지완료' ? '위약금 포함 총 유지비:' : '위약금 포함 해지 시:'}{' '}
                <strong className="text-slate-200">
                  {formatCurrency(previewMaintenance.totalCostWithPenalty)}
                </strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                수동 위약금 덮어쓰기 (통신사 앱 조회 금액, 비워두면 자동 계산)
              </label>
              <CurrencyInput
                allowEmpty
                placeholder="예: 345,000 (미입력 시 자동 계산)"
                value={manualPenaltyText === '' ? null : Number(manualPenaltyText)}
                onChange={(val) => setManualPenaltyText(val === null ? '' : String(val))}
                className={inputClass}
              />
            </div>
            {manualPenaltyText !== '' && (
              <button
                type="button"
                onClick={() => setManualPenaltyText('')}
                className="text-xs text-slate-400 hover:text-slate-200 underline justify-self-start pb-2"
              >
                수동 입력 지우고 자동 계산 사용
              </button>
            )}
          </div>
        </div>

        {/* 일정 당일 알림 설정 */}
        <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500/35 cursor-pointer select-none transition-colors">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-slate-100">
                일정 당일 앱·푸시 알림 등록
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                요금제 하향 가능일 · 의무유지 종료일 · 약정 만료일 · 부가서비스 종료일 당일에
                앱 뱃지·배너 및 알림 목록으로 알려줍니다.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={form.scheduleAlertEnabled !== false}
            onChange={(e) =>
              setForm({ ...form, scheduleAlertEnabled: e.target.checked })
            }
            className="w-4 h-4 mt-1 rounded border-slate-600 bg-slate-900 accent-indigo-500 shrink-0 cursor-pointer"
          />
        </label>
      </form>
    </Modal>
  );
}
