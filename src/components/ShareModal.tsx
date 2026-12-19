import { useEffect, useState } from 'react';
import { Check, Copy, Download, Link2, Loader2, Share2, ShieldCheck } from 'lucide-react';
import { SHARE_SITE_TEXT, SHARE_SITE_URL } from '../utils/share';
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
  const [copied, setCopied] = useState(false);
  const [copiedLinkText, setCopiedLinkText] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canCopyImage =
    typeof navigator !== 'undefined' &&
    typeof ClipboardItem !== 'undefined' &&
    Boolean(navigator.clipboard?.write);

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

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      setCopiedLinkText(false);
      setFeedback(null);
    }
  }, [isOpen]);

  const handleCopyImage = async () => {
    if (!imageBlob || !canCopyImage) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': imageBlob })]);
      setCopied(true);
      setFeedback('마스킹된 이미지가 클립보드에 복사되었습니다.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback('이 브라우저에서는 이미지 복사가 제한됩니다. 이미지 저장 또는 공유하기를 이용해 주세요.');
    }
  };

  const handleDownloadImage = () => {
    if (!imageUrl) return;
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setFeedback('PNG 이미지 저장을 시작했습니다.');
  };

  const copyPromoTextAndLink = async (silent = false) => {
    const combined = `${SHARE_SITE_TEXT}\n${SHARE_SITE_URL}`;
    try {
      await navigator.clipboard.writeText(combined);
      setCopiedLinkText(true);
      if (!silent) {
        setFeedback('접속 주소와 안내 문구가 클립보드에 복사되었습니다.');
      }
      window.setTimeout(() => setCopiedLinkText(false), 2000);
      return true;
    } catch {
      if (!silent) {
        setFeedback('복사에 실패했습니다.');
      }
      return false;
    }
  };

  const handleNativeImageShare = async () => {
    if (!imageBlob) return;
    try {
      const file = new File([imageBlob], fileName, { type: 'image/png' });
      const payloadWithText: ShareData = {
        title: '회선 매니저',
        text: SHARE_SITE_TEXT,
        url: SHARE_SITE_URL,
        files: [file],
      };

      if (navigator.canShare && navigator.canShare(payloadWithText)) {
        await navigator.share(payloadWithText);
        setFeedback('이미지 · 안내 문구 · 링크 공유 시트가 열렸습니다.');
        return;
      }

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await copyPromoTextAndLink(true);
        await navigator.share({
          title: '회선 매니저',
          files: [file],
        });
        setFeedback(
          '이미지 공유 시트가 열렸습니다. (브라우저 제한으로 문구·링크는 클립보드에 자동 복사되었습니다.)'
        );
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
    >
      <div className="space-y-4">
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

        <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 max-h-[56dvh] overflow-y-auto overscroll-contain flex items-center justify-center">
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
          <div className="min-w-0 space-y-0.5 text-xs">
            <div className="font-semibold text-slate-200 truncate">{SHARE_SITE_TEXT}</div>
            <div className="text-indigo-400 font-mono truncate">{SHARE_SITE_URL}</div>
          </div>
          <button
            type="button"
            onClick={() => void copyPromoTextAndLink(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 shrink-0 transition-colors"
          >
            {copiedLinkText ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                복사됨
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 text-indigo-400" />
                문구·링크 복사
              </>
            )}
          </button>
        </div>

        {feedback && (
          <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
            {feedback}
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

          {canCopyImage && (
            <button
              type="button"
              disabled={isGenerating || !imageBlob}
              onClick={handleCopyImage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-slate-700 hover:bg-slate-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  이미지 복사됨
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  이미지 복사
                </>
              )}
            </button>
          )}

          <button
            type="button"
            disabled={isGenerating || !imageUrl}
            onClick={handleDownloadImage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-slate-800 border border-slate-700 hover:bg-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            이미지 저장
          </button>

          {canShareImage && (
            <button
              type="button"
              disabled={isGenerating || !imageBlob}
              onClick={handleNativeImageShare}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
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
