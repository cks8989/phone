export type CarrierType = 'SKT' | 'KT' | 'LGU+' | '알뜰폰';

export type CarrierNetworkType = 'SKT' | 'KT' | 'LGU+';

export type CarrierJoinType = '신규' | '번호이동' | '기기변경';

export type CarrierLineStatus = '유지중' | '정지' | '해지완료';

export type SupportType = '공시지원금' | '선택약정';

export type MandatoryPeriodPreset = 'M+3' | '93일' | '186일' | '12개월' | '24개월' | '직접입력';

export type PlanChangePeriodPreset = 'M+3' | '93일' | '120일' | '186일' | '직접입력';

export type ContractPeriodPreset = '12개월' | '24개월' | '36개월' | '직접입력';

export type AddonPeriodPreset =
  | '당월유지'
  | 'M+1'
  | 'M+2'
  | 'M+3'
  | '1개월'
  | '2개월'
  | '3개월'
  | '6개월'
  | '93일'
  | '186일'
  | '직접입력';

export interface CarrierAddonService {
  id: string;
  name: string; // 부가서비스명
  monthlyFee: number; // 월 금액 (원)
  periodPreset?: AddonPeriodPreset; // 유지기간 프리셋
  startDate: string; // YYYY-MM-DD (시작일, 기본 개통일)
  endDate: string; // YYYY-MM-DD (유지기간 종료일)
}

export interface PlanChangeRecord {
  id: string;
  changeDate: string; // YYYY-MM-DD (변경일)
  planName: string; // 변경 후 요금제명 (선택)
  monthlyFee: number; // 변경 후 월 요금 (원)
}

export interface CarrierLine {
  id: string;
  carrier: CarrierType;
  mvnoCarrierName?: string; // 알뜰폰 선택 시 업체명
  mvnoNetwork?: CarrierNetworkType; // 알뜰폰 선택 시 사용 통신망
  phoneNumber: string;
  deviceModel?: string; // 개통 핸드폰 기종
  holderMemo: string;
  openDate: string; // YYYY-MM-DD
  joinType: CarrierJoinType;
  planName: string; // 개통 시 요금제명
  monthlyFee: number; // 원 (개통 시 정상 월 요금)
  previousCarrierFee?: number; // 번호이동 시 이전 통신사 잔여 요금
  previousCarrierPenalty?: number; // 번호이동 시 이전 회선 위약금 (이월)
  status: CarrierLineStatus;

  // 요금제 변경(하향) 이력
  planChanges?: PlanChangeRecord[];

  // 부가서비스 목록 (복수 등록 가능)
  addonServices?: CarrierAddonService[];

  // 정책 및 비용 정보
  supportType: SupportType;
  publicSubsidyAmount: number; // 공시지원금 (원)
  contractDiscountRate: number; // 선택약정 할인율 (기본 25%)
  extraSupportAmount?: number; // 추가지원금 금액 (원, 선약/공시 무관 위약금 반영)
  devicePurchaseCost?: number; // 핸드폰 구입비용 (원)
  usimFee?: number; // 유심비용 (원)
  deviceSaleAmount?: number; // 해지 후 핸드폰 판매금액 (원)
  paybackAmount?: number; // 페이백 수령 금액 (원)
  extraSupportMemo: string; // 추가지원금/판매자 정책 메모

  // 핵심 기간 관리
  mandatoryPreset: MandatoryPeriodPreset;
  mandatoryEndDate: string; // YYYY-MM-DD (의무유지기간 만료일)
  planChangePreset: PlanChangePeriodPreset;
  planChangeDate: string; // YYYY-MM-DD (요금제 하향 가능일)
  planChangeMinFee?: number | null; // 요금제 하향 시 최소 유지 요금 (원 이상)
  contractPreset: ContractPeriodPreset;
  contractEndDate: string; // YYYY-MM-DD (전체약정기간 만료일)

  // 위약금 수동 덮어쓰기 옵션
  manualPenalty: number | null;

  // 주의사항 및 메모
  cautionMemo?: string;

  // 당일 일정 앱 내 알림 설정 (기본 true, 시간 기본 '08:00')
  scheduleAlertEnabled?: boolean;
  scheduleAlertTime?: string; // HH:mm

  // 해지완료 시 실제 해지 일자 (YYYY-MM-DD)
  terminationDate?: string;

  createdAt: string;
  updatedAt: string;
}

export type MvnoJoinType = '신규' | '번호이동';

export type MvnoLineStatus = '유지중' | '지급대기' | '지급완료' | '해지완료';

export type PaybackType =
  | '요금제페이백'
  | '신세계/이마트'
  | '네이버페이'
  | '포인트'
  | '컬쳐랜드'
  | '현금/기타'
  | '비현금성 상품';

export type PaybackPeriodMode = 'ongoing' | 'range' | 'specific_months';

export type PaybackDayMode = 'specific_day' | 'end_of_month' | 'nth_week';

export type PaybackWeekOption = 1 | 2 | 3 | 4 | 5 | 'last';

export interface PaybackItem {
  id: string;
  title: string; // 타이틀 (예: 모요 네이버페이, 요금제 월 페이백)
  paybackType: PaybackType;
  amount: number; // 1회(월) 지급 금액 (원)

  // 지급기간 설정
  periodMode: PaybackPeriodMode;
  startMonth?: string; // YYYY-MM (range 모드)
  endMonth?: string; // YYYY-MM (range 모드)
  specificMonths?: string[]; // YYYY-MM[] (specific_months 모드, 복수지정)
  autoSyncPlanPeriod?: boolean; // 개통 다음달 ~ 유지개월수 자동 연동

  // 지급일 설정
  payoutDayMode: PaybackDayMode;
  dayOfMonth?: number; // 1~31 (specific_day 모드)
  weekOfMonth?: PaybackWeekOption; // 1~5 | 'last' (nth_week 모드)
  weekday?: number | null; // 0(일)~6(토) | null(요일 미지정)

  // 월별 실제 수령 여부 (YYYY-MM[])
  receivedMonths: string[];
}

export interface MvnoLine {
  id: string;
  mvnoName: string;
  phoneNumber: string;
  joinDate: string; // YYYY-MM-DD
  joinType: MvnoJoinType;
  planName: string;
  eventCode?: string; // 이벤트코드
  status: MvnoLineStatus;

  // 비용·혜택 정보
  monthlyFee: number; // 프로모션 실청구액 (원)
  previousCarrierFee?: number; // 번호이동 시 이전 통신사 잔여 요금
  previousCarrierPenalty?: number; // 번호이동 시 이전 회선 위약금 (이월)
  usimFee: number; // 유심비/가입비 (원, 기본 0)
  maintenanceMonths: number; // 필수 유지 개월 수 (예: 3, 6)
  cancellableDate: string; // YYYY-MM-DD (해지 가능일, 자동 계산 + 수정 가능)

  // 복수 페이백 목록 (요금제 페이백, 상품권, 네이버페이 등)
  paybacks?: PaybackItem[];

  // 가입 시 1회 지급되는 현금 페이백
  signupCashPaybackTitle?: string;
  signupCashPaybackAmount?: number;

  // 하위 호환 및 요약용 필드
  paybackType: PaybackType;
  paybackAmount: number; // 원
  paybackExpectedMonth: string; // YYYY-MM
  isPaybackReceived: boolean; // 실제 지급 여부 체크
  memo?: string;

  // 당일 일정 앱 내 알림 설정 (기본 true, 시간 기본 '08:00')
  scheduleAlertEnabled?: boolean;
  scheduleAlertTime?: string; // HH:mm

  // 해지완료 시 실제 해지 일자 (YYYY-MM-DD)
  terminationDate?: string;

  createdAt: string;
  updatedAt: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  carrierLines: CarrierLine[];
  mvnoLines: MvnoLine[];
}

export interface MemberProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  pinEnabled: boolean;
  biometricEnabled?: boolean;
  pushEnabled?: boolean;
  pushTokenCount?: number;
  carrierCount: number;
  mvnoCount: number;
  firstLoginAt: string;
  lastLoginAt: string;
  lastLineRegisteredAt?: string;
  lastLineUpdatedAt?: string;
  withdrawn?: boolean;
  withdrawnAt?: string;
  updatedAt: string;
}

export type FeedbackType = '버그 제보' | '수정 요청';

export type FeedbackStatus = '접수대기' | '확인중' | '처리완료';

export interface FeedbackReport {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  type: FeedbackType;
  title: string;
  content: string;
  status: FeedbackStatus;
  adminReply?: string;
  repliedAt?: string;
  createdAt: string;
  updatedAt: string;
}
