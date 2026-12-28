import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Coins,
  Fingerprint,
  HelpCircle,
  LockKeyhole,
  Share2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { ActiveTab } from './DashboardView';

interface AboutViewProps {
  onBack: () => void;
  onNavigate?: (tab: ActiveTab) => void;
  showBackButton?: boolean;
  loginSlot?: ReactNode;
  infoPreviewSlot?: ReactNode;
}

const CORE_FEATURES = [
  {
    icon: Smartphone,
    accent: 'bg-indigo-500/15 text-indigo-300',
    title: '일반 약정 회선 통합 관리',
    description:
      'SKT·KT·LGU+ 및 알뜰폰 약정 회선의 개통일, 의무유지 만료일, 요금제 하향 가능일, 공시지원금/선택약정 위약금과 부가서비스 일정을 자동으로 계산합니다.',
    points: [
      '요금제 하향일·의무유지·약정 만료 D-Day 뱃지 표시',
      '해지 예정일 기준 예상 위약금 & 순 유지비 시뮬레이션',
      '유사 조건 회선 빠른 복사 등록 및 맞춤 정렬',
    ],
  },
  {
    icon: Coins,
    accent: 'bg-emerald-500/15 text-emerald-300',
    title: '알뜰폰(쌀먹) 페이백 & 수익 정산',
    description:
      '가입일 기준 일할 요금, 유심비, 월별·특정일 페이백과 상품권·포인트 등 비현금성 혜택을 구분해 월별 순 현금흐름과 예상 순수익을 한눈에 계산합니다.',
    points: [
      '주말·공휴일 보정 페이백 지급 예정일 자동 산출',
      '7일 이내 페이백 임박 일정 대시보드 즉시 확인',
      '지급 완료 체크를 통한 월별 실수령/미수령 집계',
    ],
  },
  {
    icon: Bell,
    accent: 'bg-sky-500/15 text-sky-300',
    title: '오전 8시 일정 알림 & 백그라운드 푸시',
    description:
      '요금제 변경일, 회선 유지 종료일, 페이백 지급 당일 오전 8시에 맞춰 앱 내 알림 및 백그라운드 푸시로 일정을 빠짐없이 알려드립니다.',
    points: [
      '개인정보(번호·금액·메모) 없이 일정 건수만 비식별 푸시',
      'iPhone PWA 홈 화면 아이콘 배지 & Android Chrome 웹 푸시 지원',
      '알림 클릭 시 해당 회선 상세 정보 바로 이동',
    ],
  },
  {
    icon: ShieldCheck,
    accent: 'bg-amber-500/15 text-amber-300',
    title: '6자리 PIN 암호화 · 생체 인증 · 마스킹 공유',
    description:
      'Google 로그인 시 본인이 설정한 6자리 PIN으로 모든 회선 데이터를 암호화해 저장하며, 생체 인증 잠금 해제와 개인정보 마스킹 이미지 공유를 지원합니다.',
    points: [
      '6자리 PIN 기반 데이터 암호화 및 암호화 JSON 백업/복원',
      'Face ID / 지문 생체 인증 및 10분 미사용 자동 잠금',
      '공유 이미지 생성 시 전화번호·명의자·메모 자동 마스킹',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: '회선 매니저는 무료로 이용할 수 있나요?',
    a: '네. 일반 약정 회선 관리, 알뜰폰(쌀먹) 페이백 정산, 암호화 백업, 일정 알림과 백그라운드 푸시 기능 모두 무료로 이용할 수 있습니다.',
  },
  {
    q: '등록한 전화번호나 페이백 정보는 안전하게 보호되나요?',
    a: 'Google 로그인 후 설정하는 6자리 PIN으로 회선 데이터를 암호화해 저장합니다. 백그라운드 일정 푸시 알림도 전화번호·금액·메모 없이 날짜별 일정 건수만 전달합니다.',
  },
  {
    q: 'iPhone과 갤럭시에서 앱처럼 설치해 쓸 수 있나요?',
    a: '네. PWA(Progressive Web App)를 지원하여 iPhone Safari의 "홈 화면에 추가" 또는 Android Chrome의 "앱 설치"로 전체 화면 앱처럼 실행할 수 있습니다.',
  },
  {
    q: '계정이나 기기를 바꿀 때 데이터를 옮길 수 있나요?',
    a: 'Google 계정으로 로그인하면 클라우드에 암호화된 회선 데이터가 동기화되며, 마이페이지에서 PIN으로 암호화된 JSON 백업 파일을 내보내거나 가져올 수도 있습니다.',
  },
];

export function AboutView({
  onBack,
  onNavigate,
  showBackButton = true,
  loginSlot,
  infoPreviewSlot,
}: AboutViewProps) {
  const heroCard = (
    <header className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/15 via-slate-900 to-emerald-500/10 p-5 sm:p-8 flex flex-col justify-center">
      <div className="flex items-start gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
          <Smartphone className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
            핸드폰 &amp; 알뜰폰(쌀먹) 회선 관리 서비스
          </span>
          <h1 className="text-xl font-bold text-slate-100 sm:text-2xl">
            회선 매니저 — 약정 일정과 페이백을 한눈에
          </h1>
          <p className="max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            여러 개의 휴대폰 약정 회선과 알뜰폰(쌀먹) 회선을 운영하다 보면 요금제 하향일,
            의무유지 기간, 공휴일이 낀 페이백 지급일을 놓치기 쉽습니다. 회선 매니저는 복잡한
            일정 계산과 월별 수익 정산, 오전 8시 알림과 6자리 PIN 보안을 한 화면에 통합해
            제공하는 모바일 최적화 웹·PWA 서비스입니다.
          </p>
        </div>
      </div>
    </header>
  );

  return (
    <article className="w-full space-y-6">
      {(showBackButton || onNavigate) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {showBackButton ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
              돌아가기
            </button>
          ) : (
            <div className="text-xs font-semibold text-slate-400">
              로그인 후 내 회선 데이터와 일정 알림을 이용할 수 있습니다
            </div>
          )}
          <nav aria-label="관련 안내 페이지" className="flex items-center gap-2">
            <a
              href="/guide"
              onClick={(e) => {
                if (!onNavigate) return;
                e.preventDefault();
                onNavigate('guide');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
              이용가이드
            </a>
            <a
              href="/notice"
              onClick={(e) => {
                if (!onNavigate) return;
                e.preventDefault();
                onNavigate('notices');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Bell className="h-3.5 w-3.5 text-indigo-400" />
              공지사항
            </a>
          </nav>
        </div>
      )}

      {loginSlot ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 flex">{heroCard}</div>
          <div className="lg:col-span-5 flex">{loginSlot}</div>
        </div>
      ) : (
        heroCard
      )}

      {infoPreviewSlot}

      <section className="grid gap-4 md:grid-cols-2" aria-label="주요 기능 소개">
        {CORE_FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <section
              key={feature.title}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${feature.accent}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h2 className="text-sm font-bold text-slate-100 sm:text-base">{feature.title}</h2>
              </div>
              <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                {feature.description}
              </p>
              <ul className="space-y-1.5 pt-1 text-xs text-slate-400">
                {feature.points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </section>

      <section
        className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 space-y-4"
        aria-label="지원 환경 및 빠른 요약"
      >
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100 sm:text-base">
          <CalendarClock className="h-4 w-4 text-indigo-400" />
          지원 환경 및 주요 편의 기능
        </h2>
        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-1">
            <div className="font-semibold text-slate-100 flex items-center gap-1.5">
              <Fingerprint className="h-3.5 w-3.5 text-emerald-400" />
              멀티 기기 &amp; 생체 인증
            </div>
            <p className="text-slate-400 leading-relaxed">
              PC 웹과 iPhone·안드로이드 PWA를 모두 지원하며 기기별 Face ID / 지문 잠금 해제를
              등록할 수 있습니다.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-1">
            <div className="font-semibold text-slate-100 flex items-center gap-1.5">
              <Share2 className="h-3.5 w-3.5 text-sky-400" />
              안전한 이미지 공유
            </div>
            <p className="text-slate-400 leading-relaxed">
              선택한 회선이나 상세 내역을 이미지로 저장·공유할 때 전화번호 중간 자리와 메모를
              자동으로 마스킹합니다.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-1">
            <div className="font-semibold text-slate-100 flex items-center gap-1.5">
              <LockKeyhole className="h-3.5 w-3.5 text-amber-400" />
              PIN 암호화 백업 · 복원
            </div>
            <p className="text-slate-400 leading-relaxed">
              언제든지 6자리 PIN으로 암호화된 JSON 백업 파일을 저장하고 동일 PIN 확인 후
              복원할 수 있습니다.
            </p>
          </div>
        </div>
      </section>

      <section
        className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 space-y-4"
        aria-label="자주 묻는 질문"
      >
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100 sm:text-base">
          <HelpCircle className="h-4 w-4 text-emerald-400" />
          자주 묻는 질문 (FAQ)
        </h2>
        <div className="divide-y divide-slate-800">
          {FAQ_ITEMS.map((item) => (
            <div key={item.q} className="py-3 first:pt-0 last:pb-0 space-y-1">
              <h3 className="text-xs font-semibold text-slate-100 sm:text-sm">Q. {item.q}</h3>
              <p className="text-xs leading-relaxed text-slate-400 sm:text-sm">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          지금 바로 Google 로그인으로 내 회선을 등록하거나 이용가이드에서 상세 사용법을 확인해
          보세요.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/"
            onClick={(e) => {
              if (!onNavigate) return;
              e.preventDefault();
              if (loginSlot) {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                onNavigate('dashboard');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            {loginSlot ? '위로 가서 로그인하기' : '시작하기'}
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
          <a
            href="/guide"
            onClick={(e) => {
              if (!onNavigate) return;
              e.preventDefault();
              onNavigate('guide');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            이용가이드 보기
          </a>
        </div>
      </footer>
    </article>
  );
}
