import { defineConfig, Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function formatBuildVersion(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  const y = kst.getUTCFullYear()
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0')
  const d = String(kst.getUTCDate()).padStart(2, '0')
  const hh = String(kst.getUTCHours()).padStart(2, '0')
  const mm = String(kst.getUTCMinutes()).padStart(2, '0')
  const ss = String(kst.getUTCSeconds()).padStart(2, '0')
  return `${y}${m}${d}.${hh}${mm}${ss}`
}

const buildDate = new Date()
const appVersion = formatBuildVersion(buildDate)
const builtAt = buildDate.toISOString()

function versionManifestPlugin(): Plugin {
  const payload = JSON.stringify({ version: appVersion, builtAt }, null, 2)
  return {
    name: 'version-manifest',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqPath = (req.url || '').split('?')[0]
        if (reqPath.endsWith('/version.json') || reqPath === 'version.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(payload)
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      })
    },
  }
}

interface StaticSeoRouteSpec {
  fileName: string;
  canonicalPath: string;
  title: string;
  description: string;
  bodyHtml: string;
  schemaType: string;
}

const STATIC_SEO_ROUTES: StaticSeoRouteSpec[] = [
  {
    fileName: 'about.html',
    canonicalPath: '/about',
    title: '서비스 소개 | 회선 매니저',
    description:
      '핸드폰 약정 회선과 알뜰폰(쌀먹) 페이백 일정을 체계적으로 관리하는 회선 매니저의 주요 기능, 보안 구조, PWA 및 푸시 알림 지원 환경을 소개합니다.',
    schemaType: 'AboutPage',
    bodyHtml: `
      <main style="max-width:720px;margin:0 auto;padding:32px 20px;font-family:sans-serif;line-height:1.6;">
        <h1>서비스 소개 — 회선 매니저</h1>
        <p>여러 개의 휴대폰 약정 회선과 알뜰폰(쌀먹) 회선의 의무유지 기간, 요금제 하향 가능일, 공휴일 보정 페이백 일정과 월별 순수익을 한곳에서 관리하는 모바일·PWA 서비스입니다.</p>
        <h2>주요 기능</h2>
        <ul>
          <li>일반 약정 회선 관리: 의무유지·요금제 하향 D-Day, 예상 위약금 시뮬레이션, 순 유지비 계산</li>
          <li>알뜰폰(쌀먹) 페이백 정산: 일할 계산, 현금/비현금성 페이백 구분, 월별 수익 집계</li>
          <li>일정 당일 알림 &amp; 백그라운드 푸시: iPhone PWA 배지, Android Chrome·PC 웹 푸시 지원</li>
          <li>6자리 PIN 보안 · 생체 인증 · 전화번호 마스킹 이미지 공유 및 JSON 암호화 백업</li>
        </ul>
        <nav><a href="/">홈</a> | <a href="/guide">이용가이드</a> | <a href="/notice">공지사항</a></nav>
      </main>`,
  },
  {
    fileName: 'guide.html',
    canonicalPath: '/guide',
    title: '이용가이드 | 회선 매니저',
    description:
      '회선 매니저 시작 방법, 약정 회선·알뜰폰(쌀먹) 페이백 관리, 백그라운드 푸시 알림 및 생체 인증 잠금 해제 사용법을 안내합니다.',
    schemaType: 'WebPage',
    bodyHtml: `
      <main style="max-width:720px;margin:0 auto;padding:32px 20px;font-family:sans-serif;line-height:1.6;">
        <h1>이용가이드 — 회선 매니저</h1>
        <p>Google 로그인 후 6자리 PIN 설정, 약정 회선 및 알뜰폰(쌀먹) 페이백 등록, 백그라운드 푸시 알림(PC·iPhone·안드로이드 Chrome), Face ID/지문 잠금 해제 및 암호화 JSON 백업 방법을 안내합니다.</p>
        <nav><a href="/">홈</a> | <a href="/about">서비스 소개</a> | <a href="/notice">공지사항</a></nav>
      </main>`,
  },
  {
    fileName: 'notice.html',
    canonicalPath: '/notice',
    title: '공지사항 | 회선 매니저',
    description:
      '회선 매니저 서비스 안내, 6자리 PIN 보안 정책, JSON 백업 및 이용 시 유의사항 공지 목록입니다.',
    schemaType: 'CollectionPage',
    bodyHtml: `
      <main style="max-width:720px;margin:0 auto;padding:32px 20px;font-family:sans-serif;line-height:1.6;">
        <h1>공지사항 — 회선 매니저</h1>
        <p>회선 매니저 서비스 이용 안내, 6자리 PIN 데이터 보호 정책, 백업 권장 사항 및 계산 결과 확인 유의사항을 안내합니다.</p>
        <nav><a href="/">홈</a> | <a href="/about">서비스 소개</a> | <a href="/guide">이용가이드</a> | <a href="/privacy">개인정보처리방침</a></nav>
      </main>`,
  },
  {
    fileName: 'privacy.html',
    canonicalPath: '/privacy',
    title: '개인정보처리방침 | 회선 매니저',
    description:
      '회선 매니저의 개인정보 수집 항목, 이용 목적, 6자리 PIN 암호화 저장, 보유·파기 및 문의처 안내입니다.',
    schemaType: 'WebPage',
    bodyHtml: `
      <main style="max-width:720px;margin:0 auto;padding:32px 20px;font-family:sans-serif;line-height:1.6;">
        <h1>개인정보처리방침 — 회선 매니저</h1>
        <p>회선 매니저(https://phone.ckeis.com)는 Google 로그인 정보, 6자리 PIN으로 암호화된 회선 데이터, 선택적 백그라운드 푸시 토큰만 최소한으로 처리하며, 회원탈퇴 및 삭제 시 지체 없이 파기합니다. 문의: byongchanjeon@gmail.com</p>
        <nav><a href="/">홈</a> | <a href="/about">서비스 소개</a> | <a href="/guide">이용가이드</a> | <a href="/notice">공지사항</a></nav>
      </main>`,
  },
];

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderSeoRouteHtml(baseHtml: string, route: StaticSeoRouteSpec): string {
  const origin = 'https://phone.ckeis.com';
  const canonicalUrl = `${origin}${route.canonicalPath}`;
  const escapedTitle = escapeHtmlAttr(route.title);
  const escapedDesc = escapeHtmlAttr(route.description);

  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapedTitle}</title>`);
  html = html.replace(
    /<meta\s+name="description"[\s\S]*?content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${escapedDesc}" />`
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
    `<link rel="canonical" href="${canonicalUrl}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${escapedTitle}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"[\s\S]*?content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${escapedDesc}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:url" content="${canonicalUrl}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:title" content="${escapedTitle}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"[\s\S]*?content="[^"]*"\s*\/?>/,
    `<meta name="twitter:description" content="${escapedDesc}" />`
  );
  html = html.replace(
    /<script id="website-schema" type="application\/ld\+json">[\s\S]*?<\/script>\s*/,
    ''
  );
  html = html.replace(
    /<script id="page-schema" type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script id="page-schema" type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': route.schemaType,
      name: route.title,
      url: canonicalUrl,
      inLanguage: 'ko',
      description: route.description,
    })}</script>`
  );
  html = html.replace(
    /<noscript>[\s\S]*?<\/noscript>/,
    `<noscript>${route.bodyHtml}\n    </noscript>`
  );
  return html;
}

function seoStaticRoutesPlugin(): Plugin {
  return {
    name: 'seo-static-routes',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const indexAsset = bundle['index.html'];
      if (!indexAsset || indexAsset.type !== 'asset' || typeof indexAsset.source !== 'string') {
        return;
      }
      const baseHtml = indexAsset.source;

      for (const route of STATIC_SEO_ROUTES) {
        this.emitFile({
          type: 'asset',
          fileName: route.fileName,
          source: renderSeoRouteHtml(baseHtml, route),
        });
      }

      this.emitFile({
        type: 'asset',
        fileName: '404.html',
        source: baseHtml,
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  server: {
    allowedHosts: ['pm.ckeis.com', '.ckeis.com'],
  },
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'vendor-firebase';
          }
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          return undefined;
        },
      },
    },
  },
  plugins: [react(), tailwindcss(), versionManifestPlugin(), seoStaticRoutesPlugin()],
})
