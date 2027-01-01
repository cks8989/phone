import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Coins,
  HelpCircle,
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
    title: '일반 약정 회선 관리',
    description:
      '개통일·유지기간·지원금 조건만 입력하면 의무유지 만료일, 요금제 하향일, 예상 위약금을 자동 계산합니다.',
    points: [
      '요금제 하향일·의무유지·약정 만료 D-Day 표시',
      '해지 예정일 기준 예상 위약금·순 유지비 시뮬레이션',
    ],
  },
  {
    icon: Coins,
    accent: 'bg-emerald-500/15 text-emerald-300',
    title: '쌀먹 · 페이백 수익 정산',
    description:
      '일할 요금과 유심비, 공휴일 보정 페이백 지급일을 반영해 월별 순 현금흐름과 예상 순수익을 계산합니다.',
    points: [
      '7일 이내 페이백 임박 일정 대시보드 즉시 확인',
      '현금·포인트/상품권 구분 및 수령 여부 체크',
    ],
  },
  {
    icon: ShieldCheck,
    accent: 'bg-sky-500/15 text-sky-300',
    title: '알림 · PIN 보안 · PWA',
    description:
      '일정 당일 알림·푸시와 6자리 PIN 암호화, 생체 인증, 개인정보 마스킹 이미지 공유를 지원합니다.',
    points: [
      'iPhone PWA·Android Chrome·PC 백그라운드 푸시 지원',
      'Face ID/지문 잠금 해제 및 암호화 JSON 백업·복원',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: '무료로 이용할 수 있나요?',
    a: '네. 약정 회선 관리, 쌀먹 페이백 정산, 암호화 백업, 일정·푸시 알림 기능을 모두 무료로 사용할 수 있습니다.',
  },
  {
    q: '등록한 회선 정보는 안전하게 보호되나요?',
    a: 'Google 로그인 후 본인이 설정한 6자리 PIN으로 암호화해 저장하며, 푸시 알림에는 전화번호·금액 등 개인정보가 포함되지 않습니다.',
  },
  {
    q: '모바일에서 앱처럼 설치할 수 있나요?',
    a: 'iPhone Safari의 "홈 화면에 추가" 또는 Android Chrome의 "앱 설치"로 전체 화면 PWA 앱으로 사용할 수 있습니다.',
  },
  {
    q: '기기를 변경해도 데이터가 유지되나요?',
    a: 'Google 계정으로 로그인하면 클라우드에 암호화된 데이터가 동기화되며, 마이페이지에서 암호화 JSON 백업도 내보낼 수 있습니다.',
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
    <header className="w-full rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/15 via-slate-900 to-emerald-500/10 px-3 py-4 sm:p-5 flex flex-col justify-between gap-3.5">
      <div className="space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold text-indigo-300">
          <Smartphone className="h-3.5 w-3.5" />
          핸드폰 &amp; 알뜰폰(쌀먹) 통합 관리
        </span>
        <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl leading-snug">
          회선 매니저 — 약정 일정과 페이백을 한눈에
        </h1>
        <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
          여러 개의 휴대폰 약정 회선과 알뜰폰 회선의 요금제 하향일, 의무유지 기간, 페이백
          지급일과 월별 순수익을 한곳에서 체계적으로 관리할 수 있는 모바일·PWA 웹 서비스입니다.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300">
          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
          D-Day · 위약금 자동 계산
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300">
          <CheckCircle2 className="h-3 w-3 text-sky-400" />
          일정·백그라운드 푸시 알림
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300">
          <CheckCircle2 className="h-3 w-3 text-indigo-400" />
          6자리 PIN · 생체 인증
        </span>
      </div>
    </header>
  );

  return (
    <article className="w-full space-y-4">
      {showBackButton && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            돌아가기
          </button>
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-7 flex">{heroCard}</div>
          <div className="lg:col-span-5 flex">{loginSlot}</div>
        </div>
      ) : (
        heroCard
      )}

      <section className="grid gap-3 md:grid-cols-3" aria-label="주요 기능 소개">
        {CORE_FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <section
              key={feature.title}
              className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3.5 sm:p-4 flex flex-col justify-between space-y-2.5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${feature.accent}`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-100 sm:text-base">{feature.title}</h2>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">{feature.description}</p>
              </div>
              <ul className="space-y-1.5 pt-2 border-t border-slate-800/80 text-xs text-slate-400">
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

      {infoPreviewSlot}

      <section
        className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3.5 sm:p-4 space-y-3"
        aria-label="자주 묻는 질문"
      >
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100 sm:text-base">
          <HelpCircle className="h-4 w-4 text-emerald-400" />
          자주 묻는 질문
        </h2>
        <div className="grid gap-2.5 md:grid-cols-2">
          {FAQ_ITEMS.map((item) => (
            <div
              key={item.q}
              className="rounded-xl border border-slate-800/90 bg-slate-950/60 px-2.5 py-3 space-y-1.5"
            >
              <h3 className="text-xs font-semibold text-slate-100 sm:text-sm">Q. {item.q}</h3>
              <p className="text-xs leading-relaxed text-slate-400">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {!loginSlot && (
        <footer className="rounded-2xl border border-slate-800 bg-slate-900/70 px-2.5 py-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-xs text-slate-400">
            대시보드로 돌아가 회선을 관리하거나 이용가이드에서 상세 사용법을 확인해 보세요.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/"
              onClick={(e) => {
                if (!onNavigate) return;
                e.preventDefault();
                onNavigate('dashboard');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              대시보드 가기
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
      )}

      <div className="flex items-center justify-center pt-1 pb-2 text-[11px] text-slate-500">
        <a
          href="/privacy"
          onClick={(e) => {
            if (!onNavigate) return;
            e.preventDefault();
            onNavigate('privacy');
          }}
          className="hover:text-slate-300 underline underline-offset-2 transition-colors"
        >
          개인정보처리방침
        </a>
      </div>
    </article>
  );
}
