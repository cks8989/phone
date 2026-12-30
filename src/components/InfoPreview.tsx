import { ArrowRight, Bell, BookOpen, CheckCircle2 } from 'lucide-react';
import type { ActiveTab } from './DashboardView';
import { mergeInfoContent } from '../data/infoContent';
import { InfoContentItem } from '../types/infoContent';

interface InfoPreviewProps {
  onNavigate: (tab: ActiveTab) => void;
  contentItems?: InfoContentItem[];
  maxItems?: number;
}

export function InfoPreview({
  onNavigate,
  contentItems = [],
  maxItems = 3,
}: InfoPreviewProps) {
  const sections = [
    {
      id: 'notices' as const,
      href: '/notice',
      title: '공지사항',
      icon: Bell,
      items: mergeInfoContent(contentItems, 'notice')
        .slice(0, maxItems)
        .map((item) => item.title),
      accent: 'text-indigo-300 bg-indigo-500/15',
    },
    {
      id: 'guide' as const,
      href: '/guide',
      title: '이용가이드',
      icon: BookOpen,
      items: mergeInfoContent(contentItems, 'guide')
        .slice(0, maxItems)
        .map((item) => item.title),
      accent: 'text-emerald-300 bg-emerald-500/15',
    },
  ];

  return (
    <section className="grid gap-3 lg:grid-cols-2" aria-label="공지사항 및 이용가이드">
      {sections.map((section) => {
        const Icon = section.icon;
        return (
          <article
            key={section.id}
            className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3 sm:p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100 sm:text-base">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${section.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                {section.title}
              </h2>
              <a
                href={section.href}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(section.id);
                }}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-400 hover:text-indigo-300"
              >
                전체보기
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <ul className="mt-3 divide-y divide-slate-800">
              {section.items.map((item) => (
                <li key={item} className="flex items-center gap-2 py-2 text-xs sm:text-sm">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <a
                    href={section.href}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(section.id);
                    }}
                    className="min-w-0 flex-1 truncate text-left text-slate-300 hover:text-slate-100"
                    title={item}
                  >
                    {item}
                  </a>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </section>
  );
}
