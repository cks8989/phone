import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { registerNavigationOverlay } from '../../utils/navigationHistory';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  fullScreen?: boolean;
  footer?: React.ReactNode;
  captureRef?: React.RefObject<HTMLDivElement | null>;
  historyId?: string;
  onReopen?: () => void;
  disableSwipeBack?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-2xl',
  fullScreen = false,
  footer,
  captureRef,
  historyId,
  onReopen,
  disableSwipeBack = false,
}: ModalProps) {
  const autoHistoryId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onReopenRef = useRef(onReopen);
  onReopenRef.current = onReopen;

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || disableSwipeBack) return;
    return registerNavigationOverlay({
      id: historyId || `modal:${autoHistoryId}`,
      close: () => onCloseRef.current(),
      reopen: onReopen ? () => onReopenRef.current?.() : undefined,
    });
  }, [isOpen, disableSwipeBack, historyId, autoHistoryId, Boolean(onReopen)]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 h-dvh flex items-center justify-center bg-black/75 backdrop-blur-xs ${
        fullScreen
          ? 'p-0'
          : 'px-1.5 sm:px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:py-3'
      }`}
    >
      <div
        ref={captureRef}
        className={`w-full bg-slate-900 flex flex-col overflow-hidden ${
          fullScreen
            ? 'h-full max-h-full rounded-none border-0'
            : `${maxWidthClass} rounded-2xl shadow-2xl border border-slate-800 max-h-full sm:max-h-[90dvh]`
        }`}
        role="dialog"
        aria-modal="true"
      >
        <div
          className={`shrink-0 flex items-start justify-between border-b border-slate-800 bg-slate-900/95 ${
            fullScreen
              ? 'px-2.5 sm:px-5 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]'
              : 'px-2.5 py-3 sm:px-3.5'
          }`}
        >
          <div className={fullScreen ? 'max-w-7xl w-full mx-auto flex items-start justify-between gap-3' : 'w-full flex items-start justify-between gap-3'}>
            <div>
              <h2 className="text-lg font-bold text-slate-100">{title}</h2>
              {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              data-share-hide="true"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors shrink-0"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div
          className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${
            fullScreen
              ? `px-2.5 sm:px-5 py-4 ${footer ? '' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]'}`
              : 'px-2.5 py-3 sm:px-3.5'
          }`}
        >
          <div className={fullScreen ? 'max-w-7xl mx-auto' : ''}>{children}</div>
        </div>
        {footer && (
          <div
            className={`shrink-0 border-t border-slate-800 bg-slate-900/95 ${
              fullScreen
                ? 'px-2.5 sm:px-5 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
                : 'px-2.5 py-2.5 sm:px-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3'
            }`}
          >
            <div className={fullScreen ? 'max-w-7xl mx-auto' : ''}>{footer}</div>
          </div>
        )}
      </div>
    </div>
  );
}
