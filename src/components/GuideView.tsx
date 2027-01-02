import {
  ArrowRight,
  ArrowRightLeft,
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Coins,
  Database,
  FileDown,
  Fingerprint,
  Image,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  Search,
  Smartphone,
  Sparkles,
  Pencil,
  User as UserIcon,
} from 'lucide-react';
import { mergeInfoContent } from '../data/infoContent';
import { InfoContentItem } from '../types/infoContent';

const pages = [
  {
    icon: LayoutDashboard,
    title: '대시보드',
    description:
      '일반·쌀먹 회선 요약과 이번 달 페이백 수령 현황, 임박 일정을 한눈에 확인합니다. 공지사항과 이용가이드는 각각 최근 3건이 미리보기로 표시됩니다.',
    tips: [
      '일반 회선 30일 이내 임박 일정 D-Day 확인',
      '쌀먹 회선 7일 이내 페이백 지급 임박 확인',
      '이번 달 수령완료 · 전체 페이백 금액 비교',
    ],
  },
  {
    icon: UserIcon,
    title: '마이페이지',
    description:
      '계정 정보 확인과 로그아웃·회원탈퇴, 6자리 PIN 변경·자동 잠금·생체 인증 설정, JSON 백업·복원 및 앱 업데이트 확인을 한곳에서 관리합니다.',
    tips: [
      '10분 미사용 자동 잠금 · 생체 인증 설정 (해제 시 PIN 확인)',
      'PIN 확인 후 암호화 JSON 내보내기·가져오기 및 전체 삭제',
      '동의 체크 및 6자리 PIN 확인 후 즉시 회원탈퇴',
    ],
  },
  {
    icon: Smartphone,
    title: '회선관리 (약정)',
    description:
      '통신사 약정 회선의 개통일, 의무유지, 요금제 변경, 약정 종료일과 비용 정보를 관리합니다. 등록 후 세부 화면에서 계산된 일정을 확인할 수 있습니다.',
    tips: ['개통 유형과 지원금·차비 조건 입력', '부가서비스 유지기간 등록', '상태·통신사·검색·정렬 필터 활용'],
  },
  {
    icon: Coins,
    title: '쌀먹회선관리',
    description:
      '알뜰폰 회선의 가입 조건, 월 납부액, 페이백·비현금성 상품을 관리합니다. 상세 화면에서 요금제 페이백을 제외한 마지막 지급일까지의 월별 예상 수익 통계를 확인하세요.',
    tips: [
      '페이백 주기·공휴일 규칙 및 비현금성 상품 등록',
      '마지막 페이백 지급일 기준 일할 요금 자동 반영',
      '상세 화면에서 월별 페이백·요금·예상 순수익 확인',
    ],
  },
];

const features = [
  {
    icon: Sparkles,
    title: '회선 등록 · 복사',
    text: '페이지 오른쪽 상단의 회선 추가 버튼으로 입력합니다. 비슷한 조건이 많다면 기존 회선을 복사해 일부 내용만 수정하면 빠릅니다.',
  },
  {
    icon: ArrowRightLeft,
    title: '번호이동 연계 등록',
    text: '유지중인 회선 카드나 상세 화면의 번호이동 버튼을 누르면 일반회선·쌀먹회선 중 이동할 유형을 고를 수 있습니다. 번호이동(해지) 날짜 기준의 이월 요금과 위약금(일반회선 기준)을 확인·수정한 뒤 새 회선 저장을 완료하면 기존 회선은 자동으로 해지완료 처리됩니다. (등록 취소 시 기존 회선은 유지됩니다.)',
  },
  {
    icon: CalendarClock,
    title: '날짜 · D-Day 계산',
    text: '개통일을 입력하고 기간 프리셋을 고르면 날짜가 자동 계산됩니다. 실제 계약 조건이 다르면 직접입력을 사용해 정확한 날짜로 바꾸세요.',
  },
  {
    icon: Search,
    title: '검색 · 정렬 · 필터',
    text: '전화번호, 통신사, 메모를 검색하고 유지중·정지·해지완료 등의 상태로 걸러냅니다. 정렬 모드는 목록 화면에서 선택할 수 있습니다.',
  },
  {
    icon: CheckCircle2,
    title: '페이백 수령 관리',
    text: '페이백 항목 또는 지급 월의 수령 상태를 눌러 완료 처리합니다. 대시보드의 이번 달 수령 현황과 월별 예상 수익 통계에 즉시 반영됩니다.',
  },
  {
    icon: Image,
    title: '마스킹 이미지 공유',
    text: '목록에서 체크박스로 원하는 회선만 선택하거나 상세 화면에서 공유하기·이미지 저장을 누르면 전화번호 일부가 가려진(010-12##-34##) 이미지로 공유됩니다.',
  },
  {
    icon: FileDown,
    title: '백업 · 복원',
    text: '마이페이지의 데이터 백업 및 관리에서 6자리 PIN 확인 후 PIN으로 암호화된 JSON 백업을 저장하고, 복원 시에도 PIN 확인을 거쳐 안전하게 불러올 수 있습니다.',
  },
];

export function GuideView({
  onBack,
  contentItems = [],
  isAdmin = false,
  onManage,
}: {
  onBack: () => void;
  contentItems?: InfoContentItem[];
  isAdmin?: boolean;
  onManage?: () => void;
}) {
  const customGuides = mergeInfoContent(contentItems, 'guide').filter(
    (item) => !item.id.startsWith('default-')
  );
  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          돌아가기
        </button>
        {isAdmin && onManage && (
          <button
            type="button"
            onClick={onManage}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Pencil className="h-3.5 w-3.5" />
            이용가이드 관리
          </button>
        )}
      </div>
      <section className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/15 to-slate-900 px-2.5 py-3.5 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-100">이용가이드</h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-400">
              처음 설정부터 회선 등록, 페이백 정산, 백업까지 회선 매니저의 주요 사용법을
              페이지별로 안내합니다.
            </p>
          </div>
        </div>
      </section>

      {customGuides.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-base font-bold text-slate-100">추가 이용가이드</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {customGuides.map((guide) => (
              <article
                key={guide.id}
                className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3 sm:p-4"
              >
                <h4 className="text-sm font-bold text-slate-100">{guide.title}</h4>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-slate-400">
                  {guide.content}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3.5 sm:p-4">
        <h3 className="text-base font-bold text-slate-100">처음 시작하기</h3>
        <div className="mt-3 grid gap-2.5 md:grid-cols-3">
          {[
            ['Google 로그인', 'Google 계정으로 로그인하면 기기와 관계없이 계정별 데이터에 접근할 수 있습니다.'],
            ['6자리 PIN 설정', '처음 로그인할 때 본인만 사용할 6자리 PIN을 설정해 회선 데이터를 암호화합니다.'],
            ['회선 등록', '일반 약정 회선과 쌀먹 회선을 구분해 등록하고, 자동 계산된 일정을 확인합니다.'],
          ].map(([title, text], index) => (
            <div key={title} className="relative rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                {index + 1}
              </span>
              <h4 className="mt-3 text-sm font-bold text-slate-100">{title}</h4>
              <p className="mt-1.5 text-xs leading-5 text-slate-400">{text}</p>
              {index < 2 && (
                <ArrowRight className="absolute -right-3 top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 text-slate-600 md:block" />
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-sky-400" />
          <h3 className="text-base font-bold text-slate-100">백그라운드 푸시 알림 이용 방법</h3>
        </div>
        <p className="text-xs leading-5 text-slate-400">
          앱이 닫혀 있어도 회선 만료·페이백 일정 요약, 공지사항, 버그 제보·답변 알림을 기기로
          바로 받을 수 있습니다. 기기 환경에 맞춰 아래 순서대로 설정해 주세요.
        </p>
        <div className="grid gap-3 lg:grid-cols-3">
          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-100">PC (Chrome · Edge)</h4>
              <span className="rounded-full bg-indigo-500/15 px-2 py-1 text-[10px] font-semibold text-indigo-300">
                데스크톱
              </span>
            </div>
            <ol className="mt-3 space-y-2.5 text-xs leading-5 text-slate-400">
              <li className="flex gap-2">
                <strong className="text-indigo-300">1</strong>
                <span>
                  Chrome 또는 Edge 브라우저에서 로그인 및 PIN 해제 후{' '}
                  <strong className="text-slate-200">마이페이지 → 보안 관리</strong>로 이동합니다.
                </span>
              </li>
              <li className="flex gap-2">
                <strong className="text-indigo-300">2</strong>
                <span>
                  <strong className="text-slate-200">백그라운드 푸시 알림</strong> 스위치를 켜고,
                  브라우저 상단의 알림 권한 팝업에서 <strong className="text-slate-200">허용</strong>을
                  선택합니다.
                </span>
              </li>
              <li className="flex gap-2">
                <strong className="text-indigo-300">3</strong>
                <span>
                  권한이 차단된 경우 주소창 왼쪽 사이트 설정 아이콘에서{' '}
                  <strong className="text-slate-200">알림 → 허용</strong>으로 변경 후 다시 켭니다.
                </span>
              </li>
            </ol>
            <p className="mt-3 border-t border-slate-800 pt-3 text-[11px] leading-4 text-slate-500">
              OS 설정에서 브라우저(Chrome/Edge) 알림이 켜져 있어야 바탕화면 배너가 표시됩니다.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-100">iPhone (Safari 홈 화면 앱)</h4>
              <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                iOS
              </span>
            </div>
            <ol className="mt-3 space-y-2.5 text-xs leading-5 text-slate-400">
              <li className="flex gap-2">
                <strong className="text-emerald-300">1</strong>
                <span>
                  Safari로 접속한 뒤 하단 <strong className="text-slate-200">공유 버튼 → 홈 화면에 추가</strong>로
                  앱을 설치하고 홈 화면의 <strong className="text-slate-200">회선 매니저</strong> 앱을
                  실행합니다.
                </span>
              </li>
              <li className="flex gap-2">
                <strong className="text-emerald-300">2</strong>
                <span>
                  <strong className="text-slate-200">마이페이지 → 보안 관리</strong>에서{' '}
                  <strong className="text-slate-200">백그라운드 푸시 알림</strong> 스위치를 켭니다.
                </span>
              </li>
              <li className="flex gap-2">
                <strong className="text-emerald-300">3</strong>
                <span>
                  iOS 알림 요청 팝업에서 <strong className="text-slate-200">허용</strong>을 누르면 앱이
                  종료된 상태에서도 배지·배너 푸시를 받을 수 있습니다.
                </span>
              </li>
            </ol>
            <p className="mt-3 border-t border-slate-800 pt-3 text-[11px] leading-4 text-slate-500">
              iPhone에서는 Safari 일반 탭이 아닌 홈 화면에 추가한 앱에서만 푸시 설정이 활성화됩니다.
            </p>
          </article>

          <article className="rounded-2xl border border-amber-500/35 bg-slate-900 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-100">안드로이드폰 (갤럭시)</h4>
              <span className="rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-300">
                Chrome 필수
              </span>
            </div>
            <ol className="mt-3 space-y-2.5 text-xs leading-5 text-slate-400">
              <li className="flex gap-2">
                <strong className="text-amber-300">1</strong>
                <span>
                  <strong className="text-slate-200">Chrome 브라우저</strong>로 접속한 뒤 오른쪽 위{' '}
                  <strong className="text-slate-200">⋮ → 홈 화면에 추가 → 설치(앱 설치)</strong>로
                  회선 매니저 앱을 설치합니다.
                </span>
              </li>
              <li className="flex gap-2">
                <strong className="text-amber-300">2</strong>
                <span>
                  설치한 <strong className="text-slate-200">회선 매니저 앱</strong>에서{' '}
                  <strong className="text-slate-200">마이페이지 → 보안 관리 → 백그라운드 푸시 알림</strong>{' '}
                  스위치를 켜고 안내 팝업에서 <strong className="text-slate-200">확인하고 켜기</strong>를
                  누릅니다.
                </span>
              </li>
              <li className="flex gap-2">
                <strong className="text-amber-300">3</strong>
                <span>
                  스마트폰 <strong className="text-slate-200">설정 → 애플리케이션 → 회선 관리자 → 알림</strong>을{' '}
                  <strong className="text-slate-200">허용</strong>으로 설정합니다. (Chrome 자체 알림은 꺼져
                  있어도 회선 관리자 앱 알림이 허용되어 있으면 수신됩니다.)
                </span>
              </li>
            </ol>
            <p className="mt-3 border-t border-slate-800 pt-3 text-[11px] leading-4 text-amber-300/90">
              * 삼성 인터넷으로 설치한 앱이나 카카오톡·네이버 인앱 브라우저에서는 푸시가 동작하지 않으니
              반드시 Chrome에서 설치한 앱을 이용해 주세요.
            </p>
          </article>
        </div>
        <div className="rounded-xl border border-sky-500/20 bg-sky-500/10 px-2.5 py-2.5 text-xs leading-5 text-sky-100/90">
          푸시 알림 배너를 클릭하면 앱 내 <strong className="text-white">알림 목록</strong>과 상세
          내용 확인 창이 바로 열리며, 상세 창 하단의 <strong className="text-white">삭제</strong> 버튼으로
          확인한 푸시 기록을 지울 수 있습니다. (같은 계정을 여러 기기에서 사용 시 기기마다 개별 on/off
          관리가 가능합니다.)
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Fingerprint className="h-4 w-4 text-emerald-400" />
          <h3 className="text-base font-bold text-slate-100">생체 인증 잠금 해제</h3>
        </div>
        <p className="text-xs leading-5 text-slate-400">
          Face ID · 지문 등 기기의 생체 인증을 등록해 두면 잠금 상태에서 매번 6자리 PIN을
          입력하지 않고도 빠르게 잠금을 해제할 수 있습니다.
        </p>
        <div className="grid gap-3 lg:grid-cols-3">
          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-100">1. 생체 인증 등록</h4>
              <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                설정
              </span>
            </div>
            <ol className="mt-3 space-y-2.5 text-xs leading-5 text-slate-400">
              <li className="flex gap-2">
                <strong className="text-emerald-300">1</strong>
                먼저 6자리 보안 PIN으로 잠금 해제를 완료합니다.
              </li>
              <li className="flex gap-2">
                <strong className="text-emerald-300">2</strong>
                <span>
                  좌측 사이드바(PC) 또는 햄버거 메뉴(모바일)의{' '}
                  <strong className="text-slate-200">마이페이지 → 보안 관리</strong>에서{' '}
                  <strong className="text-slate-200">생체 인증 잠금 해제</strong> 스위치를 켭니다.
                </span>
              </li>
              <li className="flex gap-2">
                <strong className="text-emerald-300">3</strong>
                기기의 Face ID · 지문 인증을 통과하면 등록이 완료됩니다.
              </li>
            </ol>
            <p className="mt-3 border-t border-slate-800 pt-3 text-[11px] leading-4 text-slate-500">
              플랫폼 생체 인증을 지원하지 않는 기기·브라우저에서는 스위치가 비활성화됩니다.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-100">2. 잠금 활성화 조건</h4>
              <span className="rounded-full bg-indigo-500/15 px-2 py-1 text-[10px] font-semibold text-indigo-300">
                동작 기준
              </span>
            </div>
            <ul className="mt-3 space-y-2.5 text-xs leading-5 text-slate-400">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span>
                  <strong className="text-slate-200">10분 미사용 자동 잠금:</strong> 마이페이지에서{' '}
                  <strong className="text-slate-200">10분 미사용 자동 잠금</strong>이 켜져
                  있고(기본값 꺼짐) 생체 인증이 등록된 상태에서 10분 이상 사용이 없으면 잠금이
                  활성화됩니다.
                </span>
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span>
                  <strong className="text-slate-200">앱 즉시 잠금 버튼:</strong> 좌측 사이드바(PC)
                  또는 햄버거 메뉴(모바일)의 <strong className="text-slate-200">앱 즉시 잠금</strong>{' '}
                  버튼을 눌러 즉시 잠금을 걸었을 때 활성화됩니다.
                </span>
              </li>
            </ul>
            <p className="mt-3 border-t border-slate-800 pt-3 text-[11px] leading-4 text-slate-500">
              자동 잠금이 꺼져 있으면 10분 미사용 잠금은 동작하지 않으며, 앱 즉시 잠금 버튼을
              눌렀을 때만 잠금 화면이 표시됩니다.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-100">3. 잠금 해제 및 PIN 전환</h4>
              <span className="rounded-full bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-300">
                폴백 지원
              </span>
            </div>
            <ul className="mt-3 space-y-2.5 text-xs leading-5 text-slate-400">
              <li className="flex gap-2">
                <Fingerprint className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  잠금 화면(<strong className="text-slate-200">회선 매니저 잠금 해제</strong>)에서{' '}
                  <strong className="text-slate-200">생체 인증으로 해제</strong>를 누르면 Face ID ·
                  지문으로 바로 해제됩니다.
                </span>
              </li>
              <li className="flex gap-2">
                <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>
                  생체 인증을 취소·실패하거나 PIN 입력을 원할 때는{' '}
                  <strong className="text-slate-200">PIN으로 해제</strong>를 눌러 기존 6자리
                  PIN으로 즉시 해제할 수 있습니다.
                </span>
              </li>
            </ul>
          </article>
        </div>
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-2.5 text-xs leading-5 text-slate-300">
          생체 인증은 기존 6자리 PIN 암호화 키를 대체하지 않으며, PIN 원문이나 복호화 키를 별도
          저장하지 않습니다. 앱을 완전히 종료한 뒤 처음 다시 실행하거나 다른 기기에서 로그인할
          때는 기존처럼 6자리 PIN으로 잠금을 해제해 주세요.
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-bold text-slate-100">페이지별 사용법</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {pages.map((page) => {
            const Icon = page.icon;
            return (
              <article
                key={page.title}
                className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3 sm:p-4"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                  <Icon className="h-4 w-4" />
                </div>
                <h4 className="mt-3 text-sm font-bold text-slate-100">{page.title}</h4>
                <p className="mt-1.5 text-xs leading-5 text-slate-400">{page.description}</p>
                <ul className="mt-3 space-y-1.5 border-t border-slate-800 pt-3">
                  {page.tips.map((tip) => (
                    <li key={tip} className="flex items-start gap-2 text-[11px] text-slate-400">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      {tip}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-bold text-slate-100">주요 기능 사용법</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <article
                key={feature.title}
                className="flex items-start gap-2.5 rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-100">{feature.title}</h4>
                  <p className="mt-1 text-xs leading-5 text-slate-400">{feature.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="grid gap-2.5 md:grid-cols-2">
        <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-3 sm:p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
            <LockKeyhole className="h-4 w-4" />
            보안 사용 팁
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-300">
            PIN은 안전하게 보관하고 다른 사람과 공유하지 마세요. PC 사이드바 또는 모바일 햄버거
            메뉴의 <strong className="text-slate-100">앱 즉시 잠금</strong>으로 세션을 바로 잠글
            수 있고, <strong className="text-slate-100">마이페이지</strong>에서 자동 잠금과 생체
            인증을 설정할 수 있습니다.
          </p>
        </div>
        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-3 sm:p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
            <Database className="h-4 w-4" />
            데이터 관리 팁
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-300">
            전체 회선 데이터 삭제, PIN 초기화, <strong className="text-slate-100">회원탈퇴</strong>는
            실행 즉시 데이터가 삭제되어 되돌릴 수 없습니다. 중요한 데이터를 변경하기 전{' '}
            <strong className="text-slate-100">마이페이지</strong>의 데이터 내보내기로 최신 JSON
            백업을 만들어 두세요.
          </p>
        </div>
      </section>
    </div>
  );
}
