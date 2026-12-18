import { useEffect, useState } from 'react';
import { Check, Copy, Share2, ShieldCheck } from 'lucide-react';
import { Modal } from './common/Modal';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  shareText: string;
}

export function ShareModal({ isOpen, onClose, title, shareText }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      setShareFeedback(null);
    }
  }, [isOpen]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setShareFeedback('마스킹된 공유 텍스트가 클립보드에 복사되었습니다.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API 차단 시 fallback
      try {
        const textarea = document.createElement('textarea');
        textarea.value = shareText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        setCopied(true);
        setShareFeedback('마스킹된 공유 텍스트가 클립보드에 복사되었습니다.');
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        setShareFeedback('복사에 실패했습니다. 본문을 직접 선택해 복사해 주세요.');
      }
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({
        title,
        text: shareText,
      });
      setShareFeedback('공유 시트가 열렸습니다.');
    } catch (err) {
      // 사용자가 공유 창을 닫은 경우(AbortError)는 오류로 표시하지 않음
      if (err instanceof Error && err.name === 'AbortError') return;
      await handleCopy();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle="공유 전 개인정보 마스킹(***) 내용을 확인할 수 있습니다."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>개인정보 자동 마스킹 적용됨:</strong> 전화번호, 명의자, 정책/주의/개인 메모 등
            식별 가능한 개인정보는 모두 <code className="px-1 py-0.5 rounded bg-emerald-500/20 font-bold">***</code>{' '}
            으로 가려집니다.
          </div>
        </div>

        <textarea
          readOnly
          value={shareText}
          rows={12}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-200 p-3.5 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
        />

        {shareFeedback && (
          <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
            {shareFeedback}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
          >
            닫기
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-slate-700 hover:bg-slate-600 transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                복사 완료
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                텍스트 복사
              </>
            )}
          </button>

          {canNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              공유하기
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
