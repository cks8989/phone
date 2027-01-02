import { InfoContentItem } from '../types/infoContent';

export const DEFAULT_NOTICES: InfoContentItem[] = [
  {
    id: 'default-notice-welcome',
    type: 'notice',
    category: '서비스 안내',
    title: '회선 매니저를 이용해 주셔서 감사합니다',
    content:
      '약정 회선의 의무유지·요금제 변경 일정과 알뜰폰 회선의 페이백 일정을 한곳에서 관리할 수 있습니다. 처음 이용한다면 이용가이드에서 페이지별 사용 방법을 확인해 주세요.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'default-notice-pin',
    type: 'notice',
    category: '서비스 안내',
    title: '로그인 데이터는 6자리 PIN으로 보호됩니다',
    content:
      'Google 로그인 후 설정하는 6자리 PIN은 회선 데이터를 암호화하는 데 사용됩니다. PIN을 잊으면 기존 암호화 데이터를 복구할 수 없으므로, 중요한 정보는 JSON 파일로 별도 백업해 두세요.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'default-notice-backup',
    type: 'notice',
    category: '서비스 안내',
    title: '중요한 변경 전에는 백업을 권장합니다',
    content:
      '마이페이지의 데이터 내보내기 기능으로 JSON 백업을 저장할 수 있습니다. 전체 회선 삭제, PIN 초기화, 회원탈퇴, 기기 변경 전에는 최신 백업이 있는지 확인해 주세요.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'default-notice-estimate',
    type: 'notice',
    category: '서비스 안내',
    title: '계산 결과는 계약 내용을 우선해 확인해 주세요',
    content:
      '회선 매니저의 날짜·요금·위약금은 입력값을 기준으로 계산한 관리용 예상치입니다. 실제 청구와 지급은 통신사 또는 판매처의 계약서와 실시간 조회 결과를 기준으로 확인하세요.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_GUIDES: InfoContentItem[] = [
  {
    id: 'default-guide-start',
    type: 'guide',
    category: '시작 가이드',
    title: '처음 로그인하고 PIN 설정하기',
    content: 'Google 계정으로 로그인한 뒤 6자리 PIN을 설정하면 본인 데이터가 암호화되어 저장됩니다.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'default-guide-carrier',
    type: 'guide',
    category: '이용가이드',
    title: '약정 회선 등록하고 일정 확인하기',
    content:
      '회선관리에서 개통일, 요금제, 지원금과 유지기간을 입력하면 의무유지·요금제 하향·약정 종료 일정이 자동 계산됩니다.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'default-guide-payback',
    type: 'guide',
    category: '이용가이드',
    title: '쌀먹 회선의 페이백 수령 관리하기',
    content:
      '알뜰폰 회선의 페이백 금액·지급 일정과 비현금성 상품을 등록하고, 매월 실제 수령 후 수령 상태를 체크하면 월별 예상 수익 통계와 대시보드에 반영됩니다.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'default-guide-port',
    type: 'guide',
    category: '이용가이드',
    title: '기존 회선에서 번호이동 연계 등록하기',
    content:
      '유지중인 회선의 번호이동 버튼을 눌러 일반회선·쌀먹회선을 선택하면 번호와 당월 이월 요금, 해지일 기준 위약금이 새 회선으로 전달됩니다. 새 회선 저장을 완료해야 기존 회선이 자동으로 해지완료 처리되며, 취소 시에는 기존 회선이 변경되지 않습니다.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'default-guide-data',
    type: 'guide',
    category: '이용가이드',
    title: '검색·정렬과 마이페이지 백업 활용하기',
    content:
      '목록에서 검색, 상태 필터, 정렬과 체크박스 선택 공유를 활용하고, 마이페이지에서 보안 설정과 JSON 백업을 관리하세요.',
    notifyUsers: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
];

export function mergeInfoContent(
  managed: InfoContentItem[],
  type: 'notice' | 'guide'
): InfoContentItem[] {
  const defaults = type === 'notice' ? DEFAULT_NOTICES : DEFAULT_GUIDES;
  const custom = managed
    .filter((item) => item.type === type)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return [...custom, ...defaults];
}
