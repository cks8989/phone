import {
  AddonPeriodPreset,
  CarrierAddonService,
  CarrierLine,
  ContractPeriodPreset,
  MandatoryPeriodPreset,
  MvnoLine,
  PaybackItem,
  PaybackType,
  PlanChangePeriodPreset,
  PlanChangeRecord,
} from '../types/line';
import {
  addDaysISO,
  addMonthsISO,
  addYearMonths,
  calcMPlusMonthsEndISO,
  diffDays,
  enumerateYearMonths,
  formatDateISO,
  getCurrentYearMonth,
  getDaysInMonth,
  getTodayISO,
  isDateWithinYearMonth,
  parseDateISO,
  toYearMonth,
} from './date';
import { adjustToPrecedingBusinessDay } from './holidays';

export function formatCurrency(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString('ko-KR')}원`;
}

export function formatNumber(amount: number): string {
  return Math.round(amount).toLocaleString('ko-KR');
}

export function calculateMandatoryEndDate(openDate: string, preset: MandatoryPeriodPreset): string {
  if (!openDate) return '';
  switch (preset) {
    case 'M+3':
      return calcMPlusMonthsEndISO(openDate, 3);
    case '93일':
      return addDaysISO(openDate, 93);
    case '186일':
      return addDaysISO(openDate, 186);
    case '12개월':
      return addMonthsISO(openDate, 12);
    case '24개월':
      return addMonthsISO(openDate, 24);
    default:
      return '';
  }
}

export function calculatePlanChangeDate(openDate: string, preset: PlanChangePeriodPreset): string {
  if (!openDate) return '';
  switch (preset) {
    case 'M+3':
      return calcMPlusMonthsEndISO(openDate, 3);
    case '93일':
      return addDaysISO(openDate, 93);
    case '120일':
      return addDaysISO(openDate, 120);
    case '186일':
      return addDaysISO(openDate, 186);
    default:
      return '';
  }
}

export function calculateContractEndDate(openDate: string, preset: ContractPeriodPreset): string {
  if (!openDate) return '';
  switch (preset) {
    case '12개월':
      return addMonthsISO(openDate, 12);
    case '24개월':
      return addMonthsISO(openDate, 24);
    case '36개월':
      return addMonthsISO(openDate, 36);
    default:
      return '';
  }
}

export function calculateAddonEndDate(startDate: string, preset: AddonPeriodPreset): string {
  if (!startDate) return '';
  switch (preset) {
    case '당월유지':
      return calcMPlusMonthsEndISO(startDate, 0);
    case 'M+1':
      return calcMPlusMonthsEndISO(startDate, 1);
    case 'M+2':
      return calcMPlusMonthsEndISO(startDate, 2);
    case 'M+3':
      return calcMPlusMonthsEndISO(startDate, 3);
    case '1개월':
      return addDaysISO(addMonthsISO(startDate, 1), -1);
    case '2개월':
      return addDaysISO(addMonthsISO(startDate, 2), -1);
    case '3개월':
      return addDaysISO(addMonthsISO(startDate, 3), -1);
    case '6개월':
      return addDaysISO(addMonthsISO(startDate, 6), -1);
    case '93일':
      return addDaysISO(startDate, 92);
    case '186일':
      return addDaysISO(startDate, 185);
    default:
      return '';
  }
}

export interface AddonAccruedBreakdown {
  id: string;
  name: string;
  monthlyFee: number;
  startDate: string;
  endDate: string;
  accruedFee: number;
  appliedDays: number;
}

/**
 * 부가서비스별 유지기간(startDate ~ endDate) 동안의 일할 계산 누적 요금 산출
 * - 종료일이 지정된 경우 종료일(포함)까지, 미지정 시 기준일 전날(불산입)까지 일할 계산
 */
export function calculateAddonServicesAccrued(
  line: CarrierLine,
  baseDateISO: string = getTodayISO()
): { totalFee: number; items: AddonAccruedBreakdown[] } {
  const addons: CarrierAddonService[] = line.addonServices || [];
  if (addons.length === 0 || !baseDateISO) {
    return { totalFee: 0, items: [] };
  }

  const items: AddonAccruedBreakdown[] = addons.map((addon) => {
    const startDate = addon.startDate || line.openDate;
    const monthlyFee = Math.max(0, addon.monthlyFee || 0);
    const endDate = addon.endDate || '';

    if (!startDate || monthlyFee <= 0 || startDate >= baseDateISO) {
      return {
        id: addon.id,
        name: addon.name,
        monthlyFee,
        startDate,
        endDate,
        accruedFee: 0,
        appliedDays: 0,
      };
    }

    if (endDate && endDate < startDate) {
      return {
        id: addon.id,
        name: addon.name,
        monthlyFee,
        startDate,
        endDate,
        accruedFee: 0,
        appliedDays: 0,
      };
    }

    const endExclusiveISO = endDate
      ? (() => {
          const endPlusOne = addDaysISO(endDate, 1);
          return endPlusOne < baseDateISO ? endPlusOne : baseDateISO;
        })()
      : baseDateISO;

    if (endExclusiveISO <= startDate) {
      return {
        id: addon.id,
        name: addon.name,
        monthlyFee,
        startDate,
        endDate,
        accruedFee: 0,
        appliedDays: 0,
      };
    }

    const cursor = parseDateISO(startDate);
    const endDateObj = parseDateISO(endExclusiveISO);
    let rawFee = 0;
    let appliedDays = 0;

    while (cursor < endDateObj) {
      const daysInMonth = getDaysInMonth(cursor.getFullYear(), cursor.getMonth());
      rawFee += monthlyFee / daysInMonth;
      appliedDays += 1;
      cursor.setDate(cursor.getDate() + 1);
    }

    return {
      id: addon.id,
      name: addon.name,
      monthlyFee,
      startDate,
      endDate,
      accruedFee: floorTo10Won(rawFee),
      appliedDays,
    };
  });

  const totalFee = items.reduce((sum, item) => sum + item.accruedFee, 0);
  return { totalFee, items };
}

export interface CurrentPlanInfo {
  planName: string;
  monthlyFee: number;
  hasChanged: boolean;
  latestChange: PlanChangeRecord | null;
  sortedChanges: PlanChangeRecord[];
}

export function getSortedPlanChanges(line: CarrierLine): PlanChangeRecord[] {
  return [...(line.planChanges || [])]
    .filter((c) => Boolean(c.changeDate))
    .sort((a, b) => a.changeDate.localeCompare(b.changeDate));
}

export function getCurrentPlanInfo(
  line: CarrierLine,
  baseDateISO: string = getTodayISO()
): CurrentPlanInfo {
  const sortedChanges = getSortedPlanChanges(line);
  const appliedChanges = sortedChanges.filter((c) => c.changeDate <= baseDateISO);
  if (appliedChanges.length === 0) {
    return {
      planName: line.planName,
      monthlyFee: line.monthlyFee,
      hasChanged: false,
      latestChange: null,
      sortedChanges,
    };
  }
  const latest = appliedChanges[appliedChanges.length - 1];
  return {
    planName: latest.planName.trim() || line.planName,
    monthlyFee: latest.monthlyFee,
    hasChanged: true,
    latestChange: latest,
    sortedChanges,
  };
}

export interface DiscountSegmentBreakdown {
  startDate: string;
  endDate: string;
  planName: string;
  monthlyFee: number;
  grossFee: number;
  discountAmount: number;
  billedFee: number;
}

export interface CarrierAccruedSummary {
  totalGrossFee: number;
  totalDiscount: number;
  totalBilledFee: number;
  segments: DiscountSegmentBreakdown[];
}

/**
 * 개통일(포함) ~ 기준일 전날(불산입)까지 요금제 변경 이력을 반영한 일할 발생 요금/할인액 계산
 */
export function calculateCarrierAccruedAmounts(
  line: CarrierLine,
  endISO: string
): CarrierAccruedSummary {
  if (!line.openDate || !endISO || endISO <= line.openDate) {
    return {
      totalGrossFee: 0,
      totalDiscount: 0,
      totalBilledFee: 0,
      segments: [],
    };
  }

  const discountRate =
    line.supportType === '선택약정'
      ? Math.max(0, Math.min(100, line.contractDiscountRate)) / 100
      : 0;

  const sortedChanges = getSortedPlanChanges(line).filter(
    (c) => c.changeDate < endISO
  );

  const segmentMap = new Map<
    string,
    {
      startDate: string;
      endDate: string;
      planName: string;
      monthlyFee: number;
      rawGross: number;
      rawDiscount: number;
    }
  >();

  const cursor = parseDateISO(line.openDate);
  const endDateObj = parseDateISO(endISO);
  let totalRawGross = 0;
  let totalRawDiscount = 0;

  while (cursor < endDateObj) {
    const dayISO = formatDateISO(cursor);
    const daysInMonth = getDaysInMonth(cursor.getFullYear(), cursor.getMonth());

    let segKey = 'initial';
    let activeFee = line.monthlyFee;
    let activePlanName = line.planName;

    for (const change of sortedChanges) {
      if (change.changeDate <= dayISO) {
        segKey = change.id;
        activeFee = change.monthlyFee;
        activePlanName = change.planName.trim() || line.planName;
      } else {
        break;
      }
    }

    const safeFee = Math.max(0, activeFee);
    const dailyGross = safeFee / daysInMonth;
    const dailyDiscount = (safeFee * discountRate) / daysInMonth;
    totalRawGross += dailyGross;
    totalRawDiscount += dailyDiscount;

    const existing = segmentMap.get(segKey);
    if (existing) {
      existing.endDate = dayISO;
      existing.rawGross += dailyGross;
      existing.rawDiscount += dailyDiscount;
    } else {
      segmentMap.set(segKey, {
        startDate: dayISO,
        endDate: dayISO,
        planName: activePlanName,
        monthlyFee: safeFee,
        rawGross: dailyGross,
        rawDiscount: dailyDiscount,
      });
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  const segments: DiscountSegmentBreakdown[] = Array.from(segmentMap.values()).map((seg) => {
    const grossFee = floorTo10Won(seg.rawGross);
    const discountAmount = floorTo10Won(seg.rawDiscount);
    return {
      startDate: seg.startDate,
      endDate: seg.endDate,
      planName: seg.planName,
      monthlyFee: seg.monthlyFee,
      grossFee,
      discountAmount,
      billedFee: Math.max(0, grossFee - discountAmount),
    };
  });

  const totalGrossFee = floorTo10Won(totalRawGross);
  const totalDiscount = floorTo10Won(totalRawDiscount);
  const totalBilledFee = Math.max(0, totalGrossFee - totalDiscount);

  return {
    totalGrossFee,
    totalDiscount,
    totalBilledFee,
    segments,
  };
}

export interface PenaltyEstimateResult {
  basePenalty: number; // 공시지원금 또는 선택약정 기본 위약금 (원)
  extraSupportPenalty: number; // 추가지원금 잔여기간 위약금 (원)
  estimatedPenalty: number; // 자동 계산 총 위약금 (원)
  effectivePenalty: number; // 수동 위약금 우선 적용된 최종 위약금 (원)
  isManual: boolean;
  formulaDescription: string;
  segments?: DiscountSegmentBreakdown[];
}

/**
 * 약정 기간별 전액 반환 기준일수 (공시지원금/선택약정 공통)
 * - 12개월 이하 약정 (~365일): 90일
 * - 24개월 이하 약정 (~730일): 180일
 * - 36개월 등 장기 약정: 총 약정일수의 25%
 */
function getContractGraceDays(line: CarrierLine, totalContractDays: number): number {
  if (line.contractPreset === '12개월' || totalContractDays <= 400) {
    return 90;
  }
  if (line.contractPreset === '24개월' || totalContractDays <= 800) {
    return 180;
  }
  return Math.round(totalContractDays * 0.25);
}

function floorTo10Won(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor(amount / 10) * 10;
}

/**
 * 기준일(기본값: 오늘, 해지완료 회선은 해지일자) 해지 시 예상 위약금 자동 계산 (통신 3사 표준 산식 기반 참고용 추정치)
 * - 해지완료 상태라도 해지일자(terminationDate) 또는 명시된 기준일(baseDateISO)이 있으면 해당 날짜 기준으로 계산
 * - 해지완료 상태에서 해지일자가 미입력된 경우 0원 (수동 입력값 우선 적용)
 * - 기준일수(graceDays): 12개월 약정 90일, 24개월 약정 180일 (36개월 등 장기 약정은 총 일수의 25%)
 * - 반환율(penaltyRatio):
 *   - 기준일수 이내: 100%
 *   - 기준일수 초과: 잔여 약정일수 ÷ (총 약정일수 - 기준일수)
 * - 공시지원금: 공시지원금 × 반환율 (10원 미만 절사)
 * - 선택약정: 누적 할인액 × 반환율 (10원 미만 절사)
 * - 추가지원금: 선약/공시 관계없이 추가지원금 × 반환율 합산 (10원 미만 절사)
 */
export function estimateCarrierPenalty(
  line: CarrierLine,
  baseDateISO?: string
): PenaltyEstimateResult {
  const hasValidTerminationDate =
    typeof line.terminationDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(line.terminationDate);

  if (line.status === '해지완료' && !baseDateISO && !hasValidTerminationDate) {
    const isManual = line.manualPenalty !== null && line.manualPenalty >= 0;
    return {
      basePenalty: 0,
      extraSupportPenalty: 0,
      estimatedPenalty: 0,
      effectivePenalty: isManual ? (line.manualPenalty as number) : 0,
      isManual,
      formulaDescription: isManual
        ? '수동 입력값 적용 (해지일 미입력)'
        : '해지완료 회선 (해지일 미입력 · 위약금 계산 불가)',
    };
  }

  const effectiveBaseDateISO =
    baseDateISO ||
    (line.status === '해지완료' && hasValidTerminationDate
      ? (line.terminationDate as string)
      : getTodayISO());

  const totalContractDays = Math.max(1, diffDays(line.openDate, line.contractEndDate));
  const elapsedDays = Math.max(0, diffDays(line.openDate, effectiveBaseDateISO));
  const remainingDays = Math.max(0, diffDays(effectiveBaseDateISO, line.contractEndDate));
  const graceDays = getContractGraceDays(line, totalContractDays);
  const currentPlan = getCurrentPlanInfo(line, effectiveBaseDateISO);

  let basePenalty = 0;
  let extraSupportPenalty = 0;
  let formulaDescription = '';
  let segments: DiscountSegmentBreakdown[] | undefined;

  if (remainingDays <= 0) {
    basePenalty = 0;
    extraSupportPenalty = 0;
    formulaDescription = '약정 만료 완료 (예상 위약금 0원)';
  } else if (effectiveBaseDateISO < line.openDate) {
    basePenalty = 0;
    extraSupportPenalty = 0;
    formulaDescription = '개통 전 일자 (예상 위약금 0원)';
  } else {
    const isWithinGrace = elapsedDays <= graceDays || totalContractDays <= graceDays;
    const denominator = Math.max(1, totalContractDays - graceDays);
    const penaltyRatio = isWithinGrace ? 1 : Math.min(1, remainingDays / denominator);
    const ratioLabel = isWithinGrace
      ? `${graceDays}일 이내 100%`
      : `잔여 ${remainingDays}일/${denominator}일 (${(penaltyRatio * 100).toFixed(1)}%)`;

    const extraSupport = Math.max(0, line.extraSupportAmount ?? 0);
    extraSupportPenalty = floorTo10Won(extraSupport * penaltyRatio);

    if (line.supportType === '공시지원금') {
      const subsidy = Math.max(0, line.publicSubsidyAmount);
      basePenalty = floorTo10Won(subsidy * penaltyRatio);
      formulaDescription = `개통 ${elapsedDays}일차 · 공시 ${formatCurrency(basePenalty)}`;
      if (extraSupport > 0) {
        formulaDescription += ` + 추가지원 ${formatCurrency(extraSupportPenalty)}`;
      }
      formulaDescription += ` (${ratioLabel})`;

      if (currentPlan.hasChanged && currentPlan.latestChange) {
        const isEarlyDowngrade =
          Boolean(line.planChangeDate) &&
          currentPlan.latestChange.changeDate < line.planChangeDate &&
          currentPlan.monthlyFee < line.monthlyFee;
        const isBelowMinFee =
          (line.planChangeMinFee ?? 0) > 0 &&
          currentPlan.monthlyFee < (line.planChangeMinFee ?? 0);

        if (isEarlyDowngrade) {
          formulaDescription += ` · 하향가능일 이전 변경(${currentPlan.latestChange.changeDate}) 차액정산 별도 확인 필요`;
        } else if (isBelowMinFee) {
          formulaDescription += ` · 최소 요금(${formatCurrency(
            line.planChangeMinFee ?? 0
          )}) 미만 변경 차액정산 확인 필요`;
        }
      }
    } else {
      const effectiveEndISO =
        line.contractEndDate && line.contractEndDate < effectiveBaseDateISO
          ? line.contractEndDate
          : effectiveBaseDateISO;
      const accrued = calculateCarrierAccruedAmounts(line, effectiveEndISO);
      segments = accrued.segments;
      basePenalty = floorTo10Won(accrued.totalDiscount * penaltyRatio);

      const appliedChangeCount = Math.max(0, accrued.segments.length - 1);
      const changeSuffix =
        appliedChangeCount > 0 ? `(변경 ${appliedChangeCount}회 반영)` : '';
      formulaDescription = `누적할인 ${formatCurrency(
        accrued.totalDiscount
      )}${changeSuffix} × ${ratioLabel}`;
      if (extraSupport > 0) {
        formulaDescription += ` + 추가지원 위약금 ${formatCurrency(extraSupportPenalty)}`;
      }
    }
  }

  if (line.status === '해지완료' && !baseDateISO && hasValidTerminationDate) {
    formulaDescription = `해지일 ${effectiveBaseDateISO} 기준 · ${formulaDescription}`;
  }

  const estimatedPenalty = basePenalty + extraSupportPenalty;
  const isManual = line.manualPenalty !== null && line.manualPenalty >= 0;
  return {
    basePenalty,
    extraSupportPenalty,
    estimatedPenalty,
    effectivePenalty: isManual ? (line.manualPenalty as number) : estimatedPenalty,
    isManual,
    formulaDescription: isManual
      ? `수동 입력값 적용 (추정치: ${formatCurrency(estimatedPenalty)})`
      : formulaDescription,
    segments,
  };
}

export interface CarrierMaintenanceSummary {
  devicePurchaseCost: number; // 핸드폰 구입비용
  usimFee: number; // 유심비용
  deviceSaleAmount: number; // 해지 후 핸드폰 판매금액
  accruedGrossFee: number; // 가입일~현재 정상 요금 합계
  accruedDiscount: number; // 가입일~현재 선택약정 할인 합계
  accruedBilledFee: number; // 가입일~현재 실제 기본요금 발생액
  accruedAddonFee: number; // 가입일~현재 부가서비스 일할 발생액
  addonBreakdowns: AddonAccruedBreakdown[]; // 부가서비스별 일할 내역
  paybackAmount: number; // 페이백 금액
  netMaintenanceCost: number; // 현재까지 순 유지비 = 구입비 + 유심비 + 발생요금 + 부가서비스 - 페이백 - 판매금액
  totalCostWithPenalty: number; // 오늘 해지 시 위약금 포함 총 비용
}

/**
 * 가입일로부터 현재까지 발생한 요금, 부가서비스, 유심비, 핸드폰 구입/판매비용, 페이백을 반영한 유지비 계산
 */
export function calculateCarrierMaintenanceCost(
  line: CarrierLine,
  baseDateISO?: string
): CarrierMaintenanceSummary {
  const effectiveDateISO =
    baseDateISO ||
    (line.status === '해지완료' &&
    typeof line.terminationDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(line.terminationDate)
      ? line.terminationDate
      : getTodayISO());
  const accrued = calculateCarrierAccruedAmounts(line, effectiveDateISO);
  const addonSummary = calculateAddonServicesAccrued(line, effectiveDateISO);
  const devicePurchaseCost = Math.max(0, line.devicePurchaseCost ?? 0);
  const usimFee = Math.max(0, line.usimFee ?? 0);
  const deviceSaleAmount = Math.max(0, line.deviceSaleAmount ?? 0);
  const paybackAmount = Math.max(0, line.paybackAmount ?? 0);
  const netMaintenanceCost =
    devicePurchaseCost +
    usimFee +
    accrued.totalBilledFee +
    addonSummary.totalFee -
    paybackAmount -
    deviceSaleAmount;
  const penalty = estimateCarrierPenalty(line, effectiveDateISO);

  return {
    devicePurchaseCost,
    usimFee,
    deviceSaleAmount,
    accruedGrossFee: accrued.totalGrossFee,
    accruedDiscount: accrued.totalDiscount,
    accruedBilledFee: accrued.totalBilledFee,
    accruedAddonFee: addonSummary.totalFee,
    addonBreakdowns: addonSummary.items,
    paybackAmount,
    netMaintenanceCost,
    totalCostWithPenalty: netMaintenanceCost + penalty.effectivePenalty,
  };
}

/**
 * 쌀먹 회선 해지 가능일 계산 (가입일 + 필수 유지 개월 수)
 */
export function calculateMvnoCancellableDate(joinDate: string, maintenanceMonths: number): string {
  if (!joinDate) return '';
  return addMonthsISO(joinDate, Math.max(0, maintenanceMonths));
}

const WEEKDAY_NAMES_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;

export const NON_CASH_PAYBACK_TYPE: PaybackType = '비현금성 상품';

export function isNonCashPaybackItem(item: Pick<PaybackItem, 'paybackType'>): boolean {
  return item.paybackType === NON_CASH_PAYBACK_TYPE;
}

export function getEffectivePaybacks(line: MvnoLine): PaybackItem[] {
  if (Array.isArray(line.paybacks)) {
    return line.paybacks;
  }
  if (!line.paybackAmount && !line.paybackExpectedMonth) {
    return [];
  }
  return [
    {
      id: `legacy-${line.id}`,
      title: `${line.paybackType} 페이백`,
      paybackType: line.paybackType,
      amount: line.paybackAmount,
      periodMode: 'specific_months',
      specificMonths: line.paybackExpectedMonth ? [line.paybackExpectedMonth] : [],
      payoutDayMode: 'end_of_month',
      receivedMonths:
        line.isPaybackReceived && line.paybackExpectedMonth ? [line.paybackExpectedMonth] : [],
    },
  ];
}

export function getPaybackMonths(item: PaybackItem, line?: MvnoLine): string[] {
  if (item.periodMode === 'ongoing') {
    const startMonth =
      item.startMonth ||
      (line?.joinDate ? addYearMonths(toYearMonth(line.joinDate), 1) : getCurrentYearMonth());
    if (!/^\d{4}-\d{2}$/.test(startMonth)) return [];

    const currentMonth = getCurrentYearMonth();
    let targetEnd = currentMonth;

    if (line) {
      const joinMonth = toYearMonth(line.joinDate) || startMonth;
      const maintEnd = addYearMonths(joinMonth, Math.max(1, line.maintenanceMonths || 1));
      const cancelEnd = line.cancellableDate ? toYearMonth(line.cancellableDate) : maintEnd;

      if (line.status === '해지완료') {
        targetEnd =
          (line.terminationDate && /^\d{4}-\d{2}-\d{2}$/.test(line.terminationDate)
            ? toYearMonth(line.terminationDate)
            : '') ||
          cancelEnd ||
          maintEnd;
      } else {
        targetEnd = maintEnd > currentMonth ? maintEnd : currentMonth;
      }
    }

    const received = (item.receivedMonths || []).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
    const maxReceived = received[received.length - 1];
    if (maxReceived && maxReceived > targetEnd) {
      targetEnd = maxReceived;
    }
    if (targetEnd < startMonth) {
      targetEnd = startMonth;
    }
    return enumerateYearMonths(startMonth, targetEnd);
  }

  if (item.periodMode === 'range') {
    return enumerateYearMonths(item.startMonth || '', item.endMonth || '');
  }
  return Array.from(
    new Set((item.specificMonths || []).filter((m) => /^\d{4}-\d{2}$/.test(m)))
  ).sort();
}

export function isPaybackActiveInMonth(
  item: PaybackItem,
  line: MvnoLine,
  yearMonth: string
): boolean {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return false;
  if (item.periodMode === 'ongoing') {
    const startMonth =
      item.startMonth ||
      (line.joinDate ? addYearMonths(toYearMonth(line.joinDate), 1) : '');
    if (!startMonth || yearMonth < startMonth) return false;
    if (line.status === '해지완료') {
      const joinMonth = toYearMonth(line.joinDate) || startMonth;
      const endMonth =
        (line.cancellableDate ? toYearMonth(line.cancellableDate) : '') ||
        addYearMonths(joinMonth, Math.max(1, line.maintenanceMonths || 1));
      return yearMonth <= endMonth;
    }
    return true;
  }
  return getPaybackMonths(item, line).includes(yearMonth);
}

export function syncPlanPaybacksWithJoinInfo(
  paybacks: PaybackItem[],
  joinDate: string,
  maintenanceMonths: number
): PaybackItem[] {
  const joinMonth = toYearMonth(joinDate);
  if (!joinMonth) return paybacks;
  const count = Math.max(1, maintenanceMonths || 1);
  const startMonth = addYearMonths(joinMonth, 1);
  const endMonth = addYearMonths(joinMonth, count);

  return paybacks.map((item) => {
    if (!item.autoSyncPlanPeriod) return item;
    if (item.periodMode === 'ongoing') {
      return {
        ...item,
        startMonth,
      };
    }
    return {
      ...item,
      periodMode: 'range',
      startMonth,
      endMonth,
    };
  });
}

export function formatPayoutDayRule(item: PaybackItem): string {
  if (item.payoutDayMode === 'end_of_month') {
    return '매달 말일';
  }
  if (item.payoutDayMode === 'specific_day') {
    const day = Math.max(1, Math.min(31, item.dayOfMonth || 1));
    return `매월 ${day}일`;
  }
  const weekText =
    item.weekOfMonth === 'last' ? '마지막주' : `${item.weekOfMonth || 1}째주`;
  if (item.weekday !== null && item.weekday !== undefined && item.weekday >= 0 && item.weekday <= 6) {
    return `매월 ${weekText} ${WEEKDAY_NAMES_KO[item.weekday]}요일`;
  }
  return `매월 ${weekText}`;
}

export function getPayoutDateLabelForMonth(item: PaybackItem, yearMonth: string): string {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return '';
  const [y, m] = yearMonth.split('-').map(Number);
  const month0 = m - 1;
  const maxDay = getDaysInMonth(y, month0);

  if (item.payoutDayMode === 'end_of_month') {
    return adjustToPrecedingBusinessDay(`${yearMonth}-${String(maxDay).padStart(2, '0')}`);
  }

  if (item.payoutDayMode === 'specific_day') {
    const day = Math.max(1, Math.min(maxDay, item.dayOfMonth || 1));
    return adjustToPrecedingBusinessDay(`${yearMonth}-${String(day).padStart(2, '0')}`);
  }

  // nth_week
  const weekText =
    item.weekOfMonth === 'last' ? '마지막주' : `${item.weekOfMonth || 1}째주`;
  if (item.weekday !== null && item.weekday !== undefined && item.weekday >= 0 && item.weekday <= 6) {
    const matchingDays: number[] = [];
    for (let d = 1; d <= maxDay; d++) {
      if (new Date(y, month0, d).getDay() === item.weekday) {
        matchingDays.push(d);
      }
    }
    if (matchingDays.length > 0) {
      const targetDay =
        item.weekOfMonth === 'last'
          ? matchingDays[matchingDays.length - 1]
          : matchingDays[Math.min(matchingDays.length - 1, Math.max(0, (item.weekOfMonth || 1) - 1))];
      return adjustToPrecedingBusinessDay(`${yearMonth}-${String(targetDay).padStart(2, '0')}`);
    }
  }
  return `${yearMonth} ${weekText}`;
}

export function getPayoutDateSortKeyForMonth(item: PaybackItem, yearMonth: string): string {
  const label = getPayoutDateLabelForMonth(item, yearMonth);
  if (/^\d{4}-\d{2}-\d{2}$/.test(label)) return label;
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return label;
  const [y, m] = yearMonth.split('-').map(Number);
  const maxDay = getDaysInMonth(y, m - 1);
  const approxDay =
    item.weekOfMonth === 'last'
      ? maxDay
      : Math.min(maxDay, ((item.weekOfMonth || 1) - 1) * 7 + 1);
  return `${yearMonth}-${String(approxDay).padStart(2, '0')}`;
}

export function formatPaybackPeriodSummary(item: PaybackItem, line?: MvnoLine): string {
  if (item.periodMode === 'ongoing') {
    return `${item.startMonth || '?'} ~ 계속 지급 (종료일 없음)`;
  }
  if (item.periodMode === 'range') {
    const months = getPaybackMonths(item, line);
    return `${item.startMonth || '?'} ~ ${item.endMonth || '?'} (${months.length}개월)`;
  }
  const months = getPaybackMonths(item, line);
  if (months.length === 0) return '지급월 미지정';
  if (months.length <= 3) return months.join(', ');
  return `${months[0]} 외 ${months.length - 1}개월 (${months.length}회)`;
}

export interface MvnoPaybackSummary {
  items: PaybackItem[];
  totalPaybackAmount: number;
  receivedPaybackAmount: number;
  pendingPaybackAmount: number;
  totalOccurrences: number;
  pendingOccurrences: number;
  earliestMonth: string;
  allReceived: boolean;
}

export function summarizeMvnoPaybacks(line: MvnoLine): MvnoPaybackSummary {
  const items = getEffectivePaybacks(line);
  let totalPaybackAmount = 0;
  let receivedPaybackAmount = 0;
  let totalOccurrences = 0;
  let pendingOccurrences = 0;
  const allMonths: string[] = [];

  for (const item of items) {
    const months = getPaybackMonths(item, line);
    const receivedSet = new Set(item.receivedMonths || []);
    const amount = isNonCashPaybackItem(item) ? 0 : Math.max(0, item.amount || 0);
    for (const ym of months) {
      allMonths.push(ym);
      totalOccurrences += 1;
      totalPaybackAmount += amount;
      if (receivedSet.has(ym)) {
        receivedPaybackAmount += amount;
      } else {
        pendingOccurrences += 1;
      }
    }
  }

  allMonths.sort();
  return {
    items,
    totalPaybackAmount,
    receivedPaybackAmount,
    pendingPaybackAmount: Math.max(0, totalPaybackAmount - receivedPaybackAmount),
    totalOccurrences,
    pendingOccurrences,
    earliestMonth: allMonths[0] || '',
    allReceived: totalOccurrences > 0 && pendingOccurrences === 0,
  };
}

export interface MvnoFinancialMetrics {
  totalExpectedCost: number; // 일할 계산 유지 요금 + 유심비
  expectedPlanFee: number; // 가입일 ~ 기준 종료일까지 일할 계산 요금
  appliedFeeEndDate: string; // 요금 산정 기준 종료일 (YYYY-MM-DD)
  usedLastPaybackDate: boolean; // 마지막 페이백 날짜까지 확장 반영 여부
  totalPaybackAmount: number; // 모든 페이백 합계
  receivedPaybackAmount: number; // 실제 수령 완료 금액
  pendingPaybackAmount: number; // 미수령 잔액
  expectedNetProfit: number; // 페이백 총액 - 총 납부 예정액
}

function calculateProratedPlanFee(
  monthlyFee: number,
  startISO: string,
  endExclusiveISO: string
): number {
  const fee = Math.max(0, monthlyFee || 0);
  if (fee === 0 || !startISO || !endExclusiveISO || endExclusiveISO <= startISO) {
    return 0;
  }
  const cursor = parseDateISO(startISO);
  const endDateObj = parseDateISO(endExclusiveISO);
  let rawFee = 0;

  while (cursor < endDateObj) {
    const daysInMonth = getDaysInMonth(cursor.getFullYear(), cursor.getMonth());
    rawFee += fee / daysInMonth;
    cursor.setDate(cursor.getDate() + 1);
  }
  return floorTo10Won(rawFee);
}

function isTerminalHorizonExcludedPayback(item: PaybackItem): boolean {
  return (
    item.paybackType === '요금제페이백' ||
    item.periodMode === 'ongoing' ||
    isNonCashPaybackItem(item)
  );
}

function resolveMvnoFeeHorizon(line: MvnoLine, items: PaybackItem[]) {
  // '요금제페이백', '계속지급(ongoing)' 및 '비현금성 상품'은 제외하고
  // 나머지 현금성 페이백의 마지막 지급일을 기준으로 유지 요금을 계산
  let lastPaybackDate = '';
  let lastOtherPaybackMonth = '';
  let earliestOtherPaybackMonth = '';

  for (const item of items) {
    if (isTerminalHorizonExcludedPayback(item)) continue;
    const months = getPaybackMonths(item, line);
    for (const ym of months) {
      if (!earliestOtherPaybackMonth || ym < earliestOtherPaybackMonth) {
        earliestOtherPaybackMonth = ym;
      }
      if (!lastOtherPaybackMonth || ym > lastOtherPaybackMonth) {
        lastOtherPaybackMonth = ym;
      }
      const dateKey = getPayoutDateSortKeyForMonth(item, ym);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey > lastPaybackDate) {
        lastPaybackDate = dateKey;
      }
    }
  }

  if (
    line.status === '해지완료' &&
    typeof line.terminationDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(line.terminationDate)
  ) {
    return {
      lastPaybackDate,
      lastOtherPaybackMonth,
      earliestOtherPaybackMonth,
      cancellableDate:
        line.cancellableDate ||
        calculateMvnoCancellableDate(line.joinDate, line.maintenanceMonths),
      endExclusiveISO: addDaysISO(line.terminationDate, 1),
      usedLastPaybackDate: false,
      appliedFeeEndDate: line.terminationDate,
    };
  }

  const cancellableDate =
    line.cancellableDate || calculateMvnoCancellableDate(line.joinDate, line.maintenanceMonths);
  const paybackExclusiveEnd = lastPaybackDate ? addDaysISO(lastPaybackDate, 1) : '';
  const cancellableExclusiveEnd = cancellableDate || '';

  let endExclusiveISO = '';
  let usedLastPaybackDate = false;
  if (paybackExclusiveEnd && cancellableExclusiveEnd) {
    if (paybackExclusiveEnd >= cancellableExclusiveEnd) {
      endExclusiveISO = paybackExclusiveEnd;
      usedLastPaybackDate = true;
    } else {
      endExclusiveISO = cancellableExclusiveEnd;
    }
  } else if (paybackExclusiveEnd) {
    endExclusiveISO = paybackExclusiveEnd;
    usedLastPaybackDate = true;
  } else if (cancellableExclusiveEnd) {
    endExclusiveISO = cancellableExclusiveEnd;
  }

  const appliedFeeEndDate = usedLastPaybackDate ? lastPaybackDate : cancellableDate;
  return {
    lastPaybackDate,
    lastOtherPaybackMonth,
    earliestOtherPaybackMonth,
    cancellableDate,
    endExclusiveISO,
    usedLastPaybackDate,
    appliedFeeEndDate,
  };
}

export function calculateMvnoMetrics(line: MvnoLine): MvnoFinancialMetrics {
  const summary = summarizeMvnoPaybacks(line);
  const { endExclusiveISO, usedLastPaybackDate, appliedFeeEndDate } = resolveMvnoFeeHorizon(
    line,
    summary.items
  );

  const expectedPlanFee =
    line.joinDate && endExclusiveISO
      ? calculateProratedPlanFee(line.monthlyFee, line.joinDate, endExclusiveISO)
      : floorTo10Won(
          Math.max(0, line.monthlyFee || 0) * Math.max(0, line.maintenanceMonths || 0)
        );

  const signupCashPayback = Math.max(0, line.signupCashPaybackAmount || 0);
  const totalPaybackAmount = summary.totalPaybackAmount + signupCashPayback;
  const receivedPaybackAmount = summary.receivedPaybackAmount + signupCashPayback;
  const totalExpectedCost = expectedPlanFee + Math.max(0, line.usimFee || 0);
  const expectedNetProfit = totalPaybackAmount - totalExpectedCost;

  return {
    totalExpectedCost,
    expectedPlanFee,
    appliedFeeEndDate,
    usedLastPaybackDate,
    totalPaybackAmount,
    receivedPaybackAmount,
    pendingPaybackAmount: summary.pendingPaybackAmount,
    expectedNetProfit,
  };
}

export interface MvnoLineMonthlyStatItem {
  id: string;
  title: string;
  paybackType: PaybackItem['paybackType'];
  amount: number;
  isReceived: boolean;
  isNonCash: boolean;
}

export interface MvnoLineMonthlyStatRow {
  yearMonth: string;
  paybackAmount: number;
  receivedPaybackAmount: number;
  planFee: number;
  usimFee: number;
  totalFee: number;
  netProfit: number;
  cumulativeProfit: number;
  activeDays: number;
  daysInMonth: number;
  isProrated: boolean;
  paybackItems: MvnoLineMonthlyStatItem[];
}

export interface MvnoLineMonthlyStats {
  startMonth: string;
  endMonth: string;
  lastOtherPaybackMonth: string;
  appliedFeeEndDate: string;
  rows: MvnoLineMonthlyStatRow[];
  totalPaybackAmount: number;
  totalReceivedPaybackAmount: number;
  totalPlanFee: number;
  totalUsimFee: number;
  totalFee: number;
  totalNetProfit: number;
}

/**
 * 단일 쌀먹 회선의 가입월부터 다른 현금성 페이백('요금제페이백'·계속지급·비현금성 제외)의
 * 마지막 달(또는 의무유지 종료월)까지 월별 페이백 / 요금 / 예상 수익 통계를 계산합니다.
 */
export function calculateMvnoLineMonthlyStats(line: MvnoLine): MvnoLineMonthlyStats {
  const items = getEffectivePaybacks(line);
  const {
    lastOtherPaybackMonth,
    earliestOtherPaybackMonth,
    endExclusiveISO,
    appliedFeeEndDate,
  } = resolveMvnoFeeHorizon(line, items);

  const joinMonth = toYearMonth(line.joinDate);
  const lastFeeMonth = endExclusiveISO ? toYearMonth(addDaysISO(endExclusiveISO, -1)) : '';
  const startCandidates = [joinMonth, earliestOtherPaybackMonth].filter(Boolean).sort();
  const startMonth = startCandidates[0] || getCurrentYearMonth();
  const endCandidates = [startMonth, lastFeeMonth, lastOtherPaybackMonth].filter(Boolean).sort();
  const endMonth = endCandidates[endCandidates.length - 1] || startMonth;

  const months = enumerateYearMonths(startMonth, endMonth);
  const monthlyFee = Math.max(0, line.monthlyFee || 0);
  const usimFeeTotal = Math.max(0, line.usimFee || 0);
  const usimTargetMonth = joinMonth || startMonth;

  let cumulativeProfit = 0;
  let totalPaybackAmount = 0;
  let totalReceivedPaybackAmount = 0;
  let totalPlanFee = 0;
  let totalUsimFee = 0;

  const rows: MvnoLineMonthlyStatRow[] = months.map((ym) => {
    const [y, m] = ym.split('-').map(Number);
    const daysInMonth = getDaysInMonth(y, (m || 1) - 1);
    const monthStartISO = `${ym}-01`;
    const nextMonthStartISO = `${addYearMonths(ym, 1)}-01`;

    let activeDays = 0;
    if (line.joinDate && endExclusiveISO) {
      const overlapStart = line.joinDate > monthStartISO ? line.joinDate : monthStartISO;
      const overlapEndExclusive =
        endExclusiveISO < nextMonthStartISO ? endExclusiveISO : nextMonthStartISO;
      if (overlapEndExclusive > overlapStart) {
        activeDays = Math.min(daysInMonth, Math.max(0, diffDays(overlapStart, overlapEndExclusive)));
      }
    } else if (!line.joinDate && ym >= startMonth) {
      activeDays = daysInMonth;
    }

    const isProrated = activeDays > 0 && activeDays < daysInMonth;
    const planFee =
      activeDays > 0 ? floorTo10Won((monthlyFee * activeDays) / daysInMonth) : 0;
    const usimFee = ym === usimTargetMonth ? usimFeeTotal : 0;
    const totalFee = planFee + usimFee;

    let paybackAmount = 0;
    let receivedPaybackAmount = 0;
    const paybackItems: MvnoLineMonthlyStatItem[] = [];

    for (const item of items) {
      if (!isPaybackActiveInMonth(item, line, ym)) continue;
      const isNonCash = isNonCashPaybackItem(item);
      const amount = isNonCash ? 0 : Math.max(0, item.amount || 0);
      const isReceived = (item.receivedMonths || []).includes(ym);
      paybackAmount += amount;
      if (isReceived) {
        receivedPaybackAmount += amount;
      }
      paybackItems.push({
        id: item.id,
        title: item.title || item.paybackType,
        paybackType: item.paybackType,
        amount,
        isReceived,
        isNonCash,
      });
    }

    const netProfit = paybackAmount - totalFee;
    cumulativeProfit += netProfit;
    totalPaybackAmount += paybackAmount;
    totalReceivedPaybackAmount += receivedPaybackAmount;
    totalPlanFee += planFee;
    totalUsimFee += usimFee;

    return {
      yearMonth: ym,
      paybackAmount,
      receivedPaybackAmount,
      planFee,
      usimFee,
      totalFee,
      netProfit,
      cumulativeProfit,
      activeDays,
      daysInMonth,
      isProrated,
      paybackItems,
    };
  });

  const totalFee = totalPlanFee + totalUsimFee;
  return {
    startMonth,
    endMonth,
    lastOtherPaybackMonth,
    appliedFeeEndDate,
    rows,
    totalPaybackAmount,
    totalReceivedPaybackAmount,
    totalPlanFee,
    totalUsimFee,
    totalFee,
    totalNetProfit: totalPaybackAmount - totalFee,
  };
}

export interface MonthlyPaybackEntry {
  line: MvnoLine;
  item: PaybackItem;
  amount: number;
  payoutDateLabel: string;
  isReceived: boolean;
}

export interface MonthlyFeeEntry {
  line: MvnoLine;
  usageMonth: string; // 사용월 (청구월의 전월)
  billedAmount: number; // 청구 금액 (일할 계산 반영)
  previousCarrierFee: number; // 번호이동 첫 사용월 이전 통신사 요금
  usedDays: number;
  daysInMonth: number;
  isProrated: boolean;
}

export interface MonthlyCashflowSummary {
  yearMonth: string;
  billingUsageMonth: string;
  paybackSum: number;
  receivedPaybackSum: number;
  monthlyFeeSum: number;
  netCashflow: number;
  paybackLines: MvnoLine[];
  paybackEntries: MonthlyPaybackEntry[];
  activeFeeLines: MvnoLine[];
  activeFeeEntries: MonthlyFeeEntry[];
}

/**
 * 지급월 기준(현금흐름):
 * - 선택한 월에 지급 예정인 모든 페이백 항목 합계
 * - 당월 청구요금: 전월(지난달) 사용분 기준, 지난달 가입(또는 해지) 회선은 일할 계산 적용
 */
export function calculateMonthlyCashflow(lines: MvnoLine[], yearMonth: string): MonthlyCashflowSummary {
  const paybackEntries: MonthlyPaybackEntry[] = [];
  const paybackLineIds = new Set<string>();
  let paybackSum = 0;
  let receivedPaybackSum = 0;

  for (const line of lines) {
    const items = getEffectivePaybacks(line);
    for (const item of items) {
      if (isPaybackActiveInMonth(item, line, yearMonth)) {
        const amount = isNonCashPaybackItem(item) ? 0 : Math.max(0, item.amount || 0);
        const isReceived = (item.receivedMonths || []).includes(yearMonth);
        paybackSum += amount;
        if (isReceived) {
          receivedPaybackSum += amount;
        }
        paybackLineIds.add(line.id);
        paybackEntries.push({
          line,
          item,
          amount,
          payoutDateLabel: getPayoutDateLabelForMonth(item, yearMonth),
          isReceived,
        });
      }
    }
  }

  paybackEntries.sort(
    (a, b) =>
      getPayoutDateSortKeyForMonth(a.item, yearMonth).localeCompare(
        getPayoutDateSortKeyForMonth(b.item, yearMonth)
      ) ||
      a.line.mvnoName.localeCompare(b.line.mvnoName) ||
      (a.item.title || a.item.paybackType).localeCompare(b.item.title || b.item.paybackType)
  );

  const paybackLines = lines.filter((line) => paybackLineIds.has(line.id));

  // 당월 청구요금 = 전월(지난달) 사용분
  const billingUsageMonth = addYearMonths(yearMonth, -1);
  const currentMonth = getCurrentYearMonth();
  const [by, bm] = billingUsageMonth.split('-').map(Number);
  const daysInUsageMonth = getDaysInMonth(by, (bm || 1) - 1);

  const activeFeeEntries: MonthlyFeeEntry[] = [];

  for (const line of lines) {
    const joinMonth = toYearMonth(line.joinDate);
    if (!joinMonth || !billingUsageMonth || joinMonth > billingUsageMonth) {
      continue;
    }

    const endDate =
      line.cancellableDate || calculateMvnoCancellableDate(line.joinDate, line.maintenanceMonths);
    const endMonth = toYearMonth(endDate);

    // 사용월(전월)에 회선이 유지 중이었는지 판별
    let wasActiveInUsageMonth = false;
    if (isDateWithinYearMonth(line.joinDate, endDate, billingUsageMonth)) {
      wasActiveInUsageMonth = true;
    } else if (line.status !== '해지완료') {
      if (billingUsageMonth <= currentMonth) {
        wasActiveInUsageMonth = true;
      } else {
        const items = getEffectivePaybacks(line);
        wasActiveInUsageMonth = items.some((item) => {
          if (item.paybackType === '요금제페이백' || isNonCashPaybackItem(item)) return false;
          if (item.periodMode === 'ongoing') {
            return isPaybackActiveInMonth(item, line, billingUsageMonth);
          }
          const months = getPaybackMonths(item, line);
          const lastMonth = months[months.length - 1];
          return Boolean(lastMonth && billingUsageMonth <= lastMonth);
        });
      }
    }

    if (!wasActiveInUsageMonth) continue;

    const startDay =
      joinMonth === billingUsageMonth ? Math.max(1, Number(line.joinDate.slice(8, 10)) || 1) : 1;

    let usedDays = daysInUsageMonth - startDay + 1;
    if (line.status === '해지완료' && endMonth === billingUsageMonth) {
      const endDayNum = Math.max(1, Number(endDate.slice(8, 10)) || 1);
      usedDays = Math.max(0, endDayNum - startDay);
    }
    usedDays = Math.max(0, Math.min(daysInUsageMonth, usedDays));
    if (usedDays === 0) continue;

    const isProrated = usedDays < daysInUsageMonth;
    const planAmount = isProrated
      ? floorTo10Won(line.monthlyFee * (usedDays / daysInUsageMonth))
      : floorTo10Won(line.monthlyFee);
    const previousCarrierFee =
      joinMonth === billingUsageMonth && line.joinType === '번호이동'
        ? Math.max(0, line.previousCarrierFee || 0)
        : 0;
    const billedAmount = planAmount + previousCarrierFee;

    activeFeeEntries.push({
      line,
      usageMonth: billingUsageMonth,
      billedAmount,
      previousCarrierFee,
      usedDays,
      daysInMonth: daysInUsageMonth,
      isProrated,
    });
  }

  const activeFeeLines = activeFeeEntries.map((entry) => entry.line);
  const monthlyFeeSum = activeFeeEntries.reduce((acc, entry) => acc + entry.billedAmount, 0);

  return {
    yearMonth,
    billingUsageMonth,
    paybackSum,
    receivedPaybackSum,
    monthlyFeeSum,
    netCashflow: paybackSum - monthlyFeeSum,
    paybackLines,
    paybackEntries,
    activeFeeLines,
    activeFeeEntries,
  };
}

export interface CohortProfitSummary {
  yearMonth: string;
  cohortLines: MvnoLine[];
  totalPayback: number;
  totalExpectedCost: number;
  totalExpectedNetProfit: number;
}

/**
 * 가입월 기준(기수별 결산):
 * 선택한 월에 가입한 회선들의 총 예상 순수익 합계
 */
export function calculateCohortProfit(lines: MvnoLine[], yearMonth: string): CohortProfitSummary {
  const cohortLines = lines.filter((line) => toYearMonth(line.joinDate) === yearMonth);
  const totalPayback = cohortLines.reduce(
    (acc, line) =>
      acc +
      summarizeMvnoPaybacks(line).totalPaybackAmount +
      Math.max(0, line.signupCashPaybackAmount || 0),
    0
  );
  const totalExpectedCost = cohortLines.reduce(
    (acc, line) => acc + calculateMvnoMetrics(line).totalExpectedCost,
    0
  );
  const totalExpectedNetProfit = cohortLines.reduce(
    (acc, line) => acc + calculateMvnoMetrics(line).expectedNetProfit,
    0
  );

  return {
    yearMonth,
    cohortLines,
    totalPayback,
    totalExpectedCost,
    totalExpectedNetProfit,
  };
}
