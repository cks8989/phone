import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Copy,
  Calculator,
  Edit3,
  Eye,
  GripVertical,
  Info,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Trash2,
  Wallet,
} from 'lucide-react';
import { CarrierLine, CarrierLineStatus, CarrierType } from '../types/line';
import {
  calculateCarrierMaintenanceCost,
  calculateContractEndDate,
  calculateMandatoryEndDate,
  calculatePlanChangeDate,
  estimateCarrierPenalty,
  formatCurrency,
  getCurrentPlanInfo,
} from '../utils/calculations';
import { diffDays, getTodayISO } from '../utils/date';
import { captureMaskedElementToPng, maskPhoneNumber } from '../utils/share';
import {
  CARRIER_SORT_OPTIONS,
  CarrierSortMode,
  buildMergedCustomOrder,
  reorderIdsRelativeToTarget,
  sortCarrierLines,
} from '../utils/sortOrder';
import { loadCarrierUiState, saveCarrierUiState } from '../utils/uiState';
import { CarrierBadge, DDayBadge, StatusBadge } from './common/Badges';
import { Modal } from './common/Modal';
import { CarrierLineModal } from './CarrierLineModal';
import { ShareModal } from './ShareModal';
import { CarrierPenaltySimulatorModal } from './CarrierPenaltySimulatorModal';
import { NumberPortModal, PendingNumberPort } from './NumberPortModal';

interface CarrierLinesViewProps {
  lines: CarrierLine[];
  onSave: (line: CarrierLine) => void;
  onDelete: (id: string) => void;
  sortMode?: CarrierSortMode;
  customOrder?: string[];
  onSortModeChange?: (mode: CarrierSortMode) => void;
  onCustomOrderChange?: (order: string[]) => void;
  focusDetailRequest?: { lineId: string; nonce: number } | null;
  onReopenDetail?: (lineId: string) => void;
  onStartNumberPort?: (port: PendingNumberPort) => void;
  pendingNumberPort?: PendingNumberPort | null;
  onCancelNumberPort?: () => void;
}

type LifecycleFilter = 'active' | 'terminated' | 'all';

export function CarrierLinesView({
  lines,
  onSave,
  onDelete,
  sortMode = 'openDateDesc',
  customOrder = [],
  onSortModeChange,
  onCustomOrderChange,
  focusDetailRequest = null,
  onReopenDetail,
  onStartNumberPort,
  pendingNumberPort = null,
  onCancelNumberPort,
}: CarrierLinesViewProps) {
  const [initialUiState] = useState(() => loadCarrierUiState());
  const [search, setSearch] = useState(initialUiState.search);
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>(
    initialUiState.lifecycleFilter
  );
  const [statusFilter, setStatusFilter] = useState<'전체' | CarrierLineStatus>(
    initialUiState.statusFilter
  );
  const [carrierFilter, setCarrierFilter] = useState<'전체' | CarrierType>(
    initialUiState.carrierFilter
  );

  useEffect(() => {
    saveCarrierUiState({ search, lifecycleFilter, statusFilter, carrierFilter });
  }, [search, lifecycleFilter, statusFilter, carrierFilter]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [detailLineId, setDetailLineId] = useState<string | null>(null);
  const [penaltyLineId, setPenaltyLineId] = useState<string | null>(null);
  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(() => new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<CarrierLine | null>(null);
  const [isCopyMode, setIsCopyMode] = useState(false);
  const [lastTerminatedNotice, setLastTerminatedNotice] = useState<string | null>(null);
  const [portSourceLine, setPortSourceLine] = useState<CarrierLine | null>(null);
  const [activeNumberPortNotice, setActiveNumberPortNotice] = useState<string | null>(null);
  const lastHandledPortNonceRef = useRef<number | null>(null);
  const [shareState, setShareState] = useState<{
    title: string;
    fileName: string;
    imageUrl: string | null;
    imageBlob: Blob | null;
    isGenerating: boolean;
    errorMessage: string | null;
  } | null>(null);

  const listCaptureRef = useRef<HTMLDivElement | null>(null);
  const detailCaptureRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const lastHandledFocusNonceRef = useRef<number | null>(null);

  const activeLineCount = useMemo(
    () => lines.filter((l) => l.status !== '해지완료').length,
    [lines]
  );
  const terminatedLineCount = useMemo(
    () => lines.filter((l) => l.status === '해지완료').length,
    [lines]
  );

  const filteredLines = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = lines.filter((line) => {
      if (lifecycleFilter === 'active' && line.status === '해지완료') return false;
      if (lifecycleFilter === 'terminated' && line.status !== '해지완료') return false;
      if (statusFilter !== '전체' && line.status !== statusFilter) return false;
      if (carrierFilter !== '전체' && line.carrier !== carrierFilter) return false;
      if (!q) return true;
      const currentPlan = getCurrentPlanInfo(line);
      const matchesAddon = (line.addonServices || []).some((addon) =>
        addon.name.toLowerCase().includes(q)
      );
      return (
        line.carrier.toLowerCase().includes(q) ||
        (line.mvnoCarrierName || '').toLowerCase().includes(q) ||
        (line.mvnoNetwork ? `${line.mvnoNetwork}망` : '').toLowerCase().includes(q) ||
        line.phoneNumber.toLowerCase().includes(q) ||
        (line.deviceModel || '').toLowerCase().includes(q) ||
        line.holderMemo.toLowerCase().includes(q) ||
        line.planName.toLowerCase().includes(q) ||
        currentPlan.planName.toLowerCase().includes(q) ||
        line.extraSupportMemo.toLowerCase().includes(q) ||
        (line.cautionMemo || '').toLowerCase().includes(q) ||
        matchesAddon
      );
    });
    return sortCarrierLines(matched, sortMode, customOrder);
  }, [lines, search, lifecycleFilter, statusFilter, carrierFilter, sortMode, customOrder]);

  const totalMonthlyFee = useMemo(
    () =>
      filteredLines
        .filter((l) => l.status === '유지중')
        .reduce((sum, l) => sum + getCurrentPlanInfo(l).monthlyFee, 0),
    [filteredLines]
  );

  const totalPenalty = useMemo(
    () =>
      filteredLines
        .filter((l) => (lifecycleFilter === 'terminated' ? true : l.status !== '해지완료'))
        .reduce((sum, l) => sum + estimateCarrierPenalty(l).effectivePenalty, 0),
    [filteredLines, lifecycleFilter]
  );

  const totalNetMaintenance = useMemo(
    () =>
      filteredLines.reduce((sum, l) => {
        const m = calculateCarrierMaintenanceCost(l);
        return sum + (l.status === '해지완료' ? m.totalCostWithPenalty : m.netMaintenanceCost);
      }, 0),
    [filteredLines]
  );

  const selectedFilteredLines = useMemo(
    () => filteredLines.filter((l) => !deselectedIds.has(l.id)),
    [filteredLines, deselectedIds]
  );
  const selectedFilteredCount = selectedFilteredLines.length;
  const allFilteredSelected =
    filteredLines.length > 0 && selectedFilteredCount === filteredLines.length;
  const isPartialSelection =
    selectedFilteredCount > 0 && selectedFilteredCount < filteredLines.length;

  const selectedMonthlyFee = useMemo(
    () =>
      selectedFilteredLines
        .filter((l) => l.status === '유지중')
        .reduce((sum, l) => sum + getCurrentPlanInfo(l).monthlyFee, 0),
    [selectedFilteredLines]
  );

  const selectedPenalty = useMemo(
    () =>
      selectedFilteredLines
        .filter((l) => (lifecycleFilter === 'terminated' ? true : l.status !== '해지완료'))
        .reduce((sum, l) => sum + estimateCarrierPenalty(l).effectivePenalty, 0),
    [selectedFilteredLines, lifecycleFilter]
  );

  const selectedNetMaintenance = useMemo(
    () =>
      selectedFilteredLines.reduce((sum, l) => {
        const m = calculateCarrierMaintenanceCost(l);
        return sum + (l.status === '해지완료' ? m.totalCostWithPenalty : m.netMaintenanceCost);
      }, 0),
    [selectedFilteredLines]
  );

  const handleToggleSelectLine = (id: string) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredLines.forEach((l) => next.add(l.id));
      } else {
        filteredLines.forEach((l) => next.delete(l.id));
      }
      return next;
    });
  };

  const detailLine = useMemo(
    () => (detailLineId ? lines.find((l) => l.id === detailLineId) ?? null : null),
    [lines, detailLineId]
  );

  useEffect(() => {
    if (!focusDetailRequest?.lineId) return;
    if (lastHandledFocusNonceRef.current === focusDetailRequest.nonce) return;
    if (lines.some((l) => l.id === focusDetailRequest.lineId)) {
      lastHandledFocusNonceRef.current = focusDetailRequest.nonce;
      setDetailLineId(focusDetailRequest.lineId);
    }
  }, [focusDetailRequest, lines]);

  useEffect(() => {
    if (!pendingNumberPort || pendingNumberPort.targetType !== 'carrier') return;
    if (lastHandledPortNonceRef.current === pendingNumberPort.nonce) return;
    lastHandledPortNonceRef.current = pendingNumberPort.nonce;
    const baseDate = pendingNumberPort.transferDate || getTodayISO();
    const nowISO = new Date().toISOString();
    const seedLine: CarrierLine = {
      id: crypto.randomUUID(),
      carrier: 'SKT',
      mvnoCarrierName: '',
      mvnoNetwork: 'SKT',
      phoneNumber: pendingNumberPort.phoneNumber,
      deviceModel: '',
      holderMemo: '',
      openDate: baseDate,
      joinType: '번호이동',
      planName: '',
      monthlyFee: 0,
      previousCarrierFee: pendingNumberPort.previousCarrierFee,
      previousCarrierPenalty: pendingNumberPort.previousCarrierPenalty,
      status: '유지중',
      planChanges: [],
      addonServices: [],
      supportType: '선택약정',
      publicSubsidyAmount: 0,
      contractDiscountRate: 25,
      extraSupportAmount: 0,
      devicePurchaseCost: 0,
      usimFee: 0,
      deviceSaleAmount: 0,
      paybackAmount: 0,
      extraSupportMemo: '',
      mandatoryPreset: 'M+3',
      mandatoryEndDate: calculateMandatoryEndDate(baseDate, 'M+3'),
      planChangePreset: '186일',
      planChangeDate: calculatePlanChangeDate(baseDate, '186일'),
      planChangeMinFee: null,
      contractPreset: '24개월',
      contractEndDate: calculateContractEndDate(baseDate, '24개월'),
      manualPenalty: null,
      cautionMemo: '',
      scheduleAlertEnabled: true,
      scheduleAlertTime: '08:00',
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    setDetailLineId(null);
    setIsCopyMode(false);
    setEditingLine(seedLine);
    setActiveNumberPortNotice(
      `번호이동 연계 등록 중: 기존 회선([${pendingNumberPort.sourceLabel}] ${pendingNumberPort.phoneNumber})은 저장 완료 시 자동으로 해지완료(${baseDate}) 처리됩니다.`
    );
    setIsModalOpen(true);
  }, [pendingNumberPort]);

  const handleSortModeSelect = (nextMode: CarrierSortMode) => {
    if (nextMode === 'custom' && customOrder.length === 0 && lines.length > 0) {
      const seeded = sortCarrierLines(lines, sortMode, customOrder).map((l) => l.id);
      onCustomOrderChange?.(seeded);
    }
    onSortModeChange?.(nextMode);
  };

  const getAllOrderedIds = (): string[] => {
    const fallbackIds = sortCarrierLines(lines, 'openDateDesc', []).map((l) => l.id);
    return buildMergedCustomOrder(fallbackIds, customOrder);
  };

  const handleMoveCard = (sourceId: string, direction: -1 | 1) => {
    const idx = filteredLines.findIndex((l) => l.id === sourceId);
    const target = filteredLines[idx + direction];
    if (!target) return;
    const nextOrder = reorderIdsRelativeToTarget(
      getAllOrderedIds(),
      sourceId,
      target.id,
      direction > 0
    );
    onCustomOrderChange?.(nextOrder);
  };

  const handleDropOnCard = (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }
    const sourceIdx = filteredLines.findIndex((l) => l.id === draggingId);
    const targetIdx = filteredLines.findIndex((l) => l.id === targetId);
    const nextOrder = reorderIdsRelativeToTarget(
      getAllOrderedIds(),
      draggingId,
      targetId,
      sourceIdx !== -1 && targetIdx !== -1 ? sourceIdx < targetIdx : false
    );
    onCustomOrderChange?.(nextOrder);
    setDraggingId(null);
    setDragOverId(null);
  };

  const handleResetCustomOrder = () => {
    const defaultIds = sortCarrierLines(lines, 'openDateDesc', []).map((l) => l.id);
    onCustomOrderChange?.(defaultIds);
  };

  const handleOpenAdd = () => {
    setIsCopyMode(false);
    setEditingLine(null);
    setIsModalOpen(true);
  };

  const handleModalSave = (savedLine: CarrierLine) => {
    onSave(savedLine);
    setActiveNumberPortNotice(null);
    if (savedLine.status === '해지완료' && lifecycleFilter === 'active') {
      setLastTerminatedNotice(savedLine.phoneNumber);
    } else if (savedLine.status !== '해지완료') {
      setLastTerminatedNotice(null);
    }
  };

  const handleOpenEdit = (line: CarrierLine) => {
    setDetailLineId(null);
    setIsCopyMode(false);
    setActiveNumberPortNotice(null);
    setEditingLine(line);
    setIsModalOpen(true);
  };

  const handleOpenCopy = (line: CarrierLine) => {
    setDetailLineId(null);
    setIsCopyMode(true);
    setActiveNumberPortNotice(null);
    setEditingLine(line);
    setIsModalOpen(true);
  };

  const handleDeleteClick = (line: CarrierLine) => {
    const carrierLabel =
      line.carrier === '알뜰폰' && line.mvnoCarrierName?.trim()
        ? line.mvnoCarrierName.trim()
        : line.carrier;
    if (window.confirm(`[${carrierLabel}] ${line.phoneNumber} 회선을 삭제하시겠습니까?`)) {
      if (detailLineId === line.id) setDetailLineId(null);
      onDelete(line.id);
    }
  };

  const captureElementForShare = async (
    target: HTMLElement | null,
    title: string,
    fileName: string,
    isModal = false
  ) => {
    if (!target) return;
    setShareState({
      title,
      fileName,
      imageUrl: null,
      imageBlob: null,
      isGenerating: true,
      errorMessage: null,
    });

    try {
      const { blob, dataUrl } = await captureMaskedElementToPng(target, { isModal });
      setShareState({
        title,
        fileName,
        imageUrl: dataUrl,
        imageBlob: blob,
        isGenerating: false,
        errorMessage: null,
      });
    } catch (err) {
      setShareState({
        title,
        fileName,
        imageUrl: null,
        imageBlob: null,
        isGenerating: false,
        errorMessage:
          err instanceof Error ? err.message : '화면 이미지 생성 중 오류가 발생했습니다.',
      });
    }
  };

  const handleShareList = () => {
    const today = new Date().toISOString().slice(0, 10);
    void captureElementForShare(
      listCaptureRef.current,
      '일반 약정 회선 이미지 공유',
      `carrier-lines-${today}.png`
    );
  };

  const handleShareSingleCard = (line: CarrierLine) => {
    const carrierLabel =
      line.carrier === '알뜰폰' && line.mvnoCarrierName?.trim()
        ? line.mvnoCarrierName.trim()
        : line.carrier;
    void captureElementForShare(
      cardRefs.current[line.id] || null,
      `${carrierLabel} 회선 이미지 공유`,
      `carrier-line-${line.openDate}.png`
    );
  };

  const handleShareDetailModal = (line: CarrierLine) => {
    const carrierLabel =
      line.carrier === '알뜰폰' && line.mvnoCarrierName?.trim()
        ? line.mvnoCarrierName.trim()
        : line.carrier;
    void captureElementForShare(
      detailCaptureRef.current,
      `${carrierLabel} 상세 화면 이미지 공유`,
      `carrier-detail-${line.openDate}.png`,
      true
    );
  };

  return (
    <div className="space-y-3.5">
      {/* 상단 헤더 & 액션 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100">일반 약정 회선 관리</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            SKT · KT · LGU+ · 알뜰폰 회선의 의무유지 · 요금제 하향일 · 변경 이력 및 예상 위약금을 관리합니다.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleShareList}
            disabled={selectedFilteredCount === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm font-semibold hover:bg-slate-700 transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
            title={
              selectedFilteredCount === 0
                ? '공유 및 이미지 저장할 회선을 1개 이상 선택하세요'
                : '개인정보를 가리고 선택한 회선 이미지 공유/저장'
            }
          >
            <Share2 className="w-4 h-4 text-indigo-400" />
            {isPartialSelection ? `공유 (${selectedFilteredCount})` : '공유'}
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            일반 회선 등록
          </button>
        </div>
      </div>

      <div ref={listCaptureRef} className="space-y-3.5">
        <div
          data-share-only="true"
          data-share-display="flex"
          className="hidden items-center justify-between gap-2 pb-1 border-b border-slate-800"
        >
          <span className="text-sm font-bold text-slate-100">일반 약정 회선 현황</span>
          <span className="text-[11px] text-emerald-300 font-medium">
            개인정보 마스킹 적용
          </span>
        </div>

        {/* 필터 & 요약 바 */}
        <div className="bg-slate-900 rounded-2xl px-2 py-2.5 sm:p-3 border border-slate-800 shadow-sm space-y-2.5">
          <div
            data-share-hide="true"
            className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3"
          >
          <div className="relative w-full xl:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="전화번호, 단말기 기종, 명의자/메모, 요금제, 정책 메모 검색..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center xl:justify-end gap-2">
            <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto rounded-xl bg-slate-950 border border-slate-700/80 p-1">
              {(
                [
                  { id: 'active', label: `유지중 (${activeLineCount})` },
                  { id: 'terminated', label: `해지완료 (${terminatedLineCount})` },
                  { id: 'all', label: `전체 (${lines.length})` },
                ] as { id: LifecycleFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLifecycleFilter(tab.id);
                    setStatusFilter('전체');
                    if (tab.id !== 'active') setLastTerminatedNotice(null);
                  }}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    lifecycleFilter === tab.id
                      ? tab.id === 'terminated'
                        ? 'bg-rose-500/20 text-rose-200 border border-rose-500/30 shadow-xs'
                        : 'bg-indigo-500/25 text-indigo-200 border border-indigo-500/30 shadow-xs'
                      : 'text-slate-400 border border-transparent hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={lifecycleFilter === 'terminated' ? '해지완료' : statusFilter}
              onChange={(e) => {
                const next = e.target.value as '전체' | CarrierLineStatus;
                if (next === '해지완료') {
                  setLifecycleFilter('terminated');
                  setStatusFilter('전체');
                  setLastTerminatedNotice(null);
                } else {
                  if (lifecycleFilter === 'terminated') {
                    setLifecycleFilter('active');
                  }
                  setStatusFilter(next);
                }
              }}
              className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="전체">세부상태: 전체</option>
              <option value="유지중">유지중</option>
              <option value="정지">정지</option>
              <option value="해지완료">해지완료</option>
            </select>

            <select
              value={carrierFilter}
              onChange={(e) => setCarrierFilter(e.target.value as '전체' | CarrierType)}
              className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="전체">통신사: 전체</option>
              <option value="SKT">SKT</option>
              <option value="KT">KT</option>
              <option value="LGU+">LGU+</option>
              <option value="알뜰폰">알뜰폰</option>
            </select>

            <select
              value={sortMode}
              onChange={(e) => handleSortModeSelect(e.target.value as CarrierSortMode)}
              className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              aria-label="일반 회선 정렬 기준"
            >
              {CARRIER_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {sortMode === 'custom' && (
          <div
            data-share-hide="true"
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs text-indigo-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <GripVertical className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              직접 순서 지정 모드: 카드의 ↑/↓ 버튼이나 드래그로 출력 순서를 변경할 수 있습니다.
            </span>
            <button
              type="button"
              onClick={handleResetCustomOrder}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              개통일 최신순으로 맞춤
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs text-slate-400">
          <div className="flex items-center flex-wrap gap-2.5">
            {filteredLines.length > 0 && (
              <label
                data-share-hide="true"
                className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-200"
                title="공유·이미지 저장할 회선 전체 선택/해제"
              >
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  ref={(el) => {
                    if (el) {
                      el.indeterminate =
                        selectedFilteredCount > 0 &&
                        selectedFilteredCount < filteredLines.length;
                    }
                  }}
                  onChange={handleToggleSelectAll}
                  className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-900 accent-indigo-500 cursor-pointer"
                />
                <span>전체 선택</span>
                <span className="text-slate-400">
                  ({selectedFilteredCount}/{filteredLines.length})
                </span>
              </label>
            )}
            <span data-share-hide={isPartialSelection ? 'true' : undefined}>
              조회 결과 <strong className="text-slate-100">{filteredLines.length}건</strong>
            </span>
            {lifecycleFilter === 'active' && terminatedLineCount > 0 && (
              <button
                type="button"
                data-share-hide="true"
                onClick={() => {
                  setLifecycleFilter('terminated');
                  setStatusFilter('전체');
                  setLastTerminatedNotice(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/25 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold transition-colors"
              >
                해지완료 {terminatedLineCount}건 보기
              </button>
            )}
            {isPartialSelection && (
              <span data-share-only="true" data-share-display="inline" className="hidden">
                선택 회선 <strong className="text-slate-100">{selectedFilteredCount}건</strong>
              </span>
            )}
          </div>
          <div
            data-share-hide={isPartialSelection ? 'true' : undefined}
            className="flex flex-wrap items-center gap-4"
          >
            <span>
              유지중 현재 월 기본요금 합계:{' '}
              <strong className="text-slate-100">{formatCurrency(totalMonthlyFee)}</strong>
            </span>
            <span>
              누적 순 유지비 합계:{' '}
              <strong
                className={totalNetMaintenance <= 0 ? 'text-emerald-400' : 'text-sky-300'}
              >
                {formatCurrency(totalNetMaintenance)}
              </strong>
            </span>
            <span>
              {lifecycleFilter === 'terminated'
                ? '해지일 기준 위약금 합계:'
                : '오늘 해지 시 예상 위약금 합계:'}{' '}
              <strong className="text-rose-400">{formatCurrency(totalPenalty)}</strong>
            </span>
          </div>
          {isPartialSelection && (
            <div
              data-share-only="true"
              data-share-display="flex"
              className="hidden flex-wrap items-center gap-4"
            >
              <span>
                유지중 현재 월 기본요금 합계:{' '}
                <strong className="text-slate-100">{formatCurrency(selectedMonthlyFee)}</strong>
              </span>
              <span>
                누적 순 유지비 합계:{' '}
                <strong
                  className={selectedNetMaintenance <= 0 ? 'text-emerald-400' : 'text-sky-300'}
                >
                  {formatCurrency(selectedNetMaintenance)}
                </strong>
              </span>
              <span>
                {lifecycleFilter === 'terminated'
                  ? '해지일 기준 위약금 합계:'
                  : '오늘 해지 시 예상 위약금 합계:'}{' '}
                <strong className="text-rose-400">{formatCurrency(selectedPenalty)}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 해지완료 이동 안내 */}
      {lastTerminatedNotice && lifecycleFilter === 'active' && (
        <div
          data-share-hide="true"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200"
        >
          <span>
            <strong className="font-mono">{lastTerminatedNotice}</strong> 회선이 해지완료 처리되어{' '}
            <strong>해지완료</strong> 탭으로 이동했습니다.
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLifecycleFilter('terminated');
                setStatusFilter('전체');
                setLastTerminatedNotice(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-500/25 border border-rose-400/40 text-rose-100 font-semibold hover:bg-rose-500/35 transition-colors"
            >
              해지완료 보기
            </button>
            <button
              type="button"
              onClick={() => setLastTerminatedNotice(null)}
              className="px-2 py-1 rounded-lg text-slate-400 hover:text-slate-200 transition-colors"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {/* 회선 요약 리스트 */}
      {filteredLines.length === 0 ? (
        <div className="bg-slate-900 rounded-2xl border border-dashed border-slate-700 p-10 text-center">
          <p className="text-sm text-slate-400">조건에 맞는 일반 약정 회선이 없습니다.</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {lifecycleFilter === 'active' && terminatedLineCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setLifecycleFilter('terminated');
                  setStatusFilter('전체');
                  setLastTerminatedNotice(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 text-rose-200 border border-rose-500/30 text-xs font-semibold hover:bg-rose-500/25"
              >
                해지완료 회선 {terminatedLineCount}건 보기
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-xs font-semibold hover:bg-indigo-500/25"
            >
              <Plus className="w-3.5 h-3.5" />새 회선 추가하기
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLines.map((line, index) => {
            const penalty = estimateCarrierPenalty(line);
            const maintenance = calculateCarrierMaintenanceCost(line);
            const currentPlan = getCurrentPlanInfo(line);
            const isTerminated = line.status === '해지완료';
            const isCustomMode = sortMode === 'custom';
            const isSelectedForShare = !deselectedIds.has(line.id);

            return (
              <article
                key={line.id}
                data-share-hide={isSelectedForShare ? undefined : 'true'}
                ref={(el) => {
                  cardRefs.current[line.id] = el;
                }}
                draggable={isCustomMode}
                onDragStart={() => {
                  if (!isCustomMode) return;
                  setDraggingId(line.id);
                }}
                onDragOver={(e) => {
                  if (!isCustomMode || !draggingId || draggingId === line.id) return;
                  e.preventDefault();
                  setDragOverId(line.id);
                }}
                onDrop={(e) => {
                  if (!isCustomMode) return;
                  e.preventDefault();
                  handleDropOnCard(line.id);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                className={`bg-slate-900 rounded-2xl border shadow-sm px-2 py-3 sm:p-3.5 transition-all ${
                  isTerminated
                    ? 'border-slate-800/70 opacity-70'
                    : 'border-slate-800 hover:border-slate-700'
                } ${
                  dragOverId === line.id ? 'ring-2 ring-indigo-500/70 border-indigo-400' : ''
                } ${draggingId === line.id ? 'opacity-50' : ''} ${
                  isCustomMode ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <label
                        data-share-hide="true"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center justify-center p-0.5 -ml-0.5 rounded hover:bg-slate-800/80 cursor-pointer shrink-0"
                        title="공유 및 이미지 저장 대상 선택"
                      >
                        <input
                          type="checkbox"
                          checked={isSelectedForShare}
                          onChange={() => handleToggleSelectLine(line.id)}
                          aria-label={`${line.phoneNumber} 공유 선택`}
                          className="w-4 h-4 rounded border-slate-600 bg-slate-950 accent-indigo-500 cursor-pointer"
                        />
                      </label>
                      <CarrierBadge
                        carrier={line.carrier}
                        mvnoCarrierName={line.mvnoCarrierName}
                        mvnoNetwork={line.mvnoNetwork}
                      />
                      <span
                        data-share-mask={maskPhoneNumber(line.phoneNumber)}
                        className="text-base font-bold text-slate-100 font-mono"
                      >
                        {line.phoneNumber}
                      </span>
                      {line.deviceModel && (
                        <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/25 text-xs font-medium">
                          {line.deviceModel}
                        </span>
                      )}
                      <StatusBadge status={line.status} />
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-xs font-medium">
                        {line.joinType}
                      </span>
                      <span className="text-xs text-slate-400">개통일 {line.openDate}</span>
                    </div>

                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5 text-xs sm:text-sm">
                      <span className="font-semibold text-slate-200">{currentPlan.planName}</span>
                      <span className="text-slate-400">
                        현재 월{' '}
                        <strong className="text-slate-100">
                          {formatCurrency(currentPlan.monthlyFee)}
                        </strong>
                      </span>
                      {line.holderMemo && (
                        <span data-share-mask="· ###" className="text-xs text-slate-400">
                          · {line.holderMemo}
                        </span>
                      )}
                      {(line.addonServices?.length ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/25 text-xs font-medium">
                          <Layers className="w-3 h-3" />
                          부가서비스 {line.addonServices?.length}종 (일할{' '}
                          {formatCurrency(maintenance.accruedAddonFee)})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5">
                      {isTerminated && line.terminationDate && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 border border-slate-700 text-xs font-mono">
                          해지일 {line.terminationDate}
                        </span>
                      )}
                      <DDayBadge label="의무유지" date={line.mandatoryEndDate} muted={isTerminated} />
                      <DDayBadge label="하향가능" date={line.planChangeDate} muted={isTerminated} />
                      <DDayBadge label="약정만료" date={line.contractEndDate} muted={isTerminated} />
                    </div>
                  </div>

                  {/* 우측 요약 지표 + 상세보기/수정/삭제 버튼 */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 shrink-0 lg:pl-4 lg:border-l lg:border-slate-800">
                    <div className="flex items-center gap-4">
                      {(() => {
                        const displayCost = isTerminated
                          ? maintenance.totalCostWithPenalty
                          : maintenance.netMaintenanceCost;
                        return (
                          <div className="text-left lg:text-right">
                            <div className="text-[11px] text-slate-400 flex items-center lg:justify-end gap-1">
                              <Wallet className="w-3 h-3 text-sky-400" />
                              <span>{isTerminated ? '총 유지비' : '순 유지비'}</span>
                            </div>
                            <div
                              className={`text-sm font-bold ${
                                displayCost <= 0 ? 'text-emerald-400' : 'text-sky-300'
                              }`}
                            >
                              {displayCost < 0 ? '흑자 ' : ''}
                              {formatCurrency(Math.abs(displayCost))}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="text-left lg:text-right">
                        <div className="text-[11px] text-slate-400 flex items-center lg:justify-end gap-1">
                          <ShieldAlert className="w-3 h-3 text-rose-400" />
                          <span>{isTerminated ? '해지일 기준 위약금' : '예상 위약금'}</span>
                        </div>
                        <div className="text-base font-bold text-rose-400">
                          {formatCurrency(penalty.effectivePenalty)}
                        </div>
                      </div>
                    </div>

                    <div data-share-hide="true" className="flex flex-wrap items-center gap-1.5">
                      {isCustomMode && (
                        <div className="inline-flex items-center gap-0.5 mr-0.5 rounded-lg bg-slate-950 border border-slate-700 p-0.5">
                          <span
                            className="px-1 text-slate-500 hidden sm:inline-flex items-center"
                            title="드래그해 순서 변경"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMoveCard(line.id, -1)}
                            className="p-1 rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed"
                            title="위로 이동"
                            aria-label="위로 이동"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === filteredLines.length - 1}
                            onClick={() => handleMoveCard(line.id, 1)}
                            className="p-1 rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed"
                            title="아래로 이동"
                            aria-label="아래로 이동"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setPenaltyLineId(line.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 hover:bg-rose-500/20 transition-colors"
                      >
                        <Calculator className="w-3.5 h-3.5" />
                        위약금 계산
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailLineId(line.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-indigo-500/15 hover:text-indigo-300 hover:border-indigo-500/40 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        상세보기
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareSingleCard(line)}
                        className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-300 bg-slate-800 hover:bg-indigo-500/15 hover:text-indigo-300 transition-colors"
                        title="개인정보 가리고 이미지 공유"
                        aria-label="이미지 공유"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      {!isTerminated && onStartNumberPort && (
                        <button
                          type="button"
                          onClick={() => setPortSourceLine(line)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 transition-colors"
                          title="이 회선을 해지완료 처리하고 번호이동으로 새 회선 등록"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          번호이동
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenCopy(line)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-indigo-300 bg-indigo-500/15 hover:bg-indigo-500/25 transition-colors"
                        title="이 회선 내용으로 새 회선 복사 등록"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        복사
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(line)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        수정
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(line)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        삭제
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      </div>

      {/* 상세보기 전체 모달 */}
      {detailLine && (() => {
        const penalty = estimateCarrierPenalty(detailLine);
        const maintenance = calculateCarrierMaintenanceCost(detailLine);
        const currentPlan = getCurrentPlanInfo(detailLine);
        const isTerminated = detailLine.status === '해지완료';
        const detailCarrierLabel =
          detailLine.carrier === '알뜰폰' && detailLine.mvnoCarrierName?.trim()
            ? `${detailLine.mvnoCarrierName.trim()}${
                detailLine.mvnoNetwork ? ` (${detailLine.mvnoNetwork}망)` : ''
              }`
            : detailLine.carrier;

        const targetDetailId = detailLine.id;
        return (
          <Modal
            isOpen={Boolean(detailLine)}
            onClose={() => setDetailLineId(null)}
            historyId={`carrier-detail:${targetDetailId}`}
            onReopen={() =>
              onReopenDetail ? onReopenDetail(targetDetailId) : setDetailLineId(targetDetailId)
            }
            captureRef={detailCaptureRef}
            title={
              <>
                {detailCarrierLabel} ·{' '}
                <span data-share-mask={maskPhoneNumber(detailLine.phoneNumber)}>
                  {detailLine.phoneNumber}
                </span>
              </>
            }
            subtitle={
              <>
                {detailLine.deviceModel ? `${detailLine.deviceModel} · ` : ''}
                {currentPlan.planName} · 개통일 {detailLine.openDate} · {detailLine.joinType}
                {detailLine.holderMemo && (
                  <>
                    {' · '}
                    <span data-share-mask="###">{detailLine.holderMemo}</span>
                  </>
                )}
              </>
            }
            fullScreen
          >
            <div className="space-y-3.5">
              {/* 상단 상태 & 배지 */}
              <div className="flex items-center flex-wrap gap-2">
                <CarrierBadge
                  carrier={detailLine.carrier}
                  mvnoCarrierName={detailLine.mvnoCarrierName}
                  mvnoNetwork={detailLine.mvnoNetwork}
                />
                <StatusBadge status={detailLine.status} />
                <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 text-xs font-medium">
                  {detailLine.supportType === '공시지원금'
                    ? `공시지원금 ${formatCurrency(detailLine.publicSubsidyAmount)}`
                    : `선택약정 ${detailLine.contractDiscountRate}% 할인`}
                </span>
                {(detailLine.extraSupportAmount ?? 0) > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/25 text-xs font-medium">
                    추가지원금 {formatCurrency(detailLine.extraSupportAmount ?? 0)}
                  </span>
                )}
                {(detailLine.devicePurchaseCost ?? 0) > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 text-xs font-medium">
                    구입비 {formatCurrency(detailLine.devicePurchaseCost ?? 0)}
                  </span>
                )}
                {(detailLine.usimFee ?? 0) > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 text-xs font-medium">
                    유심비 {formatCurrency(detailLine.usimFee ?? 0)}
                  </span>
                )}
                {(detailLine.paybackAmount ?? 0) > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 text-xs font-medium">
                    페이백 {formatCurrency(detailLine.paybackAmount ?? 0)}
                  </span>
                )}
                {(detailLine.deviceSaleAmount ?? 0) > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/25 text-xs font-medium">
                    단말판매 {formatCurrency(detailLine.deviceSaleAmount ?? 0)}
                  </span>
                )}
                {detailLine.extraSupportMemo && (
                  <span data-share-mask="###" className="text-xs text-slate-400">
                    {detailLine.extraSupportMemo}
                  </span>
                )}
              </div>

              {/* 요금제 변경(하향) 이력 */}
              {currentPlan.sortedChanges.length > 0 && (
                <div className="flex items-center flex-wrap gap-1.5 text-xs text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded-xl px-3 py-2">
                  <ArrowRightLeft className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                  <span className="text-slate-400">
                    개통: {detailLine.planName} ({formatCurrency(detailLine.monthlyFee)})
                  </span>
                  {currentPlan.sortedChanges.map((change) => (
                    <span key={change.id} className="inline-flex items-center gap-1">
                      <span className="text-slate-500">→</span>
                      <span>
                        {change.changeDate} 변경:{' '}
                        {change.planName ? `${change.planName} ` : ''}
                        <strong>{formatCurrency(change.monthlyFee)}</strong>
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {/* 핵심 3대 기간 상세 카드 */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1.5">
                    의무유지 ({detailLine.mandatoryPreset})
                  </div>
                  <DDayBadge date={detailLine.mandatoryEndDate} muted={isTerminated} />
                </div>
                <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1.5">
                    요금제 하향 가능 ({detailLine.planChangePreset})
                  </div>
                  <DDayBadge date={detailLine.planChangeDate} muted={isTerminated} />
                  {(detailLine.planChangeMinFee ?? 0) > 0 && (
                    <div className="mt-1.5 text-xs font-medium text-sky-300">
                      {formatCurrency(detailLine.planChangeMinFee ?? 0)} 이상 요금제로 가능
                    </div>
                  )}
                </div>
                <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1.5">
                    전체약정 만료 ({detailLine.contractPreset})
                  </div>
                  <DDayBadge date={detailLine.contractEndDate} muted={isTerminated} />
                </div>
              </div>

              {/* 해지 회선 총 유지비 요약 */}
              {isTerminated && (
                <div className="px-2.5 py-3 rounded-xl bg-slate-950/80 border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-slate-100">
                      해지 회선 총 유지비 요약
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {detailLine.openDate} ~ {detailLine.terminationDate || '해지일 미입력'}
                      {detailLine.openDate && detailLine.terminationDate
                        ? ` (총 ${Math.max(1, diffDays(detailLine.openDate, detailLine.terminationDate) + 1)}일 유지)`
                        : ''}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div
                      className={`text-lg font-bold ${
                        maintenance.totalCostWithPenalty <= 0 ? 'text-emerald-400' : 'text-sky-300'
                      }`}
                    >
                      {maintenance.totalCostWithPenalty < 0 ? '최종 흑자 ' : '총 유지비 '}
                      {formatCurrency(Math.abs(maintenance.totalCostWithPenalty))}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      지출 {formatCurrency(maintenance.devicePurchaseCost + maintenance.usimFee + maintenance.accruedBilledFee + maintenance.accruedAddonFee)}
                      {' + '}위약금 {formatCurrency(penalty.effectivePenalty)}
                      {' · '}차감 {formatCurrency(maintenance.paybackAmount + maintenance.deviceSaleAmount)}
                    </div>
                  </div>
                </div>
              )}

              {/* 유지비 상세 & 예상 위약금 상세 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-sky-400" />
                      {isTerminated ? '해지 회선 총 유지비 (위약금 포함)' : '현재까지 순 유지비'}
                    </span>
                    <span
                      className={`text-lg font-bold ${
                        (isTerminated
                          ? maintenance.totalCostWithPenalty
                          : maintenance.netMaintenanceCost) <= 0
                          ? 'text-emerald-400'
                          : 'text-sky-300'
                      }`}
                    >
                      {(isTerminated
                        ? maintenance.totalCostWithPenalty
                        : maintenance.netMaintenanceCost) < 0
                        ? '흑자 '
                        : ''}
                      {formatCurrency(
                        Math.abs(
                          isTerminated
                            ? maintenance.totalCostWithPenalty
                            : maintenance.netMaintenanceCost
                        )
                      )}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 space-y-1">
                    <div className="flex justify-between">
                      <span>구입비 + 기본요금</span>
                      <span className="text-slate-200">
                        {formatCurrency(maintenance.devicePurchaseCost)} +{' '}
                        {formatCurrency(maintenance.accruedBilledFee)}
                      </span>
                    </div>
                    {maintenance.usimFee > 0 && (
                      <div className="flex justify-between">
                        <span>유심비</span>
                        <span className="text-slate-200">
                          +{formatCurrency(maintenance.usimFee)}
                        </span>
                      </div>
                    )}
                    {maintenance.accruedAddonFee > 0 && (
                      <div className="flex justify-between">
                        <span>부가서비스 합산 (일할)</span>
                        <span className="text-amber-300">
                          +{formatCurrency(maintenance.accruedAddonFee)}
                        </span>
                      </div>
                    )}
                    {maintenance.accruedDiscount > 0 && (
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>(선약 할인 차감액)</span>
                        <span>-{formatCurrency(maintenance.accruedDiscount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>페이백 차감</span>
                      <span className="text-emerald-400">
                        -{formatCurrency(maintenance.paybackAmount)}
                      </span>
                    </div>
                    {maintenance.deviceSaleAmount > 0 && (
                      <div className="flex justify-between">
                        <span>단말 판매 차감</span>
                        <span className="text-teal-400">
                          -{formatCurrency(maintenance.deviceSaleAmount)}
                        </span>
                      </div>
                    )}
                    {isTerminated && (
                      <div className="flex justify-between">
                        <span>위약금 (해지일 기준)</span>
                        <span className="text-rose-400">
                          +{formatCurrency(penalty.effectivePenalty)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-slate-800 text-slate-200">
                      <span>{isTerminated ? '위약금 포함 총 유지비' : '해지 시 위약금 포함 총 비용'}</span>
                      <span className="font-bold">
                        {formatCurrency(maintenance.totalCostWithPenalty)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-2.5 py-3 rounded-xl bg-rose-500/10 border border-rose-500/25 space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-rose-300">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" />
                      {detailLine.status === '해지완료'
                        ? detailLine.terminationDate
                          ? `해지일(${detailLine.terminationDate}) 기준 위약금`
                          : '해지완료 위약금 (해지일 미입력)'
                        : '오늘 해지 시 예상 위약금'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-950/70 text-[11px] font-semibold text-rose-300 border border-rose-500/30">
                      {penalty.isManual ? '수동입력' : '자동추정'}
                    </span>
                  </div>
                  <div className="text-xl font-bold text-rose-400">
                    {formatCurrency(penalty.effectivePenalty)}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                    <span>{penalty.formulaDescription}</span>
                  </p>
                  {!penalty.isManual && penalty.segments && penalty.segments.length > 1 && (
                    <div className="pt-2 border-t border-rose-500/20 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-400">
                        구간별 일할 누적 할인 내역
                      </div>
                      {penalty.segments.map((seg, i) => (
                        <div
                          key={`${seg.startDate}-${i}`}
                          className="flex items-center justify-between text-xs text-slate-300"
                        >
                          <span>
                            {seg.startDate} ~ {seg.endDate} ({formatCurrency(seg.monthlyFee)})
                          </span>
                          <span className="font-semibold text-indigo-300">
                            할인 {formatCurrency(seg.discountAmount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 부가서비스 내역 (일할계산) */}
              {maintenance.addonBreakdowns.length > 0 && (
                <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      부가서비스 내역 ({maintenance.addonBreakdowns.length}종)
                    </span>
                    <span className="text-xs font-bold text-amber-300">
                      일할 합계 {formatCurrency(maintenance.accruedAddonFee)}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-800/80">
                    {maintenance.addonBreakdowns.map((addon) => (
                      <div
                        key={addon.id}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 flex-wrap text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-100">
                              {addon.name || '부가서비스'}
                            </span>
                            <span className="text-slate-400">
                              월 {formatCurrency(addon.monthlyFee)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {addon.startDate} ~ {addon.endDate || '유지중'} (
                            {addon.appliedDays}일 적용)
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {addon.endDate && (
                            <DDayBadge date={addon.endDate} muted={isTerminated} />
                          )}
                          <span className="font-bold text-amber-300">
                            {formatCurrency(addon.accruedFee)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 주의사항 및 메모 */}
              {detailLine.cautionMemo && (
                <div className="px-2.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-300 mb-1">
                      주의사항 및 메모
                    </div>
                    <p
                      data-share-mask="###"
                      className="whitespace-pre-wrap leading-relaxed text-slate-200"
                    >
                      {detailLine.cautionMemo}
                    </p>
                  </div>
                </div>
              )}

              {/* 모달 하단 액션 (종류별 분류 및 정렬) */}
              <div
                data-share-hide="true"
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-3 border-t border-slate-800"
              >
                {/* 부가 · 연계 작업 */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPenaltyLineId(detailLine.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 bg-rose-500/15 border border-rose-500/30 hover:bg-rose-500/25 transition-colors whitespace-nowrap"
                  >
                    <Calculator className="w-3.5 h-3.5 shrink-0" />
                    위약금 계산
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareDetailModal(detailLine)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-slate-800 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    공유하기
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenCopy(detailLine)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 hover:bg-indigo-500/25 transition-colors whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    복사등록
                  </button>
                  {detailLine.status !== '해지완료' && onStartNumberPort && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailLineId(null);
                        setPortSourceLine(detailLine);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-amber-300 bg-amber-500/15 border border-amber-500/30 hover:bg-amber-500/25 transition-colors whitespace-nowrap"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                      번호이동
                    </button>
                  )}
                </div>

                {/* 삭제 · 수정 · 닫기 */}
                <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 border-t border-slate-800/70 sm:pt-0 sm:border-t-0">
                  <button
                    type="button"
                    onClick={() => handleDeleteClick(detailLine)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    삭제
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(detailLine)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors shrink-0 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      수정하기
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailLineId(null)}
                      className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors shrink-0 whitespace-nowrap"
                    >
                      닫기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}

      <CarrierLineModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          if (activeNumberPortNotice) {
            setActiveNumberPortNotice(null);
            onCancelNumberPort?.();
          }
        }}
        onSave={handleModalSave}
        initialLine={editingLine}
        isCopyMode={isCopyMode}
        numberPortNotice={activeNumberPortNotice}
      />

      <NumberPortModal
        isOpen={Boolean(portSourceLine)}
        onClose={() => setPortSourceLine(null)}
        sourceType="carrier"
        sourceLine={portSourceLine}
        onConfirm={(port) => {
          setPortSourceLine(null);
          onStartNumberPort?.(port);
        }}
      />

      <CarrierPenaltySimulatorModal
        line={lines.find((line) => line.id === penaltyLineId) || null}
        onClose={() => setPenaltyLineId(null)}
        onReopen={
          penaltyLineId
            ? (() => {
                const targetPenaltyId = penaltyLineId;
                return () => setPenaltyLineId(targetPenaltyId);
              })()
            : undefined
        }
      />

      <ShareModal
        isOpen={Boolean(shareState)}
        onClose={() => setShareState(null)}
        title={shareState?.title || '일반 약정 회선 이미지 공유'}
        fileName={shareState?.fileName || 'carrier-lines.png'}
        imageUrl={shareState?.imageUrl || null}
        imageBlob={shareState?.imageBlob || null}
        isGenerating={Boolean(shareState?.isGenerating)}
        errorMessage={shareState?.errorMessage || null}
      />
    </div>
  );
}
