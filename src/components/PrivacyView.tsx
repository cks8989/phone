import { ArrowLeft, Database, Lock, Mail, ShieldCheck } from 'lucide-react';

interface PrivacyViewProps {
  onBack: () => void;
}

const PRIVACY_SECTIONS = [
  {
    title: '제1조. 수집하는 개인정보 항목 및 수집 방법',
    items: [
      'Google 로그인(필수): 이름, 이메일 주소, 프로필 사진, 계정 고유 식별자(UID)',
      '서비스 이용 데이터(선택·사용자 입력): 일반 약정 회선 및 알뜰폰(쌀먹) 회선 정보(통신사, 전화번호, 요금제, 유지기간, 페이백 일정, 메모 등) — 브라우저에서 본인의 6자리 PIN으로 암호화되어 저장됩니다.',
      '백그라운드 푸시 알림(선택): 기기 푸시 토큰(FCM Token) 및 날짜별 일정 건수(전화번호·금액·메모 미포함)',
      '버그 제보·수정 요청(선택): 사용자가 작성한 제목, 내용, 상태 및 답변 이력',
      '브라우저 로컬 저장(localStorage): 테마, 정렬 기준, 모바일 화면 설정, 알림 읽음 상태, 푸시·생체인증 설정 여부',
    ],
  },
  {
    title: '제2조. 개인정보의 수집 및 이용 목적',
    items: [
      'Google 계정 기반 사용자 식별 및 계정별 데이터 분리 저장·동기화',
      '회선 약정·의무유지·요금제 하향·페이백 일정 관리 및 위약금·수익 계산 제공',
      '사용자가 허용한 경우 일정 요약(비식별 건수), 공지사항, 제보 답변의 백그라운드 푸시 알림 발송',
      '버그 제보·기능 수정 요청 확인 및 답변 처리',
    ],
  },
  {
    title: '제3조. 보유 및 이용 기간과 파기 절차',
    items: [
      '이용자의 회선 데이터는 회원탈퇴 또는 전체 회선 삭제 시까지 보관하며, 삭제·탈퇴 실행 시 지체 없이 파기합니다.',
      '백그라운드 푸시 알림을 끄거나 만료된 토큰이 감지되면 기기 푸시 토큰을 삭제하며, 지난 예약 알림 큐(7일 경과)는 자동 정리됩니다.',
      '로컬 저장 데이터는 사용자가 브라우저 사이트 데이터를 삭제하거나 로그아웃·초기화할 때 제거됩니다.',
    ],
  },
  {
    title: '제4조. 개인정보의 제3자 제공 및 처리 위탁',
    items: [
      '회선 매니저는 이용자의 개인정보를 외부 제3자에게 판매하거나 마케팅 목적으로 제공하지 않습니다.',
      '서비스 제공을 위해 Google Firebase(Authentication, Cloud Firestore, Cloud Messaging) 클라우드 인프라를 이용합니다.',
      '정적 웹 호스팅 및 비식별 알림 발송 자동화를 위해 GitHub Pages, GitHub Actions 및 Google Apps Script를 이용합니다. (푸시 발송 시 전화번호·금액 등 민감 회선 내용은 포함되지 않습니다.)',
    ],
  },
  {
    title: '제5조. 개인정보의 안전성 확보 조치',
    items: [
      '모든 회선 상세 정보는 이용자가 설정한 6자리 PIN 기반의 브라우저 측 암호화 후 저장됩니다.',
      '모든 데이터 전송 구간은 HTTPS(TLS) 암호화를 적용합니다.',
      '개인정보 보호를 위해 백그라운드 푸시 알림에는 비식별 요약 정보만 사용하며, 이미지 공유 기능에는 전화번호 및 메모 마스킹(#)을 지원합니다.',
      '마이페이지에서 10분 미사용 자동 잠금, 앱 즉시 잠금, 생체 인증 잠금 해제 옵션을 제공합니다.',
    ],
  },
  {
    title: '제6조. 이용자의 권리 및 행사 방법',
    items: [
      '이용자는 언제든지 마이페이지에서 암호화된 JSON 백업 내보내기, 전체 회선 데이터 삭제, 백그라운드 푸시 알림 해제, 회원탈퇴를 직접 수행할 수 있습니다.',
      '기타 개인정보 관련 열람·정정·삭제 문의는 아래 문의처로 연락해 주세요.',
    ],
  },
];

export function PrivacyView({ onBack }: PrivacyViewProps) {
  return (
    <article className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          돌아가기
        </button>
      </div>

      <section className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/15 to-slate-900 px-2.5 py-3.5 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">개인정보처리방침</h1>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-400">
              회선 매니저(https://phone.ckeis.com)는 이용자의 개인정보를 소중하게 생각하며,
              최소한의 정보만 수집·보관하고 안전하게 보호합니다.
            </p>
            <p className="mt-1.5 text-[11px] text-emerald-300/90">시행일자: 2027년 1월 1일</p>
          </div>
        </div>
      </section>

      <section className="grid gap-2.5 sm:grid-cols-2" aria-label="핵심 보호 원칙">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3 sm:p-4 flex items-start gap-2.5">
          <Lock className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-slate-100">6자리 PIN 암호화 저장</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              입력하신 회선 정보는 브라우저에서 본인의 6자리 PIN으로 암호화되어 저장되며,
              PIN을 분실하면 기존 암호화 데이터는 복구할 수 없습니다.
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3 sm:p-4 flex items-start gap-2.5">
          <Database className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-slate-100">비식별 알림 및 직접 통제</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              푸시 알림에는 전화번호·금액 등 개인정보가 포함되지 않으며, 마이페이지에서 언제든
              백업·전체삭제·회원탈퇴를 진행할 수 있습니다.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3" aria-label="개인정보처리방침 상세">
        {PRIVACY_SECTIONS.map((section) => (
          <div
            key={section.title}
            className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3 sm:p-4 space-y-2"
          >
            <h2 className="text-sm font-bold text-slate-100">{section.title}</h2>
            <ul className="space-y-1.5 text-xs sm:text-sm leading-relaxed text-slate-400 list-disc pl-5">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <footer className="rounded-2xl border border-slate-800 bg-slate-900/70 px-2.5 py-3 sm:p-4 space-y-1.5">
        <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <Mail className="h-4 w-4 text-emerald-400" />
          제7조. 개인정보 보호 문의처
        </h2>
        <p className="text-xs leading-relaxed text-slate-400">
          운영자(회선 매니저):{' '}
          <a
            href="mailto:byongchanjeon@gmail.com"
            className="text-indigo-300 underline hover:text-indigo-200"
          >
            byongchanjeon@gmail.com
          </a>
        </p>
        <p className="text-[11px] text-slate-500">
          본 방침은 서비스 기능 및 관련 법령 변경에 따라 수정될 수 있으며, 변경 시 공지사항을
          통해 안내합니다.
        </p>
      </footer>
    </article>
  );
}
