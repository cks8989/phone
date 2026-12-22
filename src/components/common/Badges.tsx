import {
  CarrierLineStatus,
  CarrierNetworkType,
  CarrierType,
  MvnoLineStatus,
} from '../../types/line';
import { formatDDayLabel, getRemainingDays } from '../../utils/date';

interface CarrierBadgeProps {
  carrier: CarrierType;
  mvnoCarrierName?: string;
  mvnoNetwork?: CarrierNetworkType;
}

export function CarrierBadge({ carrier, mvnoCarrierName, mvnoNetwork }: CarrierBadgeProps) {
  const styles: Record<CarrierType, string> = {
    SKT: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    KT: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    'LGU+': 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    알뜰폰: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  };

  if (carrier === '알뜰폰') {
    const label = mvnoCarrierName?.trim() || '알뜰폰';
    return (
      <span className="inline-flex items-center gap-1">
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border ${styles['알뜰폰']}`}
        >
          {label}
        </span>
        {mvnoNetwork && (
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium border ${styles[mvnoNetwork]}`}
          >
            {mvnoNetwork}망
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border ${styles[carrier]}`}
    >
      {carrier}
    </span>
  );
}

export function StatusBadge({ status }: { status: CarrierLineStatus | MvnoLineStatus }) {
  const styles: Record<CarrierLineStatus | MvnoLineStatus, string> = {
    유지중: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    정지: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    지급대기: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    지급완료: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    해지완료: 'bg-slate-800 text-slate-400 border-slate-700',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

interface DDayBadgeProps {
  date: string;
  label?: string;
  muted?: boolean;
}

export function DDayBadge({ date, label, muted = false }: DDayBadgeProps) {
  if (!date) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
        {label ? `${label}: ` : ''}미지정
      </span>
    );
  }

  const remaining = getRemainingDays(date);
  const dDayText = formatDDayLabel(remaining);

  let badgeColor = 'bg-slate-800 text-slate-300 border-slate-700';
  if (muted || remaining < 0) {
    badgeColor = 'bg-slate-800 text-slate-400 border-slate-700';
  } else if (remaining <= 7) {
    badgeColor = 'bg-rose-500/15 text-rose-300 border-rose-500/30 font-semibold';
  } else if (remaining <= 30) {
    badgeColor = 'bg-amber-500/15 text-amber-300 border-amber-500/30 font-semibold';
  } else {
    badgeColor = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  }

  return (
    <div className="inline-flex items-center flex-wrap gap-1.5 text-xs">
      {label && <span className="text-slate-400">{label}</span>}
      <span className="font-mono text-slate-200">{date}</span>
      <span className={`px-1.5 py-0.5 rounded border text-[11px] leading-none ${badgeColor}`}>
        {dDayText}
      </span>
    </div>
  );
}
