import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Bell,
  Bug,
  CalendarClock,
  CheckCheck,
  MessageSquare,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { registerNavigationOverlay } from '../utils/navigationHistory';

export interface AppNotificationItem {
  key: string;
  reportId?: string;
  contentType?: 'notice' | 'guide';
  lineType?: 'carrier' | 'mvno';
  lineId?: string;
  scheduleDate?: string;
  alertTime?: string;
  category:
    | 'new_report'
    | 'admin_reply'
    | 'info_content'
    | 'schedule_alert'
    | 'push_alert'
    | 'push_reset';
  badgeLabel: string;
  title: string;
  content: string;
  authorLabel?: string;
  timestamp: string;
  isRead: boolean;
}

function formatNotificationTime(iso?: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16);

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const full = `${y}-${m}-${d} ${hh}:${mm}`;

  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return `${full} · 방금 전`;
  if (diffMs < 3_600_000) return `${full} · ${Math.floor(diffMs / 60_000)}분 전`;
  if (diffMs < 86_400_000) return `${full} · ${Math.floor(diffMs / 3_600_000)}시간 전`;
  return full;
}

interface NotificationBellButtonProps {
  unreadCount: number;
  isOpen: boolean;
  onClick: () => void;
  className?: string;
}

export function NotificationBellButton({
  unreadCount,
  isOpen,
  onClick,
  className = '',
}: NotificationBellButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border transition-colors shrink-0 ${
        isOpen
          ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
          : 'bg-slate-800/80 border-slate-700/80 text-slate-200 hover:bg-slate-800'
      } ${className}`}
      aria-label={`알림 (${unreadCount}건)`}
      aria-expanded={isOpen}
      title="알림"
    >
      <Bell className="w-4 h-4 shrink-0" />
      <span
        className={`min-w-[18px] h-[18px] px-1.5 rounded-full text-[11px] font-bold leading-[18px] text-center ${
          unreadCount > 0
            ? 'bg-rose-500 text-white shadow-sm'
            : 'bg-slate-900 text-slate-400 border border-slate-700/80'
        }`}
      >
        {unreadCount > 99 ? '99+' : unreadCount}
      </span>
    </button>
  );
}

interface NotificationPanelProps {
  isOpen: boolean;
  suspendEscape?: boolean;
  notifications: AppNotificationItem[];
  unreadCount: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onClose: () => void;
  onReopen?: () => void;
  onSelectNotification: (item: AppNotificationItem) => void;
  onMarkAllRead: () => void;
}

export function NotificationPanel({
  isOpen,
  suspendEscape = false,
  notifications,
  unreadCount,
  soundEnabled,
  onToggleSound,
  onClose,
  onReopen,
  onSelectNotification,
  onMarkAllRead,
}: NotificationPanelProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onReopenRef = useRef(onReopen);
  onReopenRef.current = onReopen;

  useEffect(() => {
    if (!isOpen || suspendEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, suspendEscape]);

  useEffect(() => {
    if (!isOpen) return;
    return registerNavigationOverlay({
      id: 'notifications-panel',
      close: () => onCloseRef.current(),
      reopen: onReopen ? () => onReopenRef.current?.() : undefined,
    });
  }, [isOpen, Boolean(onReopen)]);

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/40 lg:bg-black/20"
        onClick={onClose}
      />
      <section
        className="fixed top-[calc(3.5rem+env(safe-area-inset-top))] left-3 right-3 sm:left-auto sm:w-96 lg:top-16 lg:left-4 lg:right-auto z-50 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75dvh]"
        role="dialog"
        aria-label="알림 목록"
      >
        <div className="px-2.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/95 shrink-0">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-100">알림</h3>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                미확인 {unreadCount}건
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/15 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                모두 읽음
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              aria-label="알림 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-2.5 py-1.5 border-b border-slate-800/80 bg-slate-950/40 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
              soundEnabled
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            {soundEnabled ? '알림 소리 켜짐' : '알림 소리 꺼짐'}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
              도착한 알림이 없습니다.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {notifications.map((item) => {
                const isBug = item.badgeLabel === '버그 제보';
                const isReply = item.category === 'admin_reply';
                const isSchedule = item.category === 'schedule_alert';
                const isPush = item.category === 'push_alert';
                const isPushReset = item.category === 'push_reset';
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => onSelectNotification(item)}
                      className={`w-full text-left px-2.5 py-2.5 transition-colors flex items-start gap-2.5 ${
                        item.isRead
                          ? 'bg-slate-900/40 hover:bg-slate-800/50 opacity-75'
                          : isPushReset
                            ? 'bg-amber-500/10 hover:bg-amber-500/20'
                            : isSchedule
                              ? 'bg-emerald-500/5 hover:bg-emerald-500/15'
                              : isPush
                                ? 'bg-sky-500/5 hover:bg-sky-500/15'
                                : 'bg-indigo-500/5 hover:bg-indigo-500/15'
                      }`}
                    >
                      <span
                        className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                          item.isRead
                            ? 'bg-slate-700'
                            : isPushReset
                              ? 'bg-amber-400'
                              : isSchedule
                                ? 'bg-emerald-400'
                                : isPush
                                  ? 'bg-sky-400'
                                  : 'bg-rose-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              isPushReset
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : isSchedule
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : isPush
                                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                    : isReply
                                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                      : isBug
                                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                        : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                            }`}
                          >
                            {isPushReset ? (
                              <AlertTriangle className="w-2.5 h-2.5" />
                            ) : isSchedule ? (
                              <CalendarClock className="w-2.5 h-2.5" />
                            ) : isPush ? (
                              <Bell className="w-2.5 h-2.5" />
                            ) : isReply ? (
                              <MessageSquare className="w-2.5 h-2.5" />
                            ) : isBug ? (
                              <Bug className="w-2.5 h-2.5" />
                            ) : (
                              <Sparkles className="w-2.5 h-2.5" />
                            )}
                            {item.badgeLabel}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono truncate">
                            {formatNotificationTime(item.timestamp)}
                          </span>
                        </div>

                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {item.title}
                        </div>

                        <p className="text-[11px] text-slate-300 line-clamp-2 leading-relaxed break-words">
                          {item.content}
                        </p>

                        {item.authorLabel && (
                          <div className="text-[10px] text-slate-500 truncate">
                            작성자: {item.authorLabel}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
