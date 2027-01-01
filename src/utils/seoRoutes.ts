import type { ActiveTab } from '../components/DashboardView';

export const SITE_ORIGIN = 'https://phone.ckeis.com';
export const SITE_NAME = '회선 매니저';

export interface SeoRouteMeta {
  tab: ActiveTab;
  path: string;
  title: string;
  description: string;
}

export const PUBLIC_SEO_ROUTES: Record<
  'dashboard' | 'notices' | 'guide' | 'about' | 'privacy',
  SeoRouteMeta
> = {
  dashboard: {
    tab: 'dashboard',
    path: '/',
    title: '회선 매니저 — 핸드폰 & 알뜰폰(쌀먹) 회선관리',
    description:
      '약정 회선 의무유지·요금제 하향·위약금 계산과 알뜰폰(쌀먹) 페이백 일정·수익 정산을 한곳에서 관리하는 모바일·PWA 회선 관리 웹 앱입니다.',
  },
  notices: {
    tab: 'notices',
    path: '/notice',
    title: '공지사항 | 회선 매니저',
    description:
      '회선 매니저 서비스 안내, 6자리 PIN 보안 정책, JSON 백업 및 이용 시 유의사항 공지 목록입니다.',
  },
  guide: {
    tab: 'guide',
    path: '/guide',
    title: '이용가이드 | 회선 매니저',
    description:
      '회선 매니저 시작 방법, 약정 회선·알뜰폰(쌀먹) 페이백 관리, 백그라운드 푸시 알림 및 생체 인증 잠금 해제 사용법을 안내합니다.',
  },
  about: {
    tab: 'about',
    path: '/about',
    title: '서비스 소개 | 회선 매니저',
    description:
      '핸드폰 약정 회선과 알뜰폰(쌀먹) 페이백 일정을 체계적으로 관리하는 회선 매니저의 주요 기능, 보안 구조, PWA 및 푸시 알림 지원 환경을 소개합니다.',
  },
  privacy: {
    tab: 'privacy',
    path: '/privacy',
    title: '개인정보처리방침 | 회선 매니저',
    description:
      '회선 매니저의 개인정보 수집 항목, 이용 목적, 6자리 PIN 암호화 저장, 보유·파기 및 문의처 안내입니다.',
  },
};

export function resolvePublicTabFromPathname(pathname: string): ActiveTab | null {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (normalized === '/notice' || normalized === '/notices' || normalized === '/notice.html') {
    return 'notices';
  }
  if (normalized === '/guide' || normalized === '/guide.html') {
    return 'guide';
  }
  if (normalized === '/about' || normalized === '/about.html') {
    return 'about';
  }
  if (normalized === '/privacy' || normalized === '/privacy.html') {
    return 'privacy';
  }
  return null;
}

export function getRoutePathForTab(tab: ActiveTab): string {
  if (tab === 'notices') return '/notice';
  if (tab === 'guide') return '/guide';
  if (tab === 'about') return '/about';
  if (tab === 'privacy') return '/privacy';
  return '/';
}

function upsertMetaTag(
  selector: string,
  createAttrs: Record<string, string>,
  content: string
): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    for (const [k, v] of Object.entries(createAttrs)) {
      el.setAttribute(k, v);
    }
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applySeoMetadataForTab(tab: ActiveTab): void {
  if (typeof document === 'undefined') return;
  const meta =
    tab === 'notices'
      ? PUBLIC_SEO_ROUTES.notices
      : tab === 'guide'
        ? PUBLIC_SEO_ROUTES.guide
        : tab === 'about'
          ? PUBLIC_SEO_ROUTES.about
          : tab === 'privacy'
            ? PUBLIC_SEO_ROUTES.privacy
            : PUBLIC_SEO_ROUTES.dashboard;

  const canonicalUrl = `${SITE_ORIGIN}${meta.path}`;
  document.title = meta.title;

  upsertMetaTag('meta[name="description"]', { name: 'description' }, meta.description);
  upsertMetaTag('meta[property="og:title"]', { property: 'og:title' }, meta.title);
  upsertMetaTag(
    'meta[property="og:description"]',
    { property: 'og:description' },
    meta.description
  );
  upsertMetaTag('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);
}
