import html2canvas from 'html2canvas-pro';

/**
 * 전화번호를 `010-12**-34**` 형식으로 일부만 마스킹합니다.
 */
export function maskPhoneNumber(phone: string): string {
  const trimmed = (phone || '').trim();
  if (!trimmed) return '***';

  const parts = trimmed.split('-').filter(Boolean);
  if (parts.length >= 3) {
    return parts
      .map((part, idx) => {
        if (idx === 0) return part;
        if (part.length >= 4) return `${part.slice(0, 2)}${'*'.repeat(part.length - 2)}`;
        if (part.length === 3) return `${part.slice(0, 1)}**`;
        return '*'.repeat(part.length);
      })
      .join('-');
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 5)}**-${digits.slice(7, 9)}**`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 4)}**-${digits.slice(6, 8)}**`;
  }
  if (trimmed.length >= 4) {
    const keep = Math.ceil(trimmed.length / 2);
    return `${trimmed.slice(0, keep)}${'*'.repeat(trimmed.length - keep)}`;
  }
  return '***';
}

/**
 * 전화번호 뒷 4자리 `(1234)` 표기를 `(12**)` 형식으로 일부 마스킹합니다.
 */
export function maskPhoneLast4(phone: string): string {
  const last4 = (phone || '').slice(-4);
  if (last4.length >= 4) {
    return `(${last4.slice(0, 2)}**)`;
  }
  if (last4.length >= 2) {
    return `(${last4.slice(0, 1)}${'*'.repeat(last4.length - 1)})`;
  }
  return '(****)';
}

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

function createShareBrandBanner(
  doc: Document,
  position: 'top' | 'bottom',
  isLight: boolean,
  isModal: boolean,
  isSingleCard: boolean
): HTMLElement {
  const banner = doc.createElement('div');
  banner.style.display = 'flex';
  banner.style.alignItems = 'center';
  banner.style.justifyContent = 'space-between';
  banner.style.flexWrap = 'wrap';
  banner.style.gap = '10px';
  banner.style.width = '100%';
  banner.style.fontFamily =
    '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const borderColor = isLight ? 'rgba(148, 163, 184, 0.35)' : 'rgba(51, 65, 85, 0.85)';

  if (isModal) {
    banner.style.padding = '14px 20px';
    banner.style.backgroundColor = isLight ? 'rgba(241, 245, 249, 0.9)' : 'rgba(2, 6, 23, 0.65)';
    if (position === 'top') {
      banner.style.borderBottom = `1px solid ${borderColor}`;
    } else {
      banner.style.borderTop = `1px solid ${borderColor}`;
    }
  } else if (isSingleCard) {
    if (position === 'top') {
      banner.style.paddingBottom = '12px';
      banner.style.marginBottom = '14px';
      banner.style.borderBottom = `1px solid ${borderColor}`;
    } else {
      banner.style.paddingTop = '12px';
      banner.style.marginTop = '14px';
      banner.style.borderTop = `1px solid ${borderColor}`;
    }
  } else {
    banner.style.padding = '10px 14px';
    banner.style.borderRadius = '12px';
    banner.style.backgroundColor = isLight ? '#ffffff' : '#0f172a';
    banner.style.border = `1px solid ${borderColor}`;
  }

  const brandGroup = doc.createElement('div');
  brandGroup.style.display = 'inline-flex';
  brandGroup.style.alignItems = 'center';
  brandGroup.style.gap = '10px';

  const accentBar = doc.createElement('span');
  accentBar.style.display = 'inline-block';
  accentBar.style.width = '5px';
  accentBar.style.height = '20px';
  accentBar.style.borderRadius = '9999px';
  accentBar.style.background = 'linear-gradient(180deg, #6366f1 0%, #10b981 100%)';

  const brandTitle = doc.createElement('span');
  brandTitle.textContent = '회선 매니져';
  brandTitle.style.fontSize = '18px';
  brandTitle.style.fontWeight = '900';
  brandTitle.style.letterSpacing = '-0.03em';
  brandTitle.style.lineHeight = '1.2';
  brandTitle.style.color = isLight ? '#0f172a' : '#f8fafc';

  brandGroup.appendChild(accentBar);
  brandGroup.appendChild(brandTitle);

  const urlPill = doc.createElement('span');
  urlPill.textContent = 'https://phone.ckeis.com';
  urlPill.style.fontSize = '13px';
  urlPill.style.fontWeight = '800';
  urlPill.style.letterSpacing = '-0.01em';
  urlPill.style.lineHeight = '1.2';
  urlPill.style.padding = '5px 12px';
  urlPill.style.borderRadius = '9999px';
  urlPill.style.backgroundColor = isLight
    ? 'rgba(79, 70, 229, 0.1)'
    : 'rgba(99, 102, 241, 0.18)';
  urlPill.style.color = isLight ? '#4338ca' : '#a5b4fc';
  urlPill.style.border = isLight
    ? '1px solid rgba(79, 70, 229, 0.25)'
    : '1px solid rgba(129, 140, 248, 0.35)';

  banner.appendChild(brandGroup);
  banner.appendChild(urlPill);
  return banner;
}

/**
 * 현재 화면 DOM 요소를 그대로 복제한 뒤,
 * 개인정보([data-share-mask])를 마스킹하고 불필요한 조작 버튼([data-share-hide="true"])을 숨기며
 * 상단/하단에 브랜드 텍스트를 추가해 PNG 이미지로 생성합니다.
 */
export async function captureMaskedElementToPng(
  element: HTMLElement,
  options: CaptureShareOptions = {}
): Promise<CapturedShareImage> {
  const { isModal = false, padding = 16 } = options;
  const isLight =
    typeof document !== 'undefined' && document.documentElement.classList.contains('light');
  const captureBg = isModal
    ? isLight
      ? '#ffffff'
      : '#0f172a'
    : isLight
      ? '#f8fafc'
      : '#020617';

  const canvas = await html2canvas(element, {
    backgroundColor: captureBg,
    scale: Math.min(window.devicePixelRatio || 2, 2),
    useCORS: true,
    logging: false,
    onclone: (clonedDoc, clonedEl) => {
      if (!(clonedEl instanceof HTMLElement)) return;

      const isSingleCard = !isModal && clonedEl.tagName === 'ARTICLE';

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
      } else if (!isSingleCard && padding > 0) {
        clonedEl.style.padding = `${padding}px`;
        clonedEl.style.backgroundColor = captureBg;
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

      // 4) 상단/하단 브랜드 텍스트 배너 추가 ('회선 매니져 https://phone.ckeis.com')
      const topBanner = createShareBrandBanner(clonedDoc, 'top', isLight, isModal, isSingleCard);
      const bottomBanner = createShareBrandBanner(
        clonedDoc,
        'bottom',
        isLight,
        isModal,
        isSingleCard
      );
      clonedEl.insertBefore(topBanner, clonedEl.firstChild);
      clonedEl.appendChild(bottomBanner);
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
