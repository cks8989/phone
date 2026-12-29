import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Crown,
  Fingerprint,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { MemberProfile } from '../types/line';
import { ADMIN_EMAIL } from '../services/storage';

const PAGE_SIZE = 20;

type MemberSortMode = 'lastLoginDesc' | 'recentLineDesc' | 'totalLinesDesc' | 'firstLoginDesc';
type MemberFilterMode =
  | 'all'
  | 'withLines'
  | 'withdrawn'
  | 'totalLines'
  | 'biometric'
  | 'push';

const MEMBER_FILTER_LABELS: Record<MemberFilterMode, string> = {
  all: '전체',
  withLines: '회선 등록 회원',
  withdrawn: '탈퇴 회원',
  totalLines: '전체 등록 회선 보유 회원',
  biometric: '생체 인증 사용 회원',
  push: '푸시 알림 사용 회원',
};

const MEMBER_SORT_OPTIONS: { value: MemberSortMode; label: string }[] = [
  { value: 'lastLoginDesc', label: '최근 접속 최신순' },
  { value: 'recentLineDesc', label: '최근 회선 등록순' },
  { value: 'totalLinesDesc', label: '회선 개수 많은순' },
  { value: 'firstLoginDesc', label: '가입일자 최신순' },
];

interface AdminMembersViewProps {
  loadMembers: () => Promise<MemberProfile[]>;
  deleteMember: (uid: string) => Promise<void>;
  currentUserUid?: string;
  onMembersLoaded?: (members: MemberProfile[]) => void;
  pendingFeedbackCount?: number;
  onOpenFeedback?: () => void;
  onShowToast?: (message: string) => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function getTotalLines(member: MemberProfile): number {
  return (member.carrierCount || 0) + (member.mvnoCount || 0);
}

function getRecentLineRegisteredAt(member: MemberProfile): string {
  if (member.lastLineRegisteredAt !== undefined) {
    return member.lastLineRegisteredAt;
  }
  return member.lastLineUpdatedAt || '';
}

function getPageNumbers(currentPage: number, totalPages: number): number[] {
  const maxButtons = 5;
  if (totalPages <= maxButtons) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const half = Math.floor(maxButtons / 2);
  let start = Math.max(1, currentPage - half);
  let end = start + maxButtons - 1;
  if (end > totalPages) {
    end = totalPages;
    start = Math.max(1, end - maxButtons + 1);
  }
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export function AdminMembersView({
  loadMembers,
  deleteMember,
  currentUserUid,
  onMembersLoaded,
  pendingFeedbackCount = 0,
  onOpenFeedback,
  onShowToast,
}: AdminMembersViewProps) {
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<MemberFilterMode>('all');
  const [sortMode, setSortMode] = useState<MemberSortMode>('lastLoginDesc');
  const [currentPage, setCurrentPage] = useState(1);
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const fetchMembers = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await loadMembers();
      setMembers(list);
      onMembersLoaded?.(list);
    } catch (err) {
      console.error('Failed to load members:', err);
      setError(
        err instanceof Error
          ? err.message
          : '가입 회원 목록을 불러오는 데 실패했습니다. Firestore 보안 규칙을 확인하세요.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMembers();
  }, []);

  const handleToggleMemberFilter = (nextFilter: MemberFilterMode) => {
    setMemberFilter((prev) => {
      if (nextFilter === 'all') return 'all';
      return prev === nextFilter ? 'all' : nextFilter;
    });
    setCurrentPage(1);
  };

  const filteredAndSortedMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = members.filter((m) => {
      if (memberFilter === 'withdrawn' && !m.withdrawn) return false;
      if (
        (memberFilter === 'withLines' || memberFilter === 'totalLines') &&
        (m.withdrawn || getTotalLines(m) <= 0)
      ) {
        return false;
      }
      if (memberFilter === 'biometric' && (m.withdrawn || m.biometricEnabled !== true)) {
        return false;
      }
      if (
        memberFilter === 'push' &&
        (m.withdrawn || !(m.pushEnabled === true || (m.pushTokenCount ?? 0) > 0))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (m.email || '').toLowerCase().includes(q) ||
        (m.displayName || '').toLowerCase().includes(q) ||
        (m.uid || '').toLowerCase().includes(q)
      );
    });

    const byLastLoginDesc = (a: MemberProfile, b: MemberProfile) =>
      (b.lastLoginAt || '').localeCompare(a.lastLoginAt || '');

    const effectiveSortMode: MemberSortMode =
      memberFilter === 'totalLines' && sortMode === 'lastLoginDesc'
        ? 'totalLinesDesc'
        : sortMode;

    matched.sort((a, b) => {
      switch (effectiveSortMode) {
        case 'recentLineDesc': {
          const aHasLines = getTotalLines(a) > 0 ? 1 : 0;
          const bHasLines = getTotalLines(b) > 0 ? 1 : 0;
          if (bHasLines !== aHasLines) return bHasLines - aHasLines;
          const aTs = aHasLines ? getRecentLineRegisteredAt(a) : '';
          const bTs = bHasLines ? getRecentLineRegisteredAt(b) : '';
          return (
            bTs.localeCompare(aTs) ||
            getTotalLines(b) - getTotalLines(a) ||
            byLastLoginDesc(a, b)
          );
        }
        case 'totalLinesDesc':
          return getTotalLines(b) - getTotalLines(a) || byLastLoginDesc(a, b);
        case 'firstLoginDesc':
          return (b.firstLoginAt || '').localeCompare(a.firstLoginAt || '') || byLastLoginDesc(a, b);
        case 'lastLoginDesc':
        default:
          return byLastLoginDesc(a, b);
      }
    });

    return matched;
  }, [members, memberFilter, search, sortMode]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedMembers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage !== safePage) {
      setCurrentPage(safePage);
    }
  }, [currentPage, safePage]);

  const pagedMembers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAndSortedMembers.slice(start, start + PAGE_SIZE);
  }, [filteredAndSortedMembers, safePage]);

  const pageNumbers = useMemo(
    () => getPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  const withdrawnCount = useMemo(
    () => members.filter((m) => m.withdrawn).length,
    [members]
  );
  const activeMembersCount = members.length - withdrawnCount;
  const pinEnabledCount = useMemo(
    () => members.filter((m) => !m.withdrawn && m.pinEnabled).length,
    [members]
  );
  const membersWithLinesCount = useMemo(
    () => members.filter((m) => !m.withdrawn && getTotalLines(m) > 0).length,
    [members]
  );
  const biometricEnabledCount = useMemo(
    () => members.filter((m) => !m.withdrawn && m.biometricEnabled === true).length,
    [members]
  );
  const pushEnabledCount = useMemo(
    () =>
      members.filter(
        (m) => !m.withdrawn && (m.pushEnabled === true || (m.pushTokenCount ?? 0) > 0)
      ).length,
    [members]
  );
  const totalPushTokenCount = useMemo(
    () => members.reduce((sum, m) => sum + (!m.withdrawn ? m.pushTokenCount || 0 : 0), 0),
    [members]
  );
  const totalCarrierCount = useMemo(
    () => members.reduce((sum, m) => sum + (m.carrierCount || 0), 0),
    [members]
  );
  const totalMvnoCount = useMemo(
    () => members.reduce((sum, m) => sum + (m.mvnoCount || 0), 0),
    [members]
  );

  const handleDeleteMember = async (member: MemberProfile) => {
    const isAdminAccount = member.email?.toLowerCase() === ADMIN_EMAIL;
    if (isAdminAccount || member.uid === currentUserUid) {
      onShowToast?.('관리자 본인 계정은 삭제할 수 없습니다.');
      return;
    }

    const label = member.displayName
      ? `${member.displayName} (${member.email})`
      : member.email || member.uid;

    const confirmed = window.confirm(
      `[${label}] 회원을 삭제하시겠습니까?\n\n회선·PIN·문의내용 등 모든 앱 데이터가 삭제되며 복구할 수 없습니다.`
    );
    if (!confirmed) return;

    setDeletingUid(member.uid);
    setError('');
    try {
      await deleteMember(member.uid);
      const nextList = members.filter((m) => m.uid !== member.uid);
      setMembers(nextList);
      onMembersLoaded?.(nextList);
      onShowToast?.('회원의 모든 앱 데이터가 삭제되었습니다.');
    } catch (err) {
      console.error('Failed to delete member:', err);
      const msg =
        err instanceof Error ? err.message : '회원 삭제 중 오류가 발생했습니다.';
      setError(msg);
      onShowToast?.(msg);
    } finally {
      setDeletingUid(null);
    }
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    window.requestAnimationFrame(() => {
      listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const rangeStart = filteredAndSortedMembers.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredAndSortedMembers.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            가입 회원 관리
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            가입된 Google 계정 현황과 보안 PIN 적용 여부를 확인합니다.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 text-xs sm:text-sm font-semibold hover:bg-indigo-500/25 transition-colors"
            >
              <MessageSquarePlus className="w-4 h-4 text-indigo-400" />
              <span>제보·수정 요청</span>
              {pendingFeedbackCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[11px] leading-none bg-amber-500 text-slate-950 font-bold">
                  {pendingFeedbackCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchMembers()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs sm:text-sm font-semibold hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>
      </div>

      {/* 개인정보 보호 안내 */}
      <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-start gap-2.5 text-xs text-indigo-200">
        <Lock className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          각 회원의 회선 상세 정보(전화번호·요금·메모 등)는 본인의 6자리 PIN으로 브라우저에서
          암호화되어 관리자도 PIN 없이 내용을 확인할 수 없습니다. 관리자는 회원 삭제 시
          암호화된 문서 자체를 일괄 삭제합니다.
        </p>
      </div>

      {/* 요약 KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => handleToggleMemberFilter('all')}
          aria-pressed={memberFilter === 'all'}
          className={`text-left bg-slate-900 rounded-2xl p-4 sm:p-5 border shadow-sm transition-all cursor-pointer ${
            memberFilter === 'all'
              ? 'border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-500/5'
              : 'border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-400">전체 가입 회원</span>
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 shrink-0">
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-bold text-slate-100">
            {activeMembersCount}명
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-emerald-400/90">
            PIN 암호화 {pinEnabledCount}명 · 미설정{' '}
            {Math.max(0, activeMembersCount - pinEnabledCount)}명
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleToggleMemberFilter('withLines')}
          aria-pressed={memberFilter === 'withLines'}
          className={`text-left bg-slate-900 rounded-2xl p-4 sm:p-5 border shadow-sm transition-all cursor-pointer ${
            memberFilter === 'withLines'
              ? 'border-violet-500 ring-2 ring-violet-500/25 bg-violet-500/5'
              : 'border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-400">회선 등록 회원</span>
            <div className="p-2 rounded-xl bg-violet-500/15 text-violet-400 shrink-0">
              <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-bold text-violet-300">
            {membersWithLinesCount}명
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
            미등록 {Math.max(0, activeMembersCount - membersWithLinesCount)}명
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleToggleMemberFilter('withdrawn')}
          aria-pressed={memberFilter === 'withdrawn'}
          className={`text-left bg-slate-900 rounded-2xl p-4 sm:p-5 border shadow-sm transition-all cursor-pointer ${
            memberFilter === 'withdrawn'
              ? 'border-rose-500 ring-2 ring-rose-500/25 bg-rose-500/5'
              : 'border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-400">탈퇴 회원</span>
            <div className="p-2 rounded-xl bg-rose-500/15 text-rose-400 shrink-0">
              <UserX className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-bold text-rose-300">
            {withdrawnCount}명
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
            정상 회원 {activeMembersCount}명
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleToggleMemberFilter('totalLines')}
          aria-pressed={memberFilter === 'totalLines'}
          className={`text-left bg-slate-900 rounded-2xl p-4 sm:p-5 border shadow-sm transition-all cursor-pointer ${
            memberFilter === 'totalLines'
              ? 'border-sky-500 ring-2 ring-sky-500/25 bg-sky-500/5'
              : 'border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-400">전체 등록 회선</span>
            <div className="p-2 rounded-xl bg-sky-500/15 text-sky-400 shrink-0">
              <Smartphone className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-bold text-slate-100">
            {totalCarrierCount + totalMvnoCount}건
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
            일반 {totalCarrierCount}건 · 쌀먹 {totalMvnoCount}건
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleToggleMemberFilter('biometric')}
          aria-pressed={memberFilter === 'biometric'}
          className={`text-left bg-slate-900 rounded-2xl p-4 sm:p-5 border shadow-sm transition-all cursor-pointer ${
            memberFilter === 'biometric'
              ? 'border-teal-500 ring-2 ring-teal-500/25 bg-teal-500/5'
              : 'border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-400">생체 인증</span>
            <div className="p-2 rounded-xl bg-teal-500/15 text-teal-400 shrink-0">
              <Fingerprint className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-bold text-teal-300">
            {biometricEnabledCount}명
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
            미사용·미확인 {Math.max(0, activeMembersCount - biometricEnabledCount)}명
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleToggleMemberFilter('push')}
          aria-pressed={memberFilter === 'push'}
          className={`text-left bg-slate-900 rounded-2xl p-4 sm:p-5 border shadow-sm transition-all cursor-pointer ${
            memberFilter === 'push'
              ? 'border-cyan-500 ring-2 ring-cyan-500/25 bg-cyan-500/5'
              : 'border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-400">푸시 알림</span>
            <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 shrink-0">
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-bold text-cyan-300">
            {pushEnabledCount}명
          </div>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
            등록 기기 총 {totalPushTokenCount}대
          </p>
        </button>
      </div>

      {/* 검색 & 정렬 */}
      <div
        ref={listTopRef}
        className="scroll-mt-28 bg-slate-900 rounded-2xl p-4 border border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="이름, 이메일, UID 검색..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={sortMode}
            onChange={(e) => {
              setSortMode(e.target.value as MemberSortMode);
              setCurrentPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950 text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            aria-label="회원 목록 정렬 기준"
          >
            {MEMBER_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {memberFilter !== 'all' && (
            <button
              type="button"
              onClick={() => handleToggleMemberFilter('all')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25 transition-colors"
            >
              <span>필터: {MEMBER_FILTER_LABELS[memberFilter]}</span>
              <span aria-hidden="true">×</span>
            </button>
          )}
          <span className="text-xs text-slate-400">
            조회 결과 <strong className="text-slate-100">{filteredAndSortedMembers.length}명</strong>
            {filteredAndSortedMembers.length > 0 && (
              <span className="text-slate-500">
                {' '}
                · {rangeStart}~{rangeEnd} 표시 ({safePage}/{totalPages} 페이지)
              </span>
            )}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs sm:text-sm">
          {error}
        </div>
      )}

      {/* 회원 목록 */}
      {loading ? (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-10 text-center text-sm text-slate-500">
          회원 목록을 불러오는 중입니다...
        </div>
      ) : filteredAndSortedMembers.length === 0 ? (
        <div className="bg-slate-900 rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">
          조건에 맞는 가입 회원이 없습니다.
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            {pagedMembers.map((member) => {
              const isAdmin = member.email?.toLowerCase() === ADMIN_EMAIL;
              const canDelete = !isAdmin && member.uid !== currentUserUid;
              const isDeleting = deletingUid === member.uid;
              const totalCount = getTotalLines(member);
              const recentLineRegisteredAt = getRecentLineRegisteredAt(member);

              return (
                <article
                  key={member.uid}
                  className="bg-slate-900 rounded-2xl border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {member.photoURL ? (
                      <img
                        src={member.photoURL}
                        alt={member.displayName || member.email}
                        className="w-10 h-10 rounded-full border border-slate-700 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-sm font-bold shrink-0">
                        {(member.email || 'U')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-100 truncate">
                          {member.displayName || 'Google 사용자'}
                        </span>
                        {isAdmin && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            <Crown className="w-3 h-3" />
                            관리자
                          </span>
                        )}
                        {member.withdrawn ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                            <UserX className="w-3 h-3" />
                            탈퇴회원
                          </span>
                        ) : (
                          <>
                            {member.pinEnabled ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                <ShieldCheck className="w-3 h-3" />
                                PIN 암호화
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                <ShieldAlert className="w-3 h-3" />
                                PIN 미설정
                              </span>
                            )}
                            {member.biometricEnabled === true ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-teal-500/15 text-teal-300 border border-teal-500/30">
                                <Fingerprint className="w-3 h-3" />
                                생체인증
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-800/80 text-slate-400 border border-slate-700/80">
                                <Fingerprint className="w-3 h-3" />
                                {member.biometricEnabled === false ? '생체인증 미사용' : '생체인증 미확인'}
                              </span>
                            )}
                            {member.pushEnabled === true || (member.pushTokenCount ?? 0) > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                <Bell className="w-3 h-3" />
                                {(member.pushTokenCount ?? 0) > 0
                                  ? `푸시알림 (${member.pushTokenCount}대)`
                                  : '푸시알림'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-800/80 text-slate-400 border border-slate-700/80">
                                <BellOff className="w-3 h-3" />
                                푸시 미사용
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <div className="text-xs text-slate-300 truncate">{member.email}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        UID: {member.uid}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 sm:border-l sm:border-slate-800 sm:pl-4">
                    <div className="flex flex-col sm:items-end gap-1.5 text-xs">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300">
                          총 <strong className="text-slate-100">{totalCount}</strong>건
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300">
                          일반 <strong className="text-indigo-300">{member.carrierCount ?? 0}</strong>
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300">
                          쌀먹 <strong className="text-emerald-300">{member.mvnoCount ?? 0}</strong>
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-500" />
                        <span>최근 접속 {formatDateTime(member.lastLoginAt)}</span>
                      </div>
                      {totalCount > 0 && recentLineRegisteredAt && (
                        <div className="text-[11px] text-sky-400/90">
                          최근 회선등록 {formatDateTime(recentLineRegisteredAt)}
                        </div>
                      )}
                      {member.withdrawn && member.withdrawnAt && (
                        <div className="text-[11px] text-rose-300/90 font-medium">
                          탈퇴일시 {formatDateTime(member.withdrawnAt)}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500">
                        최초 가입 {formatDateTime(member.firstLoginAt)}
                      </div>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDeleteMember(member)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-300 bg-rose-500/15 border border-rose-500/25 hover:bg-rose-500/25 disabled:opacity-50 transition-colors shrink-0"
                        title="회원의 모든 앱 데이터 삭제"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isDeleting ? '삭제중' : '삭제'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* 20명 단위 페이징 바 */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 rounded-2xl border border-slate-800 px-4 py-3">
              <span className="text-xs text-slate-400">
                페이지당 {PAGE_SIZE}명 · 총 <strong className="text-slate-100">{totalPages}</strong>페이지
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => handlePageChange(1)}
                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  aria-label="첫 페이지"
                  title="첫 페이지"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => handlePageChange(safePage - 1)}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  이전
                </button>

                {pageNumbers.map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => handlePageChange(pageNum)}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold border transition-colors ${
                      pageNum === safePage
                        ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => handlePageChange(safePage + 1)}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                >
                  다음
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => handlePageChange(totalPages)}
                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  aria-label="마지막 페이지"
                  title="마지막 페이지"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
