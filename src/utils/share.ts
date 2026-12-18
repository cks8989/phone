import { CarrierLine, MvnoLine } from '../types/line';
import {
  calculateCarrierMaintenanceCost,
  calculateMvnoMetrics,
  estimateCarrierPenalty,
  formatCurrency,
  formatPaybackPeriodSummary,
  formatPayoutDayRule,
  getCurrentPlanInfo,
  getPaybackMonths,
  summarizeMvnoPaybacks,
} from './calculations';
import { formatDDayLabel, getRemainingDays } from './date';

export const PRIVACY_MASK = '***';

function getCarrierDisplayName(line: CarrierLine): string {
  if (line.carrier === '알뜰폰' && line.mvnoCarrierName?.trim()) {
    return `${line.mvnoCarrierName.trim()}${line.mvnoNetwork ? ` (${line.mvnoNetwork}망)` : ''}`;
  }
  return line.carrier;
}

export function buildCarrierShareText(lines: CarrierLine[], filterLabel?: string): string {
  const headerSuffix = filterLabel ? ` · ${filterLabel}` : '';
  const header = `[회선 매니저 · 일반 약정 회선] (${lines.length}건${headerSuffix})`;
  const notice = `※ 전화번호 · 명의자 · 메모 등 개인정보는 ${PRIVACY_MASK} 마스킹 처리되었습니다.`;

  if (lines.length === 0) {
    return `${header}\n${notice}\n\n공유할 회선이 없습니다.`;
  }

  const blocks = lines.map((line, index) => {
    const carrierLabel = getCarrierDisplayName(line);
    const currentPlan = getCurrentPlanInfo(line);
    const maintenance = calculateCarrierMaintenanceCost(line);
    const penalty = estimateCarrierPenalty(line);
    const isTerminated = line.status === '해지완료';

    const titleParts = [
      `${index + 1}. [${carrierLabel}] ${PRIVACY_MASK}`,
      line.status,
      line.joinType,
    ];
    if (line.deviceModel?.trim()) {
      titleParts.push(line.deviceModel.trim());
    }

    const rowLines: string[] = [
      titleParts.join(' | '),
      `- 개통일: ${line.openDate} | 현재 요금제: ${currentPlan.planName} (월 ${formatCurrency(currentPlan.monthlyFee)})`,
    ];

    if (currentPlan.sortedChanges.length > 0) {
      const historyText = [
        `개통 ${line.planName} (${formatCurrency(line.monthlyFee)})`,
        ...currentPlan.sortedChanges.map(
          (c) =>
            `${c.changeDate} ${c.planName ? `${c.planName} ` : ''}${formatCurrency(c.monthlyFee)}`
        ),
      ].join(' → ');
      rowLines.push(`- 요금제 변경: ${historyText}`);
    }

    const policyParts: string[] = [
      line.supportType === '공시지원금'
        ? `공시지원금 ${formatCurrency(line.publicSubsidyAmount)}`
        : `선택약정 ${line.contractDiscountRate}%`,
    ];
    if ((line.extraSupportAmount ?? 0) > 0) {
      policyParts.push(`추가지원 ${formatCurrency(line.extraSupportAmount ?? 0)}`);
    }
    if ((line.devicePurchaseCost ?? 0) > 0) {
      policyParts.push(`구입비 ${formatCurrency(line.devicePurchaseCost ?? 0)}`);
    }
    if ((line.usimFee ?? 0) > 0) {
      policyParts.push(`유심비 ${formatCurrency(line.usimFee ?? 0)}`);
    }
    if ((line.paybackAmount ?? 0) > 0) {
      policyParts.push(`페이백 ${formatCurrency(line.paybackAmount ?? 0)}`);
    }
    if ((line.deviceSaleAmount ?? 0) > 0) {
      policyParts.push(`단말판매 ${formatCurrency(line.deviceSaleAmount ?? 0)}`);
    }
    rowLines.push(`- 지원금/비용: ${policyParts.join(' · ')}`);

    const mandatoryDDay = isTerminated
      ? ''
      : ` (${formatDDayLabel(getRemainingDays(line.mandatoryEndDate))})`;
    const planChangeDDay = isTerminated
      ? ''
      : ` (${formatDDayLabel(getRemainingDays(line.planChangeDate))})`;
    const minFeeSuffix =
      (line.planChangeMinFee ?? 0) > 0
        ? ` [${formatCurrency(line.planChangeMinFee ?? 0)} 이상]`
        : '';

    rowLines.push(
      `- 주요 일정: 의무유지 ${line.mandatoryEndDate}${mandatoryDDay} | 하향가능 ${line.planChangeDate}${planChangeDDay}${minFeeSuffix} | 약정만료 ${line.contractEndDate}`
    );

    if ((line.addonServices || []).length > 0) {
      const addonSummary = (line.addonServices || [])
        .map(
          (addon) =>
            `${addon.name}(월 ${formatCurrency(addon.monthlyFee)}, ${addon.startDate}~${addon.endDate})`
        )
        .join(', ');
      rowLines.push(`- 부가서비스: ${addonSummary}`);
    }

    const netCostLabel =
      maintenance.netMaintenanceCost < 0
        ? `흑자 ${formatCurrency(Math.abs(maintenance.netMaintenanceCost))}`
        : formatCurrency(maintenance.netMaintenanceCost);
    rowLines.push(
      `- 누적 순 유지비: ${netCostLabel} | 오늘 해지 시 예상 위약금: ${formatCurrency(penalty.effectivePenalty)}`
    );

    const maskedNotes: string[] = [];
    if (line.holderMemo?.trim()) maskedNotes.push(`명의자/메모: ${PRIVACY_MASK}`);
    if (line.extraSupportMemo?.trim() || line.cautionMemo?.trim()) {
      maskedNotes.push(`정책/주의 메모: ${PRIVACY_MASK}`);
    }
    if (maskedNotes.length > 0) {
      rowLines.push(`- ${maskedNotes.join(' | ')}`);
    }

    return rowLines.join('\n');
  });

  const sections = [header, notice, '', blocks.join('\n\n')];

  if (lines.length > 1) {
    const totalMonthlyFee = lines
      .filter((l) => l.status === '유지중')
      .reduce((sum, l) => sum + getCurrentPlanInfo(l).monthlyFee, 0);
    const totalNetCost = lines.reduce(
      (sum, l) => sum + calculateCarrierMaintenanceCost(l).netMaintenanceCost,
      0
    );
    const totalPenalty = lines
      .filter((l) => l.status !== '해지완료')
      .reduce((sum, l) => sum + estimateCarrierPenalty(l).effectivePenalty, 0);

    sections.push(
      '────────────────────',
      `합계 요약: 유지중 월 요금 ${formatCurrency(totalMonthlyFee)} | 누적 순 유지비 ${formatCurrency(totalNetCost)} | 예상 위약금 ${formatCurrency(totalPenalty)}`
    );
  }

  return sections.join('\n');
}

export function buildMvnoShareText(lines: MvnoLine[], filterLabel?: string): string {
  const headerSuffix = filterLabel ? ` · ${filterLabel}` : '';
  const header = `[회선 매니저 · 쌀먹(알뜰폰) 회선] (${lines.length}건${headerSuffix})`;
  const notice = `※ 전화번호 · 메모 등 개인정보는 ${PRIVACY_MASK} 마스킹 처리되었습니다.`;

  if (lines.length === 0) {
    return `${header}\n${notice}\n\n공유할 회선이 없습니다.`;
  }

  const blocks = lines.map((line, index) => {
    const metrics = calculateMvnoMetrics(line);
    const paybackSummary = summarizeMvnoPaybacks(line);
    const isTerminated = line.status === '해지완료';
    const isProfit = metrics.expectedNetProfit >= 0;

    const titleParts = [`${index + 1}. [${line.mvnoName}] ${PRIVACY_MASK}`, line.status, line.joinType];
    if (line.eventCode?.trim()) {
      titleParts.push(`#${line.eventCode.trim()}`);
    }

    const cancellableDDay = isTerminated
      ? ''
      : ` (${formatDDayLabel(getRemainingDays(line.cancellableDate))})`;

    const rowLines: string[] = [
      titleParts.join(' | '),
      `- 가입일: ${line.joinDate} | 요금제: ${line.planName}`,
      `- 요금/유지: 월 ${formatCurrency(line.monthlyFee)}${
        line.usimFee > 0 ? ` (유심 ${formatCurrency(line.usimFee)})` : ''
      } | 필수유지 ${line.maintenanceMonths}개월 (해지가능일 ${line.cancellableDate}${cancellableDDay})`,
    ];

    if (paybackSummary.items.length > 0) {
      rowLines.push('- 페이백 내역:');
      for (const item of paybackSummary.items) {
        const title = item.title.trim() || item.paybackType;
        const months = getPaybackMonths(item, line);
        const receivedSet = new Set(item.receivedMonths || []);
        const receivedCount = months.filter((ym) => receivedSet.has(ym)).length;
        const totalItemAmount = Math.max(0, item.amount || 0) * months.length;
        const periodText = formatPaybackPeriodSummary(item, line);
        const dayRuleText = formatPayoutDayRule(item);
        rowLines.push(
          `  · [${item.paybackType}] ${title}: ${formatCurrency(item.amount)} × ${months.length}회 = ${formatCurrency(totalItemAmount)} (${periodText} · ${dayRuleText}, 수령 ${receivedCount}/${months.length}회)`
        );
      }
    }

    rowLines.push(
      `- 결산: 총 페이백 +${formatCurrency(metrics.totalPaybackAmount)} (수령 ${formatCurrency(metrics.receivedPaybackAmount)}) | 총 납부예정 -${formatCurrency(metrics.totalExpectedCost)} | 예상 순수익 ${
        isProfit ? '+' : ''
      }${formatCurrency(metrics.expectedNetProfit)}`
    );

    if (line.memo?.trim()) {
      rowLines.push(`- 메모: ${PRIVACY_MASK}`);
    }

    return rowLines.join('\n');
  });

  const sections = [header, notice, '', blocks.join('\n\n')];

  if (lines.length > 1) {
    const totalPayback = lines.reduce(
      (sum, l) => sum + calculateMvnoMetrics(l).totalPaybackAmount,
      0
    );
    const totalNetProfit = lines.reduce(
      (sum, l) => sum + calculateMvnoMetrics(l).expectedNetProfit,
      0
    );
    sections.push(
      '────────────────────',
      `합계 요약: 총 페이백 +${formatCurrency(totalPayback)} | 예상 순수익 합계 ${
        totalNetProfit >= 0 ? '+' : ''
      }${formatCurrency(totalNetProfit)}`
    );
  }

  return sections.join('\n');
}
