import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Crown,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { MemberProfile } from '../types/line';
import { ADMIN_EMAIL } from '../services/storage';

interface AdminMembersViewProps {
  loadMembers: () => Promise<MemberProfile[]>;
  onMembersLoaded?: (members: MemberProfile[]) => void;
  pendingFeedbackCount?: number;
  onOpenFeedback?: () => void;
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

export function AdminMembersView({
  loadMembers,
  onMembersLoaded,
  pendingFeedbackCount = 0,
  onOpenFeedback,
}: AdminMembersViewProps) {
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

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
    fetchMembers();
  }, []);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        (m.email || '').toLowerCase().includes(q) ||
        (m.displayName || '').toLowerCase().includes(q) ||
        (m.uid || '').toLowerCase().includes(q)
    );
  }, [members, search]);

  const pinEnabledCount = useMemo(
    () => members.filter((m) => m.pinEnabled).length,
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            가입 회원 관리 (관리자 전용)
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
            onClick={fetchMembers}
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
          종단간 암호화되며 Firestore 보안 규칙상 관리자 계정도 타인의 회선 데이터에 접근할 수
          없습니다. 이 화면에서는 가입 계정 정보와 등록 건수 통계만 표시됩니다.
        </p>
      </div>

      {/* 요약 KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-400">전체 가입 회원</span>
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-100">{members.length}명</div>
          <p className="mt-1 text-xs text-slate-500">로그인 기록 기준 회원 수</p>
        </div>

        <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-400">6자리 PIN 암호화</span>
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-emerald-400">{pinEnabledCount}명</div>
          <p className="mt-1 text-xs text-slate-500">
            미설정 {Math.max(0, members.length - pinEnabledCount)}명
          </p>
        </div>

        <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-400">전체 등록 회선</span>
            <div className="p-2 rounded-xl bg-sky-500/15 text-sky-400">
              <Smartphone className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-100">
            {totalCarrierCount + totalMvnoCount}건
          </div>
          <p className="mt-1 text-xs text-slate-500">
            일반 {totalCarrierCount}건 · 쌀먹 {totalMvnoCount}건
          </p>
        </div>
      </div>

      {/* 검색 */}
      <div className="bg-slate-900 rounded-2xl p-4 border border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="이름, 이메일, UID 검색..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <span className="text-xs text-slate-400">
          조회 결과 <strong className="text-slate-100">{filteredMembers.length}명</strong>
        </span>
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
      ) : filteredMembers.length === 0 ? (
        <div className="bg-slate-900 rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">
          조건에 맞는 가입 회원이 없습니다.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredMembers.map((member) => {
            const isAdmin = member.email?.toLowerCase() === ADMIN_EMAIL;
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
                    </div>
                    <div className="text-xs text-slate-300 truncate">{member.email}</div>
                    <div className="text-[11px] text-slate-500 font-mono truncate">
                      UID: {member.uid}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-1.5 shrink-0 text-xs sm:border-l sm:border-slate-800 sm:pl-4">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300">
                      일반 <strong className="text-indigo-300">{member.carrierCount ?? 0}</strong>건
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300">
                      쌀먹 <strong className="text-emerald-300">{member.mvnoCount ?? 0}</strong>건
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-500" />
                    <span>최근 접속 {formatDateTime(member.lastLoginAt)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    최초 가입 {formatDateTime(member.firstLoginAt)}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
