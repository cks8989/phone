export function formatPhoneNumberInput(raw: string): string {
  const chars = raw.replace(/[^0-9#]/g, '');
  if (!chars) return '';

  // 서울(02) 지역번호 처리 (최대 10자리, # 마스킹 입력 허용)
  if (chars.startsWith('02')) {
    const trimmed = chars.slice(0, 10);
    if (trimmed.length <= 2) return trimmed;
    if (trimmed.length <= 5) {
      return `${trimmed.slice(0, 2)}-${trimmed.slice(2)}`;
    }
    if (trimmed.length <= 9) {
      return `${trimmed.slice(0, 2)}-${trimmed.slice(2, 5)}-${trimmed.slice(5)}`;
    }
    return `${trimmed.slice(0, 2)}-${trimmed.slice(2, 6)}-${trimmed.slice(6)}`;
  }

  // 휴대폰(010 등) 및 일반 번호 처리 (최대 11자리, # 마스킹 입력 허용)
  const trimmed = chars.slice(0, 11);
  if (trimmed.length <= 3) return trimmed;
  if (trimmed.length <= 7) {
    return `${trimmed.slice(0, 3)}-${trimmed.slice(3)}`;
  }
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 3)}-${trimmed.slice(3, 6)}-${trimmed.slice(6)}`;
  }
  return `${trimmed.slice(0, 3)}-${trimmed.slice(3, 7)}-${trimmed.slice(7)}`;
}

export function formatWithCommas(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('ko-KR');
}

export function parseCurrencyDigits(raw: string): number | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  return Number(digits);
}
