import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Coins,
  Copy,
  Edit3,
  Eye,
  Gift,
  GripVertical,
  HelpCircle,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { MvnoLine, MvnoLineStatus } from '../types/line';
import {
  calculateCohortProfit,
  calculateMonthlyCashflow,
  calculateMvnoCancellableDate,
  calculateMvnoLineMonthlyStats,
  calculateMvnoMetrics,
  formatCurrency,
  formatPaybackPeriodSummary,
  formatPayoutDayRule,
  getPaybackMonths,
  getPayoutDateLabelForMonth,
  isNonCashPaybackItem,
  summarizeMvnoPaybacks,
} from '../utils/calculations';
import { addYearMonths, diffDays, getCurrentYearMonth, getTodayISO } from '../utils/date';
import { captureMaskedElementToPng, maskPhoneLast4, maskPhoneNumber } from '../utils/share';
import {
  MVNO_SORT_OPTIONS,
  MvnoSortMode,
  buildMergedCustomOrder,
  reorderIdsRelativeToTarget,
  sortMvnoLines,
} from '../utils/sortOrder';
import { loadMvnoUiState, saveMvnoUiState } from '../utils/uiState';
import { DDayBadge, StatusBadge } from './common/Badges';
import { Modal } from './common/Modal';
import { MonthlyPaybackPanel } from './MonthlyPaybackList';
import { MvnoLineModal } from './MvnoLineModal';
import { NumberPortModal, PendingNumberPort } from './NumberPortModal';
import { ShareModal } from './ShareModal';

interface MvnoLinesViewProps {
  lines: MvnoLine[];
  onSave: (line: MvnoLine) => void;
  onDelete: (id: string) => void;
  onTogglePayback: (line: MvnoLine, itemId?: string, yearMonth?: string) => void;
  sortMode?: MvnoSortMode;
  customOrder?: string[];
  onSortModeChange?: (mode: MvnoSortMode) => void;
  onCustomOrderChange?: (order: string[]) => void;
  focusDetailRequest?: { lineId: string; nonce: number } | null;
  onReopenDetail?: (lineId: string) => void;
  onStartNumberPort?: (port: PendingNumberPort) => void;
  pendingNumberPort?: PendingNumberPort | null;
  onCancelNumberPort?: () => void;
}

type ProfitViewMode = 'cashflow' | 'cohort';
type LifecycleFilter = 'active' | 'terminated' | 'all';

export function MvnoLinesView({
  lines,
  onSave,
  onDelete,
  onTogglePayback,
  sortMode = 'joinDateDesc',
  customOrder = [],
  onSortModeChange,
  onCustomOrderChange,
  focusDetailRequest = null,
  onReopenDetail,
  onStartNumberPort,
  pendingNumberPort = null,
  onCancelNumberPort,
}: MvnoLinesViewProps) {
  const [initialUiState] = useState(() => loadMvnoUiState());
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth);
  const [profitMode, setProfitMode] = useState<ProfitViewMode>(initialUiState.profitMode);

  const [search, setSearch] = useState(initialUiState.search);
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>(
    initialUiState.lifecycleFilter
  );
  const [statusFilter, setStatusFilter] = useState<'전체' | MvnoLineStatus>(
    initialUiState.statusFilter
  );
  useEffect(() => {
    saveMvnoUiState({
      profitMode,
      search,
      lifecycleFilter,
      statusFilter,
    });
  }, [profitMode, search, lifecycleFilter, statusFilter]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [detailLineId, setDetailLineId] = useState<string | null>(null);
  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(() => new Set());
  const [openProfitHelpLineId, setOpenProfitHelpLineId] = useState<string | null>(null);
  const [showDetailProfitHelp, setShowDetailProfitHelp] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<MvnoLine | null>(null);
  const [isCopyMode, setIsCopyMode] = useState(false);
  const [lastTerminatedNotice, setLastTerminatedNotice] = useState<string | null>(null);
  const [portSourceLine, setPortSourceLine] = useState<MvnoLine | null>(null);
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

  const cashflowSummary = useMemo(
    () => calculateMonthlyCashflow(lines, selectedMonth),
    [lines, selectedMonth]
  );

  const cohortSummary = useMemo(
    () => calculateCohortProfit(lines, selectedMonth),
    [lines, selectedMonth]
  );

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
      const summary = summarizeMvnoPaybacks(line);
      if (!q) return true;
      const matchesPayback = summary.items.some(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.paybackType.toLowerCase().includes(q)
      );
      return (
        line.mvnoName.toLowerCase().includes(q) ||
        line.phoneNumber.toLowerCase().includes(q) ||
        line.planName.toLowerCase().includes(q) ||
        (line.eventCode || '').toLowerCase().includes(q) ||
        (line.memo || '').toLowerCase().includes(q) ||
        matchesPayback
      );
    });
    return sortMvnoLines(matched, sortMode, customOrder);
  }, [lines, search, lifecycleFilter, statusFilter, sortMode, customOrder]);

  const filteredNetProfitTotal = useMemo(
    () =>
      filteredLines.reduce(
        (sum, line) => sum + calculateMvnoMetrics(line).expectedNetProfit,
        0
      ),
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

  const selectedNetProfitTotal = useMemo(
    () =>
      selectedFilteredLines.reduce(
        (sum, line) => sum + calculateMvnoMetrics(line).expectedNetProfit,
        0
      ),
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
    if (!pendingNumberPort || pendingNumberPort.targetType !== 'mvno') return;
    if (lastHandledPortNonceRef.current === pendingNumberPort.nonce) return;
    lastHandledPortNonceRef.current = pendingNumberPort.nonce;
    const baseDate = pendingNumberPort.transferDate || getTodayISO();
    const joinMonth = baseDate.slice(0, 7);
    const nowISO = new Date().toISOString();
    const seedLine: MvnoLine = {
      id: crypto.randomUUID(),
      mvnoName: '유모바일',
      phoneNumber: pendingNumberPort.phoneNumber,
      joinDate: baseDate,
      joinType: '번호이동',
      planName: '',
      eventCode: '',
      status: '유지중',
      monthlyFee: 0,
      previousCarrierFee: pendingNumberPort.previousCarrierFee,
      previousCarrierPenalty: pendingNumberPort.previousCarrierPenalty,
      usimFee: 0,
      maintenanceMonths: 6,
      cancellableDate: calculateMvnoCancellableDate(baseDate, 6),
      paybacks: [],
      paybackType: '요금제페이백',
      paybackAmount: 0,
      paybackExpectedMonth: addYearMonths(joinMonth, 1),
      isPaybackReceived: false,
      memo: '',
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

  const handleSortModeSelect = (nextMode: MvnoSortMode) => {
    if (nextMode === 'custom' && customOrder.length === 0 && lines.length > 0) {
      const seeded = sortMvnoLines(lines, sortMode, customOrder).map((l) => l.id);
      onCustomOrderChange?.(seeded);
    }
    onSortModeChange?.(nextMode);
  };

  const getAllOrderedIds = (): string[] => {
    const fallbackIds = sortMvnoLines(lines, 'joinDateDesc', []).map((l) => l.id);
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
    const defaultIds = sortMvnoLines(lines, 'joinDateDesc', []).map((l) => l.id);
    onCustomOrderChange?.(defaultIds);
  };

  const handleOpenAdd = () => {
    setIsCopyMode(false);
    setEditingLine(null);
    setIsModalOpen(true);
  };

  const handleModalSave = (savedLine: MvnoLine) => {
    onSave(savedLine);
    setActiveNumberPortNotice(null);
    if (savedLine.status === '해지완료' && lifecycleFilter === 'active') {
      setLastTerminatedNotice(savedLine.phoneNumber);
    } else if (savedLine.status !== '해지완료') {
      setLastTerminatedNotice(null);
    }
  };

  const handleOpenEdit = (line: MvnoLine) => {
    setDetailLineId(null);
    setIsCopyMode(false);
    setActiveNumberPortNotice(null);
    setEditingLine(line);
    setIsModalOpen(true);
  };

  const handleOpenCopy = (line: MvnoLine) => {
    setDetailLineId(null);
    setIsCopyMode(true);
    setActiveNumberPortNotice(null);
    setEditingLine(line);
    setIsModalOpen(true);
  };

  const handleDeleteClick = (line: MvnoLine) => {
    if (window.confirm(`[${line.mvnoName}] ${line.phoneNumber} 회선을 삭제하시겠습니까?`)) {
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
      '쌀먹(알뜰폰) 회선 이미지 공유',
      `mvno-lines-${selectedMonth || today}.png`
    );
  };

  const handleShareSingleCard = (line: MvnoLine) => {
    void captureElementForShare(
      cardRefs.current[line.id] || null,
      `${line.mvnoName} 회선 이미지 공유`,
      `mvno-line-${line.joinDate}.png`
    );
  };

  const handleShareDetailModal = (line: MvnoLine) => {
    void captureElementForShare(
      detailCaptureRef.current,
      `${line.mvnoName} 상세 화면 이미지 공유`,
      `mvno-detail-${line.joinDate}.png`,
      true
    );
  };

  return (
    <div className="space-y-3.5">
      {/* 상단 헤더 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100">쌀먹(알뜰폰) 회선 관리</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            요금제 페이백·복수 상품권/네이버페이 일정과 유지 비용, 월별 순수익을 한눈에 결산합니다.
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
            <Share2 className="w-4 h-4 text-emerald-400" />
            {isPartialSelection ? `공유 (${selectedFilteredCount})` : '공유'}
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            쌀먹 회선 등록
          </button>
        </div>
      </div>

      <div ref={listCaptureRef} className="space-y-3.5">
        <div
          data-share-only="true"
          data-share-display="flex"
          className="hidden items-center justify-between gap-2 pb-1 border-b border-slate-800"
        >
          <span className="text-sm font-bold text-slate-100">쌀먹(알뜰폰) 회선 현황</span>
          <span className="text-[11px] text-emerald-300 font-medium">
            개인정보 마스킹 적용
          </span>
        </div>

        {/* 특정 월 수익 조회 패널 */}
        <section
          data-share-hide={isPartialSelection ? 'true' : undefined}
          className="bg-slate-900 rounded-2xl border border-slate-800 shadow-sm px-2.5 py-3 sm:p-4 space-y-3"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">월별 수익 조회</h3>
                <p className="text-xs text-slate-400">
                  지급월 현금흐름 또는 가입월 기수별 결산을 선택해 확인하세요.
                </p>
              </div>
            </div>

            <div
              data-share-only="true"
              data-share-display="inline-flex"
              className="hidden items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-emerald-300"
            >
              <span>{selectedMonth}</span>
              <span className="text-slate-500">·</span>
              <span>
                {profitMode === 'cashflow' ? '지급월 기준(현금흐름)' : '가입월 기준(기수별 결산)'}
              </span>
            </div>

            <div data-share-hide="true" className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((prev) => addYearMonths(prev || getCurrentYearMonth(), -1))
                }
                className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-xl text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
                title="이전달"
                aria-label="이전달"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">이전달</span>
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((prev) => addYearMonths(prev || getCurrentYearMonth(), 1))
                }
                className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-xl text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
                title="다음달"
                aria-label="다음달"
              >
                <span className="hidden sm:inline">다음달</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMonth(getCurrentYearMonth())}
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              이번 달
            </button>

            <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
              <button
                type="button"
                onClick={() => setProfitMode('cashflow')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  profitMode === 'cashflow'
                    ? 'bg-slate-800 text-emerald-400 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                지급월 기준(현금흐름)
              </button>
              <button
                type="button"
                onClick={() => setProfitMode('cohort')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  profitMode === 'cohort'
                    ? 'bg-slate-800 text-emerald-400 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                가입월 기준(기수별 결산)
              </button>
            </div>
          </div>
        </div>

        {profitMode === 'cashflow' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-xs text-slate-400">
                  {selectedMonth} 지급 예정 페이백 ({cashflowSummary.paybackEntries.length}건)
                </div>
                <div className="mt-1 text-lg font-bold flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-indigo-300" title="수령금액">
                    {formatCurrency(cashflowSummary.receivedPaybackSum)}
                  </span>
                  <span className="text-slate-500 text-sm font-normal">/</span>
                  <span className="text-emerald-400" title="전체금액">
                    {formatCurrency(cashflowSummary.paybackSum)}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">수령금액 / 전체금액</div>
              </div>
              <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-xs text-slate-400">
                  {selectedMonth} 당월 청구요금 ({cashflowSummary.billingUsageMonth} 사용분 ·{' '}
                  {cashflowSummary.activeFeeEntries.length}건)
                </div>
                <div className="mt-1 text-lg font-bold text-rose-400">
                  -{formatCurrency(cashflowSummary.monthlyFeeSum)}
                </div>
              </div>
              <div className="px-2.5 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <div className="text-xs font-medium text-emerald-300">
                  {selectedMonth} 순 현금흐름 (페이백 - 당월 청구요금)
                </div>
                <div
                  className={`mt-1 text-xl font-bold flex items-center gap-1.5 ${
                    cashflowSummary.netCashflow >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {cashflowSummary.netCashflow >= 0 ? (
                    <TrendingUp className="w-5 h-5" />
                  ) : (
                    <TrendingDown className="w-5 h-5" />
                  )}
                  {cashflowSummary.netCashflow >= 0 ? '+' : ''}
                  {formatCurrency(cashflowSummary.netCashflow)}
                </div>
              </div>
            </div>

            <MonthlyPaybackPanel
              yearMonth={selectedMonth}
              entries={cashflowSummary.paybackEntries}
              totalAmount={cashflowSummary.paybackSum}
              onTogglePayback={onTogglePayback}
            />

            {cashflowSummary.activeFeeEntries.length > 0 && (
              <div className="flex items-center flex-wrap gap-1.5 text-[11px]">
                <span className="text-slate-400 mr-1">
                  {selectedMonth} 청구요금 ({cashflowSummary.billingUsageMonth}분):
                </span>
                {cashflowSummary.activeFeeEntries.map((entry) => (
                  <span
                    key={entry.line.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-slate-950 text-slate-300 border-slate-800"
                  >
                    <span className="font-semibold">{entry.line.mvnoName}</span>
                    <span
                      className="text-slate-500 font-mono"
                      data-share-mask={maskPhoneLast4(entry.line.phoneNumber)}
                    >
                      ({entry.line.phoneNumber.slice(-4)})
                    </span>
                    <span className="font-bold text-rose-400">
                      -{formatCurrency(entry.billedAmount)}
                    </span>
                    {entry.previousCarrierFee > 0 && (
                      <span className="text-slate-400">
                        (이전 통신사 {formatCurrency(entry.previousCarrierFee)})
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xs text-slate-400">
                {selectedMonth} 가입 회선 총 페이백 ({cohortSummary.cohortLines.length}건)
              </div>
              <div className="mt-1 text-lg font-bold text-emerald-400">
                +{formatCurrency(cohortSummary.totalPayback)}
              </div>
            </div>
            <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xs text-slate-400">
                {selectedMonth} 가입 회선 총 납부 예정액
              </div>
              <div className="mt-1 text-lg font-bold text-rose-400">
                -{formatCurrency(cohortSummary.totalExpectedCost)}
              </div>
            </div>
            <div className="px-2.5 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <div className="text-xs font-medium text-emerald-300">
                {selectedMonth} 기수 총 예상 순수익
              </div>
              <div
                className={`mt-1 text-xl font-bold flex items-center gap-1.5 ${
                  cohortSummary.totalExpectedNetProfit >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {cohortSummary.totalExpectedNetProfit >= 0 ? (
                  <TrendingUp className="w-5 h-5" />
                ) : (
                  <TrendingDown className="w-5 h-5" />
                )}
                {cohortSummary.totalExpectedNetProfit >= 0 ? '+' : ''}
                {formatCurrency(cohortSummary.totalExpectedNetProfit)}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 필터 & 검색 */}
      <div className="bg-slate-900 rounded-2xl px-2 py-2.5 sm:p-3 border border-slate-800 shadow-sm space-y-2.5">
        <div
          data-share-hide="true"
          className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3"
        >
          <div className="relative w-full xl:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="알뜰통신사명, 전화번호, 요금제명, 이벤트코드, 페이백 타이틀, 메모 검색..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                        : 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/30 shadow-xs'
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
                const next = e.target.value as '전체' | MvnoLineStatus;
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
              className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="전체">세부상태: 전체</option>
              <option value="유지중">유지중</option>
              <option value="지급대기">지급대기</option>
              <option value="지급완료">지급완료</option>
              <option value="해지완료">해지완료</option>
            </select>

            <select
              value={sortMode}
              onChange={(e) => handleSortModeSelect(e.target.value as MvnoSortMode)}
              className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              aria-label="쌀먹 회선 정렬 기준"
            >
              {MVNO_SORT_OPTIONS.map((opt) => (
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
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <GripVertical className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              직접 순서 지정 모드: 카드의 ↑/↓ 버튼이나 드래그로 출력 순서를 변경할 수 있습니다.
            </span>
            <button
              type="button"
              onClick={handleResetCustomOrder}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              가입일 최신순으로 맞춤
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
                  className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-900 accent-emerald-500 cursor-pointer"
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
          <span data-share-hide={isPartialSelection ? 'true' : undefined}>
            조회 회선 예상 순수익 합계:{' '}
            <strong
              className={filteredNetProfitTotal >= 0 ? 'text-emerald-400' : 'text-rose-400'}
            >
              {filteredNetProfitTotal >= 0 ? '+' : ''}
              {formatCurrency(filteredNetProfitTotal)}
            </strong>
          </span>
          {isPartialSelection && (
            <span data-share-only="true" data-share-display="inline" className="hidden">
              선택 회선 예상 순수익 합계:{' '}
              <strong
                className={selectedNetProfitTotal >= 0 ? 'text-emerald-400' : 'text-rose-400'}
              >
                {selectedNetProfitTotal >= 0 ? '+' : ''}
                {formatCurrency(selectedNetProfitTotal)}
              </strong>
            </span>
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
          <p className="text-sm text-slate-400">조건에 맞는 쌀먹 회선이 없습니다.</p>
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold hover:bg-emerald-500/25"
            >
              <Plus className="w-3.5 h-3.5" />새 쌀먹 회선 등록하기
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLines.map((line, index) => {
            const metrics = calculateMvnoMetrics(line);
            const paybackSummary = summarizeMvnoPaybacks(line);
            const isTerminated = line.status === '해지완료';
            const isProfit = metrics.expectedNetProfit >= 0;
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
                  dragOverId === line.id ? 'ring-2 ring-emerald-500/70 border-emerald-400' : ''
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
                          className="w-4 h-4 rounded border-slate-600 bg-slate-950 accent-emerald-500 cursor-pointer"
                        />
                      </label>
                      <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-bold">
                        {line.mvnoName}
                      </span>
                      <span
                        data-share-mask={maskPhoneNumber(line.phoneNumber)}
                        className="text-base font-bold text-slate-100 font-mono"
                      >
                        {line.phoneNumber}
                      </span>
                      <StatusBadge status={line.status} />
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-xs font-medium">
                        {line.joinType}
                      </span>
                      {(line.signupCashPaybackAmount ?? 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/25 text-xs font-semibold">
                          {line.signupCashPaybackTitle?.trim() || '가입 현금'}{' '}
                          +{formatCurrency(line.signupCashPaybackAmount ?? 0)}
                        </span>
                      )}
                      {line.eventCode && (
                        <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/25 text-xs font-mono font-medium">
                          #{line.eventCode}
                        </span>
                      )}
                      <span className="text-xs text-slate-400">가입일 {line.joinDate}</span>
                      {isTerminated && line.terminationDate && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 border border-slate-700 text-xs font-mono">
                          해지일 {line.terminationDate}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5 text-xs sm:text-sm">
                      <span className="font-semibold text-slate-200">{line.planName}</span>
                      <span className="text-slate-400">
                        월 <strong className="text-slate-100">{formatCurrency(line.monthlyFee)}</strong>
                        {line.usimFee > 0 && (
                          <span className="text-xs text-slate-400">
                            {' '}
                            (+유심 {formatCurrency(line.usimFee)})
                          </span>
                        )}
                      </span>
                      <span className="text-slate-400">유지 {line.maintenanceMonths}개월</span>
                      <DDayBadge label="해지가능" date={line.cancellableDate} muted={isTerminated} />
                      <span
                        className={`text-xs font-medium ${
                          paybackSummary.allReceived ? 'text-indigo-400' : 'text-amber-400'
                        }`}
                      >
                        페이백 {paybackSummary.items.length}종 ·{' '}
                        {paybackSummary.allReceived
                          ? '전체 수령완료'
                          : `미수령 ${formatCurrency(paybackSummary.pendingPaybackAmount)} (${paybackSummary.pendingOccurrences}회)`}
                      </span>
                    </div>
                  </div>

                  {/* 우측 요약 지표 + 상세보기/수정/삭제 버튼 */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 shrink-0 lg:pl-4 lg:border-l lg:border-slate-800">
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-slate-400 flex items-center lg:justify-end gap-1 flex-wrap">
                        <Coins className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>{isTerminated ? '최종 순수익' : '예상 순수익'}</span>
                        <span className="text-slate-500">
                          (페이백 {formatCurrency(metrics.totalPaybackAmount)} ·{' '}
                          {isTerminated ? '총 유지비' : '요금·유심'} -
                          {formatCurrency(metrics.totalExpectedCost)})
                        </span>
                        <button
                          type="button"
                          data-share-hide="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenProfitHelpLineId((prev) =>
                              prev === line.id ? null : line.id
                            );
                          }}
                          className="inline-flex items-center justify-center text-slate-400 hover:text-indigo-300 transition-colors shrink-0"
                          aria-label="예상 순수익 계산 기준 설명 보기"
                          aria-expanded={openProfitHelpLineId === line.id}
                          title="예상 순수익 계산 기준"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div
                        className={`text-lg font-bold ${
                          isProfit ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isProfit ? '+' : ''}
                        {formatCurrency(metrics.expectedNetProfit)}
                      </div>
                      {openProfitHelpLineId === line.id && (
                        <div
                          data-share-hide="true"
                          className="mt-1.5 max-w-xs lg:ml-auto rounded-lg bg-slate-950/90 border border-indigo-500/30 px-2.5 py-2 text-[11px] text-slate-300 text-left leading-relaxed shadow-md"
                        >
                          요금제 페이백을 제외한 마지막 페이백 지급일(
                          <span className="font-mono text-indigo-300">
                            {metrics.appliedFeeEndDate || line.cancellableDate || '해지 가능일'}
                          </span>
                          )까지의 일할 요금({formatCurrency(metrics.expectedPlanFee)})과 유심비를
                          차감해 계산한 기준입니다.
                        </div>
                      )}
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
                        onClick={() => setDetailLineId(line.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-emerald-500/15 hover:text-emerald-300 hover:border-emerald-500/40 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        상세보기
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareSingleCard(line)}
                        className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-300 bg-slate-800 hover:bg-emerald-500/15 hover:text-emerald-300 transition-colors"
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 transition-colors"
                        title="이 회선 내용으로 새 쌀먹 회선 복사 등록"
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
        const metrics = calculateMvnoMetrics(detailLine);
        const paybackSummary = summarizeMvnoPaybacks(detailLine);
        const monthlyStats = calculateMvnoLineMonthlyStats(detailLine);
        const isTerminated = detailLine.status === '해지완료';
        const isProfit = metrics.expectedNetProfit >= 0;

        const targetDetailId = detailLine.id;
        return (
          <Modal
            isOpen={Boolean(detailLine)}
            onClose={() => {
              setDetailLineId(null);
              setShowDetailProfitHelp(false);
            }}
            historyId={`mvno-detail:${targetDetailId}`}
            onReopen={() =>
              onReopenDetail ? onReopenDetail(targetDetailId) : setDetailLineId(targetDetailId)
            }
            captureRef={detailCaptureRef}
            title={
              <>
                {detailLine.mvnoName} ·{' '}
                <span data-share-mask={maskPhoneNumber(detailLine.phoneNumber)}>
                  {detailLine.phoneNumber}
                </span>
              </>
            }
            subtitle={`${detailLine.planName} · 가입일 ${detailLine.joinDate} · ${detailLine.joinType}${
              detailLine.eventCode ? ` · #${detailLine.eventCode}` : ''
            }`}
            fullScreen
          >
            <div className="space-y-3.5">
              {/* 상단 상태 & 요약 KPI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">회선 상태</div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={detailLine.status} />
                    <span className="text-xs text-slate-300">
                      월 {formatCurrency(detailLine.monthlyFee)}
                    </span>
                    {detailLine.usimFee > 0 && (
                      <span className="text-xs text-slate-400">
                        (유심 {formatCurrency(detailLine.usimFee)})
                      </span>
                    )}
                  </div>
                </div>

                <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                    해지 가능일 ({detailLine.maintenanceMonths}개월 유지)
                  </div>
                  <DDayBadge date={detailLine.cancellableDate} muted={isTerminated} />
                </div>

                <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400 mb-1">
                    총 페이백 / 총 납부 예정액
                  </div>
                  <div className="text-sm font-bold text-emerald-300">
                    +{formatCurrency(metrics.totalPaybackAmount)}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    납부 예정 -{formatCurrency(metrics.totalExpectedCost)} (요금{' '}
                    {formatCurrency(metrics.expectedPlanFee)}
                    {detailLine.usimFee > 0 ? ` + 유심 ${formatCurrency(detailLine.usimFee)}` : ''} ·
                    수령 {formatCurrency(metrics.receivedPaybackAmount)})
                  </div>
                </div>

                <div
                  className={`px-2.5 py-2.5 rounded-xl border ${
                    isProfit
                      ? 'bg-emerald-500/10 border-emerald-500/25'
                      : 'bg-rose-500/10 border-rose-500/25'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1 mb-1">
                    <Coins className="w-3.5 h-3.5 text-emerald-400" />
                    <span>예상 순수익</span>
                    <button
                      type="button"
                      data-share-hide="true"
                      onClick={() => setShowDetailProfitHelp((prev) => !prev)}
                      className="inline-flex items-center justify-center text-slate-400 hover:text-indigo-300 transition-colors shrink-0"
                      aria-label="예상 순수익 계산 기준 설명 보기"
                      aria-expanded={showDetailProfitHelp}
                      title="예상 순수익 계산 기준"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div
                    className={`text-xl font-bold ${
                      isProfit ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {isProfit ? '+' : ''}
                    {formatCurrency(metrics.expectedNetProfit)}
                  </div>
                  {metrics.appliedFeeEndDate && (
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {metrics.usedLastPaybackDate
                        ? `마지막 페이백(${metrics.appliedFeeEndDate})까지 일할 요금 반영`
                        : `${metrics.appliedFeeEndDate}까지 일할 요금 반영`}
                    </div>
                  )}
                  {showDetailProfitHelp && (
                    <div
                      data-share-hide="true"
                      className="mt-2 rounded-lg bg-slate-950/85 border border-indigo-500/30 px-2.5 py-2 text-[11px] text-slate-300 leading-relaxed"
                    >
                      요금제 페이백을 제외한 마지막 페이백 지급일(
                      {metrics.appliedFeeEndDate || detailLine.cancellableDate || '해지 가능일'})까지의
                      일할 요금과 유심비를 제외하여 계산한 예상 순수익입니다.
                    </div>
                  )}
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
                      {detailLine.joinDate} ~ {detailLine.terminationDate || '해지일 미입력'}
                      {detailLine.joinDate && detailLine.terminationDate
                        ? ` (총 ${Math.max(1, diffDays(detailLine.joinDate, detailLine.terminationDate) + 1)}일 유지)`
                        : ''}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="text-lg font-bold text-rose-400">
                      총 유지비 {formatCurrency(metrics.totalExpectedCost)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      요금 {formatCurrency(metrics.expectedPlanFee)}
                      {detailLine.usimFee > 0 ? ` + 유심 ${formatCurrency(detailLine.usimFee)}` : ''}
                      {' · '}페이백 {formatCurrency(metrics.totalPaybackAmount)}
                      {' · '}
                      <span className={isProfit ? 'text-emerald-400 font-semibold' : 'text-rose-300 font-semibold'}>
                        최종 순수익 {isProfit ? '+' : ''}{formatCurrency(metrics.expectedNetProfit)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* 페이백 수령 현황 헤더 & 일괄수령 */}
              <div className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-300">
                    페이백 수령 현황 ({paybackSummary.items.length}종 · 총{' '}
                    {paybackSummary.totalOccurrences}회)
                  </div>
                  <div
                    className={`text-sm font-bold mt-0.5 ${
                      paybackSummary.allReceived ? 'text-indigo-400' : 'text-amber-400'
                    }`}
                  >
                    {paybackSummary.allReceived
                      ? `전체 지급 완료 (${formatCurrency(paybackSummary.totalPaybackAmount)})`
                      : `미수령 ${formatCurrency(paybackSummary.pendingPaybackAmount)} (${paybackSummary.pendingOccurrences}회 대기)`}
                  </div>
                </div>

                {paybackSummary.totalOccurrences > 0 && (
                  <button
                    type="button"
                    data-share-hide="true"
                    onClick={() => onTogglePayback(detailLine)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      paybackSummary.allReceived
                        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/25'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                    }`}
                  >
                    {paybackSummary.allReceived ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        전체 수령완료 (클릭 시 해제)
                      </>
                    ) : (
                      <>
                        <CircleDashed className="w-4 h-4" />
                        전체 일괄수령 처리
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* 복수 페이백 상세 목록 */}
              {paybackSummary.items.length > 0 && (
                <div className="space-y-2.5">
                  {(detailLine.signupCashPaybackAmount ?? 0) > 0 && (
                    <div className="px-2.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold bg-amber-500/15 text-amber-300 border-amber-500/30">
                          <Coins className="w-3.5 h-3.5" />
                          가입 1회 현금
                        </span>
                        <span className="text-sm font-semibold text-slate-100">
                          {detailLine.signupCashPaybackTitle?.trim() || '가입 시 현금 페이백'}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-amber-300">
                        +{formatCurrency(detailLine.signupCashPaybackAmount ?? 0)}
                      </div>
                    </div>
                  )}
                  {paybackSummary.items.map((item) => {
                    const months = getPaybackMonths(item, detailLine);
                    const receivedSet = new Set(item.receivedMonths || []);
                    const itemTotal = item.amount * months.length;
                    return (
                      <div
                        key={item.id}
                        className="px-2.5 py-2.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold ${
                                isNonCashPaybackItem(item)
                                  ? 'bg-violet-500/15 text-violet-300 border-violet-500/25'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                              }`}
                            >
                              <Gift className="w-3.5 h-3.5" />
                              {item.paybackType}
                            </span>
                            <span className="text-sm font-semibold text-slate-100">
                              {item.title || item.paybackType}
                            </span>
                            <span className="text-xs text-slate-400">
                              {formatPaybackPeriodSummary(item, detailLine)} ·{' '}
                              {formatPayoutDayRule(item)}
                            </span>
                          </div>
                          {isNonCashPaybackItem(item) ? (
                            <div className="text-xs font-semibold text-violet-300">
                              비현금성 · 금액 계산 제외 ({months.length}회)
                            </div>
                          ) : (
                            <div className="text-sm font-bold text-emerald-400">
                              {months.length > 1
                                ? `${formatCurrency(item.amount)} × ${months.length}회 = ${formatCurrency(itemTotal)}`
                                : formatCurrency(itemTotal)}
                            </div>
                          )}
                        </div>

                        {months.length > 0 && (
                          <div className="flex items-center flex-wrap gap-1.5">
                            {months.map((ym) => {
                              const isReceived = receivedSet.has(ym);
                              const dateLabel = getPayoutDateLabelForMonth(item, ym);
                              return (
                                <button
                                  key={ym}
                                  type="button"
                                  onClick={() => onTogglePayback(detailLine, item.id, ym)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                                    isReceived
                                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-500/40'
                                  }`}
                                  title="클릭하여 해당 월 수령 여부 체크"
                                >
                                  {isReceived ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                                  ) : (
                                    <CircleDashed className="w-3.5 h-3.5 text-slate-500" />
                                  )}
                                  <span className="font-mono">{dateLabel}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 월별 페이백 / 요금 / 예상 수익 통계 */}
              {monthlyStats.rows.length > 0 && (
                <div className="px-2.5 py-2.5 sm:p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                        <BarChart3 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          월별 페이백 · 요금 · 예상 수익 통계 ({monthlyStats.startMonth} ~{' '}
                          {monthlyStats.endMonth} · {monthlyStats.rows.length}개월)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        요금제 페이백·계속지급·비현금성 상품은 종료월 기준에서 제외하고{' '}
                        {monthlyStats.lastOtherPaybackMonth
                          ? `다른 페이백의 마지막 달(${monthlyStats.lastOtherPaybackMonth})`
                          : '의무유지 종료월'}
                        까지 집계한 월별 예상 수익입니다.
                      </p>
                    </div>
                    <div className="flex items-center flex-wrap gap-1.5 text-[11px] shrink-0">
                      <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-emerald-300 font-semibold">
                        페이백 +{formatCurrency(monthlyStats.totalPaybackAmount)}
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-rose-300 font-semibold">
                        요금·유심 -{formatCurrency(monthlyStats.totalFee)}
                      </span>
                      <span
                        className={`px-2 py-1 rounded-lg border font-bold ${
                          monthlyStats.totalNetProfit >= 0
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                        }`}
                      >
                        순수익 {monthlyStats.totalNetProfit >= 0 ? '+' : ''}
                        {formatCurrency(monthlyStats.totalNetProfit)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 overflow-x-auto bg-slate-900/50">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-900/90 text-[11px] text-slate-400">
                          <th className="py-2 px-2 sm:px-3 font-semibold whitespace-nowrap">
                            월
                          </th>
                          <th className="py-2 px-1.5 sm:px-3 font-semibold text-right whitespace-nowrap">
                            페이백
                          </th>
                          <th className="py-2 px-1.5 sm:px-3 font-semibold text-right whitespace-nowrap">
                            요금
                          </th>
                          <th className="py-2 px-2 sm:px-3 font-semibold text-right whitespace-nowrap">
                            예상 수익
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-[11px] sm:text-xs tabular-nums">
                        {monthlyStats.rows.map((row) => {
                          const cashItems = row.paybackItems.filter((p) => !p.isNonCash);
                          const nonCashItems = row.paybackItems.filter((p) => p.isNonCash);
                          const shortYm = `${row.yearMonth.slice(2, 4)}.${row.yearMonth.slice(5, 7)}`;

                          return (
                            <tr
                              key={row.yearMonth}
                              className="hover:bg-slate-800/30 transition-colors"
                            >
                              <td className="py-2 px-2 sm:px-3 align-top">
                                <div className="font-mono font-semibold text-slate-200 whitespace-nowrap">
                                  <span className="sm:hidden">{shortYm}</span>
                                  <span className="hidden sm:inline">{row.yearMonth}</span>
                                </div>
                                {(row.isProrated || row.usimFee > 0) && (
                                  <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                                    {row.isProrated
                                      ? `${row.activeDays}/${row.daysInMonth}일`
                                      : ''}
                                    {row.isProrated && row.usimFee > 0 ? ' · ' : ''}
                                    {row.usimFee > 0 ? '유심' : ''}
                                  </div>
                                )}
                              </td>

                              <td className="py-2 px-1.5 sm:px-3 text-right align-top">
                                <div
                                  className={`font-semibold whitespace-nowrap ${
                                    row.paybackAmount > 0 ? 'text-emerald-400' : 'text-slate-500'
                                  }`}
                                >
                                  {row.paybackAmount > 0
                                    ? `+${formatCurrency(row.paybackAmount)}`
                                    : '-'}
                                </div>
                                {(cashItems.length > 0 || nonCashItems.length > 0) && (
                                  <div className="hidden sm:flex flex-wrap justify-end gap-1 mt-1">
                                    {cashItems.map((p) => (
                                      <span
                                        key={p.id}
                                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] border ${
                                          p.isReceived
                                            ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/25'
                                            : 'bg-slate-900 text-slate-300 border-slate-700'
                                        }`}
                                      >
                                        {p.title}
                                      </span>
                                    ))}
                                    {nonCashItems.map((p) => (
                                      <span
                                        key={p.id}
                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] border bg-violet-500/10 text-violet-300 border-violet-500/25"
                                      >
                                        {p.title} (제외)
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>

                              <td className="py-2 px-1.5 sm:px-3 text-right align-top">
                                <div
                                  className={`font-semibold whitespace-nowrap ${
                                    row.totalFee > 0 ? 'text-rose-400' : 'text-slate-500'
                                  }`}
                                >
                                  {row.totalFee > 0 ? `-${formatCurrency(row.totalFee)}` : '-'}
                                </div>
                                {row.usimFee > 0 && row.planFee > 0 && (
                                  <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                                    요금 {formatCurrency(row.planFee)}
                                    <span className="block sm:inline">
                                      {' '}
                                      + 유심 {formatCurrency(row.usimFee)}
                                    </span>
                                  </div>
                                )}
                              </td>

                              <td className="py-2 px-2 sm:px-3 text-right align-top">
                                <div
                                  className={`font-bold whitespace-nowrap ${
                                    row.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {row.netProfit >= 0 ? '+' : ''}
                                  {formatCurrency(row.netProfit)}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-slate-700 bg-slate-900/90 text-[11px] sm:text-xs font-bold tabular-nums">
                          <td className="py-2.5 px-2 sm:px-3 text-slate-200 whitespace-nowrap">
                            합계
                          </td>
                          <td className="py-2.5 px-1.5 sm:px-3 text-right text-emerald-400 whitespace-nowrap">
                            +{formatCurrency(monthlyStats.totalPaybackAmount)}
                          </td>
                          <td className="py-2.5 px-1.5 sm:px-3 text-right text-rose-400 whitespace-nowrap">
                            -{formatCurrency(monthlyStats.totalFee)}
                          </td>
                          <td
                            className={`py-2.5 px-2 sm:px-3 text-right whitespace-nowrap ${
                              monthlyStats.totalNetProfit >= 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {monthlyStats.totalNetProfit >= 0 ? '+' : ''}
                            {formatCurrency(monthlyStats.totalNetProfit)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* 주의사항 및 메모 */}
              {detailLine.memo && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-300 mb-1">
                      주의사항 및 메모
                    </div>
                    <p
                      data-share-mask="###"
                      className="whitespace-pre-wrap text-slate-200 leading-relaxed"
                    >
                      {detailLine.memo}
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
                <div
                  className={`grid ${
                    detailLine.status !== '해지완료' && onStartNumberPort
                      ? 'grid-cols-3'
                      : 'grid-cols-2'
                  } sm:flex sm:flex-wrap items-center gap-2`}
                >
                  <button
                    type="button"
                    onClick={() => handleShareDetailModal(detailLine)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-slate-800 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    공유하기
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenCopy(detailLine)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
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
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors shrink-0 whitespace-nowrap"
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

      <MvnoLineModal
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
        sourceType="mvno"
        sourceLine={portSourceLine}
        onConfirm={(port) => {
          setPortSourceLine(null);
          onStartNumberPort?.(port);
        }}
      />

      <ShareModal
        isOpen={Boolean(shareState)}
        onClose={() => setShareState(null)}
        title={shareState?.title || '쌀먹(알뜰폰) 회선 이미지 공유'}
        fileName={shareState?.fileName || 'mvno-lines.png'}
        imageUrl={shareState?.imageUrl || null}
        imageBlob={shareState?.imageBlob || null}
        isGenerating={Boolean(shareState?.isGenerating)}
        errorMessage={shareState?.errorMessage || null}
      />
    </div>
  );
}
