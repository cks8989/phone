import { useEffect, useRef, useState } from 'react';
import { Bell, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { InfoContentDraft, InfoContentItem, InfoContentType } from '../types/infoContent';
import { Modal } from './common/Modal';

interface InfoContentModalProps {
  isOpen: boolean;
  initialType: InfoContentType;
  items: InfoContentItem[];
  onClose: () => void;
  onReopen?: () => void;
  onSave: (draft: InfoContentDraft, existing?: InfoContentItem) => Promise<InfoContentItem>;
  onDelete: (item: InfoContentItem) => Promise<void>;
  onShowToast: (message: string) => void;
}

const emptyDraft = (type: InfoContentType): InfoContentDraft => ({
  type,
  category: type === 'notice' ? '공지사항' : '이용가이드',
  title: '',
  content: '',
  notifyUsers: false,
  sendPush: false,
});

export function InfoContentModal({
  isOpen,
  initialType,
  items,
  onClose,
  onReopen,
  onSave,
  onDelete,
  onShowToast,
}: InfoContentModalProps) {
  const [activeType, setActiveType] = useState<InfoContentType>(initialType);
  const [editing, setEditing] = useState<InfoContentItem>();
  const [draft, setDraft] = useState<InfoContentDraft>(() => emptyDraft(initialType));
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveType(initialType);
    setEditing(undefined);
    setDraft(emptyDraft(initialType));
  }, [isOpen, initialType]);

  const switchType = (type: InfoContentType) => {
    setActiveType(type);
    setEditing(undefined);
    setDraft(emptyDraft(type));
  };

  const startEdit = (item: InfoContentItem) => {
    setEditing(item);
    setDraft({
      type: item.type,
      category: item.category || (item.type === 'notice' ? '공지사항' : '이용가이드'),
      title: item.title,
      content: item.content,
      notifyUsers: false,
      sendPush: false,
    });
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleSave = async () => {
    if (!draft.category.trim() || !draft.title.trim() || !draft.content.trim()) {
      onShowToast('말머리, 제목, 내용을 모두 입력해 주세요.');
      return;
    }
    setSaving(true);
    try {
      await onSave(draft, editing);
      setEditing(undefined);
      setDraft(emptyDraft(activeType));
      onShowToast(
        draft.sendPush
          ? '저장하고 푸시 알림을 발송 대기열에 등록했습니다.'
          : draft.notifyUsers
            ? '저장하고 사용자 알림을 전송했습니다.'
            : editing
              ? '수정했습니다.'
              : '등록했습니다.'
      );
      onClose();
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: InfoContentItem) => {
    if (!window.confirm(`"${item.title}" 항목을 삭제할까요?`)) return;
    try {
      await onDelete(item);
      if (editing?.id === item.id) {
        setEditing(undefined);
        setDraft(emptyDraft(activeType));
      }
      onShowToast('삭제했습니다.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : '삭제 중 오류가 발생했습니다.');
    }
  };

  const visibleItems = items.filter((item) => item.type === activeType);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      historyId={`info-content-modal:${activeType}`}
      onReopen={onReopen}
      title="공지사항 · 이용가이드 관리"
      subtitle="작성한 항목은 즉시 서비스에 반영됩니다."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950/60 p-1">
          {(
            [
              ['notice', '공지사항'],
              ['guide', '이용가이드'],
            ] as const
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => switchType(type)}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                activeType === type
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <section
          ref={formRef}
          className="scroll-mt-4 space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/40 px-2.5 py-3 sm:p-3.5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            {editing ? <Pencil className="h-4 w-4 text-indigo-400" /> : <Plus className="h-4 w-4 text-indigo-400" />}
            {editing ? '항목 수정' : '새 항목 작성'}
          </div>
          <div>
            <label htmlFor="info-content-category" className="text-xs font-medium text-slate-400">
              말머리
            </label>
            <input
              id="info-content-category"
              value={draft.category}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, category: event.target.value }))
              }
              maxLength={20}
              placeholder="예: 공지사항, 업데이트, 이벤트, 점검"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="info-content-title" className="text-xs font-medium text-slate-400">
              제목
            </label>
            <input
              id="info-content-title"
              value={draft.title}
              onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
              maxLength={80}
              placeholder="사용자에게 표시할 제목"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="info-content-body" className="text-xs font-medium text-slate-400">
              내용
            </label>
            <textarea
              id="info-content-body"
              value={draft.content}
              onChange={(event) => setDraft((prev) => ({ ...prev, content: event.target.value }))}
              rows={6}
              maxLength={4000}
              placeholder="페이지에 표시할 안내 내용을 입력하세요."
              className="mt-1.5 w-full resize-y rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm leading-6 text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>
          <label className="flex items-start gap-2.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3 py-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.notifyUsers}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, notifyUsers: event.target.checked }))
              }
              className="mt-0.5 h-4 w-4 accent-indigo-500"
            />
            <span>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                <Bell className="h-3.5 w-3.5" />
                모든 로그인 사용자에게 앱 내 알림 전송
              </span>
              <span className="mt-0.5 block text-[11px] leading-4 text-slate-400">
                저장 즉시 각 사용자의 앱 내 알림 아이콘과 알림 목록에 표시됩니다.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-3 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.sendPush)}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, sendPush: event.target.checked }))
              }
              className="mt-0.5 h-4 w-4 accent-sky-500"
            />
            <span>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                <Bell className="h-3.5 w-3.5" />
                푸시 알림 발송
              </span>
              <span className="mt-0.5 block text-[11px] leading-4 text-slate-400">
                체크되어 있으면 푸시 알림을 켠 모든 회원의 기기로 푸시 알림을 발송합니다.
              </span>
            </span>
          </label>
          <div className="flex justify-end gap-2">
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(undefined);
                  setDraft(emptyDraft(activeType));
                }}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-400 hover:bg-slate-800"
              >
                작성 취소
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? '저장 중...' : editing ? '수정 저장' : '등록하기'}
            </button>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            등록된 항목 ({visibleItems.length})
          </h3>
          {visibleItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-500">
              아직 직접 등록한 항목이 없습니다. 기본 안내가 유지됩니다.
            </div>
          ) : (
            <ul className="space-y-2">
              {visibleItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900 px-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-100">{item.title}</div>
                    <div className="mt-1 text-[10px] font-semibold text-indigo-300">
                      {item.category || (item.type === 'notice' ? '공지사항' : '이용가이드')}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-400">
                      {item.content}
                    </p>
                    <div className="mt-1.5 text-[10px] text-slate-500">
                      {item.notifyUsers && item.notificationAt
                        ? '알림 전송됨 · '
                        : ''}
                      {new Date(item.updatedAt).toLocaleString('ko-KR')}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2.5 py-2 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/20"
                      aria-label={`${item.title} 수정`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      수정
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-2 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                      aria-label={`${item.title} 삭제`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      삭제
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
