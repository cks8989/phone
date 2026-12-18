import html2canvas from 'html2canvas-pro';

export interface CaptureShareOptions {
  /** 모달 내부 스크롤을 모두 펼쳐 전체 내용을 캡처할지 여부 */
  isModal?: boolean;
  /** 캡처 영역 바깥쪽 여백 (px) */
  padding?: number;
}

export interface CapturedShareImage {
  blob: Blob;
  dataUrl: string;
}

/**
 * 현재 화면 DOM 요소를 그대로 복제한 뒤,
 * 개인정보([data-share-mask])를 ***로 마스킹하고 불필요한 조작 버튼([data-share-hide="true"])을 숨겨 PNG 이미지로 생성합니다.
 */
export async function captureMaskedElementToPng(
  element: HTMLElement,
  options: CaptureShareOptions = {}
): Promise<CapturedShareImage> {
  const { isModal = false, padding = 16 } = options;

  const canvas = await html2canvas(element, {
    backgroundColor: '#020617',
    scale: Math.min(window.devicePixelRatio || 2, 2),
    useCORS: true,
    logging: false,
    onclone: (_clonedDoc, clonedEl) => {
      if (!(clonedEl instanceof HTMLElement)) return;

      if (isModal) {
        clonedEl.style.height = 'auto';
        clonedEl.style.maxHeight = 'none';
        clonedEl.style.overflow = 'visible';
        clonedEl.style.borderRadius = '16px';

        const scrollables = clonedEl.querySelectorAll<HTMLElement>(
          '.overflow-y-auto, .overflow-hidden'
        );
        scrollables.forEach((node) => {
          node.style.height = 'auto';
          node.style.maxHeight = 'none';
          node.style.overflow = 'visible';
        });
      } else if (padding > 0) {
        clonedEl.style.padding = `${padding}px`;
        clonedEl.style.backgroundColor = '#020617';
        clonedEl.style.borderRadius = '16px';
      }

      // 1) 개인정보 마스킹 처리
      const maskedNodes = clonedEl.querySelectorAll<HTMLElement>('[data-share-mask]');
      maskedNodes.forEach((node) => {
        const maskValue = node.getAttribute('data-share-mask') || '***';
        node.textContent = maskValue;
      });

      // 2) 공유 이미지에서 숨길 조작 버튼/검색바 제거
      const hiddenNodes = clonedEl.querySelectorAll<HTMLElement>('[data-share-hide="true"]');
      hiddenNodes.forEach((node) => {
        node.style.display = 'none';
      });

      // 3) 공유 이미지 전용 배지/라벨 노출
      const shareOnlyNodes = clonedEl.querySelectorAll<HTMLElement>('[data-share-only="true"]');
      shareOnlyNodes.forEach((node) => {
        node.style.display = node.getAttribute('data-share-display') || 'flex';
      });
    },
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('이미지 변환에 실패했습니다.'));
      },
      'image/png',
      1
    );
  });

  const dataUrl = canvas.toDataURL('image/png', 1);
  return { blob, dataUrl };
}
