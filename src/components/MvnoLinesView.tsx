import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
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
  calculateMvnoMetrics,
  formatCurrency,
  formatPaybackPeriodSummary,
  formatPayoutDayRule,
  getPaybackMonths,
  getPayoutDateLabelForMonth,
  summarizeMvnoPaybacks,
} from '../utils/calculations';
import { addYearMonths, getCurrentYearMonth } from '../utils/date';
import { captureMaskedElementToPng, maskPhoneLast4, maskPhoneNumber } from '../utils/share';
import {
  MVNO_SORT_OPTIONS,
  MvnoSortMode,
  buildMergedCustomOrder,
  reorderIdsRelativeToTarget,
  sortMvnoLines,
} from '../utils/sortOrder';
import { DDayBadge, StatusBadge } from './common/Badges';
import { Modal } from './common/Modal';
import { MonthlyPaybackPanel } from './MonthlyPaybackList';
import { MvnoLineModal } from './MvnoLineModal';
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
}: MvnoLinesViewProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth());
  const [profitMode, setProfitMode] = useState<ProfitViewMode>('cashflow');

  const [search, setSearch] = useState('');
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>('active');
  const [statusFilter, setStatusFilter] = useState<'전체' | MvnoLineStatus>('전체');
  const [paybackFilter, setPaybackFilter] = useState<'전체' | '미수령' | '수령완료'>('전체');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [detailLineId, setDetailLineId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<MvnoLine | null>(null);
  const [isCopyMode, setIsCopyMode] = useState(false);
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
      if (paybackFilter === '미수령' && summary.pendingPaybackAmount <= 0) return false;
      if (paybackFilter === '수령완료' && !summary.allReceived) return false;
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
  }, [lines, search, lifecycleFilter, statusFilter, paybackFilter, sortMode, customOrder]);

  const filteredNetProfitTotal = useMemo(
    () =>
      filteredLines.reduce(
        (sum, line) => sum + calculateMvnoMetrics(line).expectedNetProfit,
        0
      ),
    [filteredLines]
  );

  const detailLine = useMemo(
    () => (detailLineId ? lines.find((l) => l.id === detailLineId) ?? null : null),
    [lines, detailLineId]
  );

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

  const handleOpenEdit = (line: MvnoLine) => {
    setDetailLineId(null);
    setIsCopyMode(false);
    setEditingLine(line);
    setIsModalOpen(true);
  };

  const handleOpenCopy = (line: MvnoLine) => {
    setDetailLineId(null);
    setIsCopyMode(true);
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
    <div className="space-y-5">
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
            disabled={lines.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-sm font-semibold hover:bg-slate-700 transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
            title="개인정보를 ***로 가리고 현재 화면 이미지 공유"
          >
            <Share2 className="w-4 h-4 text-emerald-400" />
            공유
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

      <div ref={listCaptureRef} className="space-y-5">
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
        <section className="bg-slate-900 rounded-2xl border border-slate-800 shadow-sm p-5 space-y-4">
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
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
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-xs text-slate-400">
                  {selectedMonth} 당월 청구요금 ({cashflowSummary.billingUsageMonth} 사용분 ·{' '}
                  {cashflowSummary.activeFeeEntries.length}건)
                </div>
                <div className="mt-1 text-lg font-bold text-rose-400">
                  -{formatCurrency(cashflowSummary.monthlyFeeSum)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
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
                    {entry.isProrated && (
                      <span className="text-amber-300/90">
                        ({entry.usedDays}/{entry.daysInMonth}일 일할)
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xs text-slate-400">
                {selectedMonth} 가입 회선 총 페이백 ({cohortSummary.cohortLines.length}건)
              </div>
              <div className="mt-1 text-lg font-bold text-emerald-400">
                +{formatCurrency(cohortSummary.totalPayback)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xs text-slate-400">
                {selectedMonth} 가입 회선 총 납부 예정액
              </div>
              <div className="mt-1 text-lg font-bold text-rose-400">
                -{formatCurrency(cohortSummary.totalExpectedCost)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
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
      <div className="bg-slate-900 rounded-2xl p-4 border border-slate-800 shadow-sm space-y-3">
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
            <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
              {(
                [
                  { id: 'active', label: `유지중인 회선 (${activeLineCount})` },
                  { id: 'terminated', label: `해지한 회선 (${terminatedLineCount})` },
                  { id: 'all', label: `전체 (${lines.length})` },
                ] as { id: LifecycleFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLifecycleFilter(tab.id);
                    setStatusFilter('전체');
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    lifecycleFilter === tab.id
                      ? 'bg-emerald-500/20 text-emerald-300 shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={lifecycleFilter === 'terminated' ? '해지완료' : statusFilter}
              disabled={lifecycleFilter === 'terminated'}
              onChange={(e) => setStatusFilter(e.target.value as '전체' | MvnoLineStatus)}
              className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="전체">세부상태: 전체</option>
              <option value="유지중">유지중</option>
              <option value="지급대기">지급대기</option>
              <option value="지급완료">지급완료</option>
              {lifecycleFilter !== 'active' && <option value="해지완료">해지완료</option>}
            </select>

            <select
              value={paybackFilter}
              onChange={(e) =>
                setPaybackFilter(e.target.value as '전체' | '미수령' | '수령완료')
              }
              className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="전체">페이백: 전체</option>
              <option value="미수령">미수령 있음</option>
              <option value="수령완료">전체 수령완료</option>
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
          <span>
            조회 결과 <strong className="text-slate-100">{filteredLines.length}건</strong>
          </span>
          <span>
            조회 회선 예상 순수익 합계:{' '}
            <strong
              className={filteredNetProfitTotal >= 0 ? 'text-emerald-400' : 'text-rose-400'}
            >
              {filteredNetProfitTotal >= 0 ? '+' : ''}
              {formatCurrency(filteredNetProfitTotal)}
            </strong>
          </span>
        </div>
      </div>

      {/* 회선 요약 리스트 */}
      {filteredLines.length === 0 ? (
        <div className="bg-slate-900 rounded-2xl border border-dashed border-slate-700 p-10 text-center">
          <p className="text-sm text-slate-400">조건에 맞는 쌀먹 회선이 없습니다.</p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold hover:bg-emerald-500/25"
          >
            <Plus className="w-3.5 h-3.5" />새 쌀먹 회선 등록하기
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLines.map((line, index) => {
            const metrics = calculateMvnoMetrics(line);
            const paybackSummary = summarizeMvnoPaybacks(line);
            const isTerminated = line.status === '해지완료';
            const isProfit = metrics.expectedNetProfit >= 0;
            const isCustomMode = sortMode === 'custom';

            return (
              <article
                key={line.id}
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
                className={`bg-slate-900 rounded-2xl border shadow-sm p-4 sm:p-5 transition-all ${
                  isTerminated
                    ? 'border-slate-800/70 opacity-70'
                    : 'border-slate-800 hover:border-slate-700'
                } ${
                  dragOverId === line.id ? 'ring-2 ring-emerald-500/70 border-emerald-400' : ''
                } ${draggingId === line.id ? 'opacity-50' : ''} ${
                  isCustomMode ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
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
                      {line.eventCode && (
                        <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/25 text-xs font-mono font-medium">
                          #{line.eventCode}
                        </span>
                      )}
                      <span className="text-xs text-slate-400">가입일 {line.joinDate}</span>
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
                      <div className="text-[11px] text-slate-400 flex items-center lg:justify-end gap-1">
                        <Coins className="w-3 h-3 text-emerald-400" />
                        <span>예상 순수익</span>
                        <span className="text-slate-500">
                          (페이백 {formatCurrency(metrics.totalPaybackAmount)})
                        </span>
                      </div>
                      <div
                        className={`text-lg font-bold ${
                          isProfit ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isProfit ? '+' : ''}
                        {formatCurrency(metrics.expectedNetProfit)}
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
        const isTerminated = detailLine.status === '해지완료';
        const isProfit = metrics.expectedNetProfit >= 0;

        return (
          <Modal
            isOpen={Boolean(detailLine)}
            onClose={() => setDetailLineId(null)}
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
            <div className="space-y-5">
              {/* 상단 상태 & 요약 KPI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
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

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                    해지 가능일 ({detailLine.maintenanceMonths}개월 유지)
                  </div>
                  <DDayBadge date={detailLine.cancellableDate} muted={isTerminated} />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400 mb-1">
                    총 페이백 / 총 납부 예정액
                  </div>
                  <div className="text-sm font-bold text-emerald-300">
                    +{formatCurrency(metrics.totalPaybackAmount)}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    납부 예정 -{formatCurrency(metrics.totalExpectedCost)} (수령{' '}
                    {formatCurrency(metrics.receivedPaybackAmount)})
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-xl border ${
                    isProfit
                      ? 'bg-emerald-500/10 border-emerald-500/25'
                      : 'bg-rose-500/10 border-rose-500/25'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1 mb-1">
                    <Coins className="w-3.5 h-3.5 text-emerald-400" />
                    예상 순수익
                  </div>
                  <div
                    className={`text-xl font-bold ${
                      isProfit ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {isProfit ? '+' : ''}
                    {formatCurrency(metrics.expectedNetProfit)}
                  </div>
                </div>
              </div>

              {/* 페이백 수령 현황 헤더 & 일괄수령 */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                  {paybackSummary.items.map((item) => {
                    const months = getPaybackMonths(item, detailLine);
                    const receivedSet = new Set(item.receivedMonths || []);
                    const itemTotal = item.amount * months.length;
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 text-xs font-semibold">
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
                          <div className="text-sm font-bold text-emerald-400">
                            {months.length > 1
                              ? `${formatCurrency(item.amount)} × ${months.length}회 = ${formatCurrency(itemTotal)}`
                              : formatCurrency(itemTotal)}
                          </div>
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

              {/* 주의사항 및 메모 */}
              {detailLine.memo && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-300 mb-1">
                      주의사항 및 메모
                    </div>
                    <p
                      data-share-mask="***"
                      className="whitespace-pre-wrap text-slate-200 leading-relaxed"
                    >
                      {detailLine.memo}
                    </p>
                  </div>
                </div>
              )}

              {/* 모달 하단 액션 */}
              <div
                data-share-hide="true"
                className="flex items-start sm:items-center justify-between gap-2 pt-3 border-t border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => handleDeleteClick(detailLine)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 transition-colors shrink-0 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  삭제
                </button>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleShareDetailModal(detailLine)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-slate-800 border border-slate-700 hover:bg-slate-700 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    공유하기
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenCopy(detailLine)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    복사등록
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(detailLine)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors shrink-0 whitespace-nowrap"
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
          </Modal>
        );
      })()}

      <MvnoLineModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={onSave}
        initialLine={editingLine}
        isCopyMode={isCopyMode}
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
