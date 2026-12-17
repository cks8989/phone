import { CarrierLine, MvnoLine } from '../types/line';
import { addDaysISO, addMonthsISO, addYearMonths, formatDateISO, toYearMonth } from '../utils/date';
import {
  calculateContractEndDate,
  calculateMandatoryEndDate,
  calculateMvnoCancellableDate,
  calculatePlanChangeDate,
} from '../utils/calculations';

export function createSampleCarrierLines(): CarrierLine[] {
  const today = formatDateISO(new Date());
  const nowISO = new Date().toISOString();

  // 샘플 1: SKT 번호이동, 공시지원금, 개통 172일 경과 -> 186일 요금제 하향까지 D-14 임박!
  const openDate1 = addDaysISO(today, -172);
  // 샘플 2: KT 기기변경, 선택약정 25%, 개통 82일 경과 -> 93일 의무유지까지 D-11 임박!
  const openDate2 = addDaysISO(today, -82);

  return [
    {
      id: 'sample-carrier-1',
      carrier: 'SKT',
      phoneNumber: '010-4821-7390',
      deviceModel: '갤럭시 S25 256GB',
      holderMemo: '본인 메인회선 (성지)',
      openDate: openDate1,
      joinType: '번호이동',
      planName: '5GX 프라임',
      monthlyFee: 89000,
      status: '유지중',
      supportType: '공시지원금',
      publicSubsidyAmount: 500000,
      contractDiscountRate: 25,
      extraSupportAmount: 100000,
      devicePurchaseCost: 150000,
      paybackAmount: 350000,
      extraSupportMemo: '추가지원금 10만원 + 판매자 페이백 35만원 / 부가서비스 2종 M+2 유지 후 해지 완료',
      mandatoryPreset: '186일',
      mandatoryEndDate: calculateMandatoryEndDate(openDate1, '186일'),
      planChangePreset: '186일',
      planChangeDate: calculatePlanChangeDate(openDate1, '186일'),
      planChangeMinFee: 45000,
      contractPreset: '24개월',
      contractEndDate: calculateContractEndDate(openDate1, '24개월'),
      manualPenalty: null,
      cautionMemo: '• 유심 기변 및 명의변경 186일간 금지\n• 부가서비스 2종 M+2 유지 후 고객센터 앱에서 직접 해지',
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'sample-carrier-2',
      carrier: 'KT',
      phoneNumber: '010-9134-5528',
      deviceModel: '아이폰 16 프로 256GB',
      holderMemo: '가족 서브회선',
      openDate: openDate2,
      joinType: '기기변경',
      planName: '5G 심플 110GB',
      monthlyFee: 69000,
      status: '유지중',
      supportType: '선택약정',
      publicSubsidyAmount: 0,
      contractDiscountRate: 25,
      extraSupportAmount: 0,
      devicePurchaseCost: 0,
      paybackAmount: 280000,
      extraSupportMemo: '판매자 페이백(차비) 28만원 수령 / M+3 말일까지 유심기변 금지',
      mandatoryPreset: '93일',
      mandatoryEndDate: calculateMandatoryEndDate(openDate2, '93일'),
      planChangePreset: 'M+3',
      planChangeDate: calculatePlanChangeDate(openDate2, 'M+3'),
      planChangeMinFee: null,
      contractPreset: '24개월',
      contractEndDate: calculateContractEndDate(openDate2, '24개월'),
      manualPenalty: null,
      cautionMemo: '• M+3 말일까지 회선 정지·유심기변 시 차비 환수 주의',
      createdAt: nowISO,
      updatedAt: nowISO,
    },
  ];
}

export function createSampleMvnoLines(): MvnoLine[] {
  const today = formatDateISO(new Date());
  const nowISO = new Date().toISOString();

  // 샘플 1: 요금제 페이백(개통 다음달부터 종료일 없이 계속 지급) + 네이버페이 이벤트 복수 등록
  const joinDate1 = addDaysISO(today, -82);
  const joinMonth1 = toYearMonth(joinDate1);
  const currentMonth = toYearMonth(today);
  const planPaybackStart1 = addYearMonths(joinMonth1, 1);
  const sample1PastMonths: string[] = [];
  let cursorYm = planPaybackStart1;
  while (cursorYm < currentMonth) {
    sample1PastMonths.push(cursorYm);
    cursorYm = addYearMonths(cursorYm, 1);
  }

  // 샘플 2: 이번 달 가입, 특정월 복수지정 + 몇째주 요일 지급
  const joinDate2 = addDaysISO(today, -12);
  const nextMonth = toYearMonth(addMonthsISO(today, 1));
  const threeMonthsLater = toYearMonth(addMonthsISO(today, 3));

  // 샘플 3: 과거 가입, 저번 달 지급 완료
  const joinDate3 = addDaysISO(today, -115);
  const prevMonth = toYearMonth(addMonthsISO(today, -1));

  return [
    {
      id: 'sample-mvno-1',
      mvnoName: '모빙(Mobing)',
      phoneNumber: '010-2041-8812',
      joinDate: joinDate1,
      joinType: '번호이동',
      planName: '데이터 15GB+1Mbps 프로모션',
      eventCode: 'MOYO-2612-A',
      status: '지급대기',
      monthlyFee: 12200,
      usimFee: 0,
      maintenanceMonths: 3,
      cancellableDate: calculateMvnoCancellableDate(joinDate1, 3),
      paybacks: [
        {
          id: 'sample-pb-1a',
          title: '요금제 월별 페이백',
          paybackType: '요금제페이백',
          amount: 10000,
          periodMode: 'ongoing',
          startMonth: planPaybackStart1,
          autoSyncPlanPeriod: true,
          payoutDayMode: 'end_of_month',
          receivedMonths: sample1PastMonths,
        },
        {
          id: 'sample-pb-1b',
          title: '모요 네이버페이 이벤트',
          paybackType: '네이버페이',
          amount: 30000,
          periodMode: 'specific_months',
          specificMonths: [currentMonth],
          payoutDayMode: 'specific_day',
          dayOfMonth: 25,
          receivedMonths: [],
        },
      ],
      paybackType: '네이버페이',
      paybackAmount: 60000,
      paybackExpectedMonth: planPaybackStart1,
      isPaybackReceived: false,
      memo: '모요 이벤트 신청 / 요금제 페이백 개통 익월부터 3개월 지급',
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'sample-mvno-2',
      mvnoName: '프리티(freet)',
      phoneNumber: '010-7762-3109',
      joinDate: joinDate2,
      joinType: '신규',
      planName: '프리티 5GB 갓성비',
      eventCode: 'FREET-GOD5',
      status: '유지중',
      monthlyFee: 1100,
      usimFee: 4400,
      maintenanceMonths: 4,
      cancellableDate: calculateMvnoCancellableDate(joinDate2, 4),
      paybacks: [
        {
          id: 'sample-pb-2a',
          title: '이마트 상품권 분할 지급',
          paybackType: '신세계/이마트',
          amount: 20000,
          periodMode: 'specific_months',
          specificMonths: [nextMonth, threeMonthsLater],
          payoutDayMode: 'nth_week',
          weekOfMonth: 2,
          weekday: 5, // 금요일
          receivedMonths: [],
        },
      ],
      paybackType: '신세계/이마트',
      paybackAmount: 40000,
      paybackExpectedMonth: nextMonth,
      isPaybackReceived: false,
      memo: '편의점 유심 4,400원 구매 / 익월·4개월차 2째주 금요일 분할 발송',
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'sample-mvno-3',
      mvnoName: '이야기모바일',
      phoneNumber: '010-5503-9274',
      joinDate: joinDate3,
      joinType: '번호이동',
      planName: '이야기 라이트 7GB',
      status: '지급완료',
      monthlyFee: 3300,
      usimFee: 0,
      maintenanceMonths: 3,
      cancellableDate: calculateMvnoCancellableDate(joinDate3, 3),
      paybacks: [
        {
          id: 'sample-pb-3a',
          title: '컬쳐랜드 상품권',
          paybackType: '컬쳐랜드',
          amount: 25000,
          periodMode: 'specific_months',
          specificMonths: [prevMonth],
          payoutDayMode: 'specific_day',
          dayOfMonth: 15,
          receivedMonths: [prevMonth],
        },
      ],
      paybackType: '컬쳐랜드',
      paybackAmount: 25000,
      paybackExpectedMonth: prevMonth,
      isPaybackReceived: true,
      memo: '페이백 수령 완료 — 해지 가능일 경과',
      createdAt: nowISO,
      updatedAt: nowISO,
    },
  ];
}
