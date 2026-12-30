import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bug,
  CheckCircle2,
  Clock,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FeedbackReport, FeedbackStatus, FeedbackType } from '../types/line';

interface FeedbackViewProps {
  onBack: () => void;
  isAdmin: boolean;
  focusReportId?: string | null;
  loadReports: () => Promise<FeedbackReport[]>;
  createReport: (input: {
    type: FeedbackType;
    title: string;
    content: string;
    sendPush?: boolean;
  }) => Promise<FeedbackReport>;
  replyReport: (
    id: string,
    status: FeedbackStatus,
    adminReply: string,
    options?: {
      sendPush?: boolean;
      targetUid?: string;
      reportTitle?: string;
    }
  ) => Promise<void>;
  deleteReport: (id: string) => Promise<void>;
  onPendingCountChange?: (count: number) => void;
  onShowToast?: (msg: string) => void;
}

const FEEDBACK_TYPES: FeedbackType[] = ['버그 제보', '수정 요청'];
const FEEDBACK_STATUSES: FeedbackStatus[] = ['접수대기', '확인중', '처리완료'];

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

function StatusPill({ status }: { status: FeedbackStatus }) {
  const styles: Record<FeedbackStatus, string> = {
    접수대기: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    확인중: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    처리완료: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${styles[status]}`}
    >
      {status === '처리완료' ? (
        <CheckCircle2 className="w-3 h-3" />
      ) : (
        <Clock className="w-3 h-3" />
      )}
      {status}
    </span>
  );
}

function TypePill({ type }: { type: FeedbackType }) {
  const isBug = type === '버그 제보';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
        isBug
          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
      }`}
    >
      {isBug ? <Bug className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
      {type}
    </span>
  );
}

const inputClass =
  'w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function FeedbackView({
  onBack,
  isAdmin,
  focusReportId,
  loadReports,
  createReport,
  replyReport,
  deleteReport,
  onPendingCountChange,
  onShowToast,
}: FeedbackViewProps) {
  const [adminTab, setAdminTab] = useState<'manage' | 'compose'>('manage');
  const [reports, setReports] = useState<FeedbackReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  // 작성 폼 상태
  const [type, setType] = useState<FeedbackType>('버그 제보');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [sendPushOnCreate, setSendPushOnCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // 관리자 필터 & 답변 초안
  const [statusFilter, setStatusFilter] = useState<'전체' | FeedbackStatus>('전체');
  const [replyDrafts, setReplyDrafts] = useState<
    Record<string, { status: FeedbackStatus; reply: string; sendPush?: boolean }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchList = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await loadReports();
      setReports(list);
      const nextDrafts: Record<
        string,
        { status: FeedbackStatus; reply: string; sendPush?: boolean }
      > = {};
      for (const item of list) {
        nextDrafts[item.id] = {
          status: item.status,
          reply: item.adminReply || '',
          sendPush: false,
        };
      }
      setReplyDrafts(nextDrafts);
      if (isAdmin) {
        onPendingCountChange?.(list.filter((r) => r.status === '접수대기').length);
      }
    } catch (err) {
      console.error('Failed to load feedback reports:', err);
      setLoadError(
        err instanceof Error
          ? err.message
          : '제보 내역을 불러오지 못했습니다. Firestore 보안 규칙을 확인하세요.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setFormError('');
    setAdminTab(isAdmin ? 'manage' : 'compose');
    if (focusReportId) {
      setStatusFilter('전체');
    }
    fetchList();
  }, [isAdmin, focusReportId]);

  useEffect(() => {
    if (loading || !focusReportId) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`feedback-report-${focusReportId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [loading, focusReportId, reports.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!title.trim()) {
      setFormError('제목을 입력해 주세요.');
      return;
    }
    if (!content.trim()) {
      setFormError('상세 내용을 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      await createReport({
        type,
        title,
        content,
        sendPush: isAdmin ? sendPushOnCreate : true,
      });
      setTitle('');
      setContent('');
      setSendPushOnCreate(false);
      onShowToast?.(
        !isAdmin
          ? '버그 제보 / 수정 요청이 접수되었으며 관리자에게 알림을 전송했습니다.'
          : sendPushOnCreate
            ? '등록하고 푸시 알림을 발송 대기열에 추가했습니다.'
            : '버그 제보 / 수정 요청이 접수되었습니다.'
      );
      await fetchList();
      if (isAdmin) {
        setAdminTab('manage');
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : '등록 중 오류가 발생했습니다.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveReply = async (report: FeedbackReport) => {
    const draft = replyDrafts[report.id] || {
      status: report.status,
      reply: report.adminReply || '',
      sendPush: false,
    };
    setSavingId(report.id);
    try {
      await replyReport(report.id, draft.status, draft.reply, {
        sendPush: Boolean(draft.sendPush),
        targetUid: report.uid,
        reportTitle: report.title,
      });
      onShowToast?.(
        draft.sendPush
          ? '관리자 답변을 저장하고 작성자에게 푸시 알림을 발송 대기열에 등록했습니다.'
          : '관리자 답변 및 상태가 저장되었습니다.'
      );
      await fetchList();
    } catch (err) {
      onShowToast?.(
        err instanceof Error ? err.message : '답변 저장 중 오류가 발생했습니다.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (report: FeedbackReport) => {
    if (!window.confirm(`"${report.title}" 내역을 삭제하시겠습니까?`)) return;
    try {
      await deleteReport(report.id);
      onShowToast?.('삭제되었습니다.');
      await fetchList();
    } catch (err) {
      onShowToast?.(
        err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.'
      );
    }
  };

  const filteredReports = useMemo(() => {
    if (statusFilter === '전체') return reports;
    return reports.filter((r) => r.status === statusFilter);
  }, [reports, statusFilter]);

  const pendingCount = useMemo(
    () => reports.filter((r) => r.status === '접수대기').length,
    [reports]
  );
  const inProgressCount = useMemo(
    () => reports.filter((r) => r.status === '확인중').length,
    [reports]
  );
  const doneCount = useMemo(
    () => reports.filter((r) => r.status === '처리완료').length,
    [reports]
  );

  return (
    <div className="w-full space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-100"
      >
        <ArrowLeft className="h-4 w-4" />
        돌아가기
      </button>
      <section className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/15 to-slate-900 px-2.5 py-3.5 sm:p-5">
        <h2 className="text-xl font-bold text-slate-100">
          {isAdmin ? '버그 제보 · 수정 요청 관리' : '버그 제보 및 수정 요청'}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-400">
          {isAdmin
            ? '사용자가 남긴 버그 제보 및 기능 수정 요청을 확인하고 답변합니다.'
            : '불편한 점이나 추가·수정을 원하는 기능을 남기시면 관리자가 확인 후 답변드립니다.'}
        </p>
      </section>
      <div className="space-y-3.5">
        {isAdmin && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
              <button
                type="button"
                onClick={() => setAdminTab('manage')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  adminTab === 'manage'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                전체 제보·요청 ({reports.length})
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('compose')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  adminTab === 'compose'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                새 제보 작성
              </button>
            </div>

            <button
              type="button"
              onClick={fetchList}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              새로고침
            </button>
          </div>
        )}

        {/* 작성 폼 (일반 사용자 항상 표시, 관리자 '새 제보 작성' 탭에서 표시) */}
        {(!isAdmin || adminTab === 'compose') && (
          <form
            onSubmit={handleSubmit}
            className="px-2.5 py-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300 uppercase tracking-wider">
              <MessageSquarePlus className="w-4 h-4 text-indigo-400" />
              새 버그 제보 / 수정 요청 등록
            </div>

            {formError && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {FEEDBACK_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-medium border transition-colors inline-flex items-center justify-center gap-1.5 ${
                    type === t
                      ? t === '버그 제보'
                        ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                        : 'bg-sky-500/20 text-sky-200 border-sky-500/40'
                      : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {t === '버그 제보' ? (
                    <Bug className="w-3.5 h-3.5" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {t}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">제목 *</label>
              <input
                type="text"
                placeholder="예: 모바일에서 달력 선택이 잘 안돼요 / OO 기능 추가 요청"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">상세 내용 *</label>
              <textarea
                rows={3}
                placeholder="발생한 상황이나 원하시는 수정 내용을 구체적으로 적어 주세요."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={2000}
                className={`${inputClass} resize-y`}
              />
            </div>

            {isAdmin ? (
              <label className="flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendPushOnCreate}
                  onChange={(e) => setSendPushOnCreate(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-sky-500"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                    <Bell className="w-3.5 h-3.5" />
                    푸시 알림 발송
                  </span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">
                    체크 시 푸시 알림을 켠 모든 회원에게 알림을 보냅니다.
                  </span>
                </span>
              </label>
            ) : (
              <p className="text-[11px] text-sky-300/90 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 shrink-0" />
                등록 시 관리자에게 푸시 알림이 자동으로 발송됩니다.
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? '등록 중...' : '제보 등록'}
              </button>
            </div>
          </form>
        )}

        {/* 내역 목록 (일반 사용자: 본인 내역 + 관리자 답변, 관리자: 전체 회원 내역 + 답변 작성) */}
        {(!isAdmin || adminTab === 'manage') && (
          <div className="space-y-3">
            {isAdmin ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      { id: '전체', label: `전체 (${reports.length})` },
                      { id: '접수대기', label: `접수대기 (${pendingCount})` },
                      { id: '확인중', label: `확인중 (${inProgressCount})` },
                      { id: '처리완료', label: `처리완료 (${doneCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-lg font-medium border transition-colors ${
                        statusFilter === tab.id
                          ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/35'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  내가 등록한 내역 ({reports.length}건)
                </h3>
                <button
                  type="button"
                  onClick={fetchList}
                  disabled={loading}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  새로고침
                </button>
              </div>
            )}

            {loadError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                {loadError}
              </div>
            )}

            {loading ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                목록을 불러오는 중입니다...
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="p-8 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-center text-xs sm:text-sm text-slate-500">
                {isAdmin
                  ? '조건에 해당하는 제보·수정 요청이 없습니다.'
                  : '아직 등록한 버그 제보나 수정 요청이 없습니다.'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReports.map((report) => {
                  const draft = replyDrafts[report.id] || {
                    status: report.status,
                    reply: report.adminReply || '',
                  };
                  return (
                    <article
                      id={`feedback-report-${report.id}`}
                      key={report.id}
                      className={`px-2.5 py-3 rounded-xl bg-slate-950/75 border space-y-2.5 transition-all ${
                        focusReportId === report.id
                          ? 'border-indigo-400 ring-2 ring-indigo-500/40'
                          : 'border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <TypePill type={report.type} />
                            <StatusPill status={report.status} />
                            <span className="text-[11px] text-slate-500 font-mono">
                              {formatDateTime(report.createdAt)}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-100 break-words">
                            {report.title}
                          </h4>
                          {isAdmin && (
                            <p className="text-[11px] text-slate-400">
                              작성자: {report.displayName || '사용자'} ({report.email})
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDelete(report)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 transition-colors shrink-0"
                          title="삭제"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-300 whitespace-pre-wrap leading-relaxed bg-slate-900/70 rounded-lg p-3 border border-slate-800/80">
                        {report.content}
                      </p>

                      {isAdmin ? (
                        <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-indigo-300 inline-flex items-center gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5" />
                              관리자 확인 및 답변
                            </span>
                            <select
                              value={draft.status}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [report.id]: {
                                    ...draft,
                                    status: e.target.value as FeedbackStatus,
                                  },
                                }))
                              }
                              className="rounded-lg border border-slate-700 bg-slate-900 text-slate-100 px-2.5 py-1 text-xs"
                            >
                              {FEEDBACK_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  상태: {st}
                                </option>
                              ))}
                            </select>
                          </div>

                          <textarea
                            rows={2}
                            placeholder="사용자에게 전달할 답변을 입력하세요..."
                            value={draft.reply}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [report.id]: {
                                  ...draft,
                                  reply: e.target.value,
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                          />

                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-3 flex-wrap">
                              <label className="inline-flex items-center gap-1.5 text-xs text-sky-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(draft.sendPush)}
                                  onChange={(e) =>
                                    setReplyDrafts((prev) => ({
                                      ...prev,
                                      [report.id]: {
                                        ...draft,
                                        sendPush: e.target.checked,
                                      },
                                    }))
                                  }
                                  className="h-3.5 w-3.5 accent-sky-500"
                                />
                                작성자에게 푸시 알림 발송
                              </label>
                              <span className="text-[11px] text-slate-500">
                                {report.repliedAt
                                  ? `최근 답변: ${formatDateTime(report.repliedAt)}`
                                  : '아직 답변 없음'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSaveReply(report)}
                              disabled={savingId === report.id}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
                            >
                              <Send className="w-3 h-3" />
                              {savingId === report.id ? '저장 중...' : '답변 저장'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        report.adminReply && (
                          <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-indigo-300 inline-flex items-center gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5" />
                                관리자 답변
                              </span>
                              {report.repliedAt && (
                                <span className="text-[11px] text-slate-400 font-mono">
                                  {formatDateTime(report.repliedAt)}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                              {report.adminReply}
                            </p>
                          </div>
                        )
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
