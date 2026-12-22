import { useEffect, useRef, useState } from 'react';
import { Check, Download, Link2, Loader2, Share2, ShieldCheck } from 'lucide-react';
import { SHARE_SITE_TITLE, SHARE_SITE_URL } from '../utils/share';
import { Modal } from './common/Modal';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  fileName: string;
  imageUrl: string | null;
  imageBlob: Blob | null;
  isGenerating: boolean;
  errorMessage?: string | null;
}

export function ShareModal({
  isOpen,
  onClose,
  title,
  fileName,
  imageUrl,
  imageBlob,
  isGenerating,
  errorMessage,
}: ShareModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const canShareImage = (() => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
    if (!imageBlob) return typeof navigator.canShare === 'function';
    try {
      const file = new File([imageBlob], fileName, { type: 'image/png' });
      return navigator.canShare ? navigator.canShare({ files: [file] }) : false;
    } catch {
      return false;
    }
  })();

  const showFeedback = (message: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback(message);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 3000);
  };

  useEffect(() => {
    if (!isOpen) {
      setCopiedLink(false);
      setFeedback(null);
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const handleDownloadImage = () => {
    if (!imageUrl) return;
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      onClose();
    }, 100);
  };

  const copySiteLink = async (silent = false) => {
    try {
      await navigator.clipboard.writeText(SHARE_SITE_URL);
      setCopiedLink(true);
      if (!silent) {
        showFeedback('접속 주소가 클립보드에 복사되었습니다.');
      }
      window.setTimeout(() => setCopiedLink(false), 2000);
      return true;
    } catch {
      if (!silent) {
        showFeedback('복사에 실패했습니다.');
      }
      return false;
    }
  };

  const handleNativeImageShare = async () => {
    if (!imageBlob) return;
    try {
      const file = new File([imageBlob], fileName, { type: 'image/png' });
      const isAndroid =
        typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');

      // Android에서는 files와 함께 전달된 url이 무시되거나 title+text가 모두 입력창에 합쳐져 중복될 수 있으므로
      // title에는 서비스명, text에는 링크만 1회 전달합니다. iOS에서는 리치 링크 카드를 위해 title + url + files를 전달합니다.
      const payloadWithUrl: ShareData = isAndroid
        ? {
            title: SHARE_SITE_TITLE,
            text: SHARE_SITE_URL,
            files: [file],
          }
        : {
            title: SHARE_SITE_TITLE,
            url: SHARE_SITE_URL,
            files: [file],
          };

      if (navigator.canShare && navigator.canShare(payloadWithUrl)) {
        await navigator.share(payloadWithUrl);
        onClose();
        return;
      }

      const fallbackFilePayload: ShareData = {
        title: SHARE_SITE_TITLE,
        files: [file],
      };

      if (navigator.canShare && navigator.canShare(fallbackFilePayload)) {
        await navigator.share(fallbackFilePayload);
        onClose();
        return;
      }
      handleDownloadImage();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      handleDownloadImage();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle="현재 화면 UI에서 개인정보를 마스킹 처리한 PNG 이미지입니다."
      maxWidthClass="max-w-3xl"
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors shrink-0 whitespace-nowrap"
          >
            닫기
          </button>

          <div className="flex flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isGenerating || !imageUrl}
              onClick={handleDownloadImage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-slate-800 border border-slate-700 hover:bg-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              이미지 저장
            </button>

            {canShareImage && (
              <button
                type="button"
                disabled={isGenerating || !imageBlob}
                onClick={handleNativeImageShare}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                공유하기
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-3.5">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>개인정보 마스킹 완료:</strong> 전화번호는{' '}
            <code className="px-1 py-0.5 rounded bg-emerald-500/20 font-bold">010-12**-34**</code>{' '}
            형태로 일부가 가려지며, 명의자·개인/정책 메모는{' '}
            <code className="px-1 py-0.5 rounded bg-emerald-500/20 font-bold">***</code> 로
            처리됩니다.
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 max-h-[44dvh] sm:max-h-[52dvh] overflow-y-auto overscroll-contain flex items-center justify-center">
          {isGenerating ? (
            <div className="py-16 flex flex-col items-center gap-3 text-slate-400 text-xs sm:text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
              <span>개인정보 마스킹 화면 이미지를 생성하는 중...</span>
            </div>
          ) : errorMessage ? (
            <div className="py-10 text-center text-xs sm:text-sm text-rose-300">
              {errorMessage}
            </div>
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt={`${title} 미리보기`}
              className="w-full h-auto rounded-lg border border-slate-800 shadow-lg"
            />
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0 text-xs text-indigo-400 font-mono truncate">
            {SHARE_SITE_URL}
          </div>
          <button
            type="button"
            onClick={() => void copySiteLink(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 shrink-0 transition-colors"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                복사됨
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 text-indigo-400" />
                링크 복사
              </>
            )}
          </button>
        </div>

        {feedback && (
          <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
            {feedback}
          </div>
        )}
      </div>
    </Modal>
  );
}
