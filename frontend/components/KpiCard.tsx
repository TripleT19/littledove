import { ReactNode } from 'react';

const TONES = {
  brand:   'from-brand-600 to-brand-500',
  accent:  'from-accent-500 to-accent-400',
  emerald: 'from-emerald-500 to-emerald-400',
  amber:   'from-amber-500 to-amber-400',
};

export function KpiCard({
  label,
  value,
  sub,
  tone = 'brand',
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  tone?: keyof typeof TONES;
  icon?: ReactNode;
}) {
  return (
    <div className="card card-hover relative overflow-hidden">
      <div
        className={`absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${TONES[tone]} opacity-[0.08]`}
      />
      <div className="flex items-start justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </span>
        {icon && (
          <span
            className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${TONES[tone]} text-white shadow-md`}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 text-2xl font-bold text-slate-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}