import { ArrowLeft, Bell, LockKeyhole, Megaphone, Pencil } from 'lucide-react';
import { mergeInfoContent } from '../data/infoContent';
import { InfoContentItem } from '../types/infoContent';

interface NoticesViewProps {
  onBack: () => void;
  contentItems?: InfoContentItem[];
  isAdmin?: boolean;
  onManage?: () => void;
}

export function NoticesView({
  onBack,
  contentItems = [],
  isAdmin = false,
  onManage,
}: NoticesViewProps) {
  const notices = mergeInfoContent(contentItems, 'notice');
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
            공지사항 관리
          </button>
        )}
      </div>
      <section className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/15 to-slate-900 px-2.5 py-3.5 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-100">공지사항</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-400">
              서비스 이용에 필요한 안내와 보안·데이터 관리 정책을 확인할 수 있습니다.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3" aria-label="공지 목록">
        {notices.map((notice) => {
          const isCustom = !notice.id.startsWith('default-');
          return (
            <article
              key={notice.id}
              className="rounded-2xl border border-slate-800 bg-slate-900 px-2.5 py-3 sm:p-4"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300">
                  <Megaphone className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-indigo-500/15 px-2 py-1 text-[11px] font-semibold text-indigo-300">
                      {notice.category || (isCustom ? '공지사항' : '서비스 안내')}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {isCustom
                        ? new Date(notice.updatedAt).toLocaleDateString('ko-KR')
                        : '상시'}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-100 sm:text-base">
                    {notice.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-6 text-slate-400 sm:text-sm">
                    {notice.content}
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-2.5 py-2.5 text-xs leading-5 text-slate-400">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        계산 결과는 입력한 조건을 기준으로 한 관리용 예상치입니다. 실제 요금, 위약금, 지급일은
        통신사·판매처의 계약 및 청구 내역을 우선해 확인하세요.
      </div>
    </div>
  );
}
