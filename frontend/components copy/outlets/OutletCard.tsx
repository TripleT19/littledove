import Link from 'next/link';
import Image from 'next/image';
import {
  MapPin, Clock, Utensils, Coffee, CakeSlice, ArrowUpRight, Store,
} from 'lucide-react';
import { fmtMoney } from '@/lib/utils';
import { safeSlug } from '@/lib/slug';
import type { OutletSummary, OpeningHours } from '@/lib/types';

const TYPE_ICON: Record<string, React.ElementType> = {
  restaurant: Utensils,
  cafe:       Coffee,
  bakery:     CakeSlice,
  cafeteria:  Utensils,
  default:    Store,
};

const TYPE_LABEL: Record<string, string> = {
  restaurant: 'Restaurant',
  cafe:       'Café',
  bakery:     'Bakery',
  cafeteria:  'Cafeteria',
};

const TYPE_ACCENT: Record<string, string> = {
  restaurant: 'from-orange-500 to-rose-500',
  cafe:       'from-amber-500 to-orange-500',
  bakery:     'from-rose-400 to-pink-500',
  cafeteria:  'from-sky-500 to-emerald-500',
  default:    'from-sky-500 to-emerald-500',
};

function todayHoursFromList(hours?: OpeningHours[] | null): OpeningHours | null {
  if (!hours?.length) return null;
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long' });
  return hours.find((h) => h.day === today) ?? null;
}

function isOpenNow(hours: OpeningHours | null): boolean {
  if (!hours || hours.closed) return false;
  if (!hours.open || !hours.close) return false;

  const now = new Date();
  const [oh, om] = hours.open.split(':').map(Number);
  const [ch, cm] = hours.close.split(':').map(Number);

  const open  = new Date(); open.setHours(oh, om, 0, 0);
  const close = new Date(); close.setHours(ch, cm, 0, 0);

  if (close < open) return now >= open || now <= close;
  return now >= open && now <= close;
}

export function OutletCard({ outlet }: { outlet: OutletSummary }) {
  /* ── Slug must come from the API response ──────────────── */
  const slug = safeSlug(outlet.slug);
  if (!slug) return null; // don't emit a dead link

  const Icon    = TYPE_ICON[outlet.type] ?? TYPE_ICON.default;
  const label   = TYPE_LABEL[outlet.type] ?? outlet.type;
  const accent  = TYPE_ACCENT[outlet.type] ?? TYPE_ACCENT.default;
  const image   = outlet.hero_image ??
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1200';

  const today   = todayHoursFromList(outlet.opening_hours);
  const openNow = isOpenNow(today);

  const hoursLabel = (() => {
    if (today) {
      if (today.closed) return 'Closed today';
      if (today.open && today.close) return `${today.open} – ${today.close}`;
    }
    return outlet.opening_hours?.length ? 'See hours' : 'Hours not set';
  })();

  return (
    <Link
      href={`/restaurants/${slug}`}
      className="group relative rounded-3xl overflow-hidden bg-white border border-slate-200/60 shadow-[0_1px_3px_rgba(16,24,40,.06)] hover:shadow-[0_24px_48px_-16px_rgba(16,24,40,.18)] hover:-translate-y-1.5 transition-all duration-500 flex flex-col"
    >
      <div className="relative aspect-[16/11] overflow-hidden bg-slate-100">
        <Image
          src={image}
          alt={outlet.name}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover group-hover:scale-[1.08] transition-transform duration-[900ms] ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-transparent" />
        <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${accent}`} />

        <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur ring-1 ring-white/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-800 shadow-sm">
          <Icon className="h-3 w-3" />
          {label}
        </div>

        {openNow ? (
          <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] shadow-lg shadow-emerald-500/40">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
            </span>
            Open
          </div>
        ) : (
          <div className="absolute top-4 right-4 inline-flex items-center rounded-full bg-slate-900/70 backdrop-blur text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em]">
            Closed
          </div>
        )}

        <div className="absolute inset-x-4 bottom-4 text-white">
          {outlet.campus && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/80 mb-1">
              <MapPin className="h-3 w-3" />
              {outlet.campus}
            </div>
          )}
          <h3 className="text-[19px] font-extrabold leading-tight drop-shadow-sm">
            {outlet.name}
          </h3>
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col">
        {outlet.tagline && (
          <div className={`text-[13px] font-bold bg-gradient-to-r ${accent} bg-clip-text text-transparent mb-2`}>
            {outlet.tagline}
          </div>
        )}

        {outlet.description && (
          <p className="text-[13px] text-slate-600 line-clamp-2 leading-relaxed">
            {outlet.description}
          </p>
        )}

        {outlet.features && outlet.features.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {outlet.features.slice(0, 3).map((f) => (
              <span
                key={f}
                className="text-[10px] font-bold uppercase tracking-wide bg-slate-50 text-slate-600 px-2 py-1 rounded-md ring-1 ring-slate-100"
              >
                {f}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-4 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {hoursLabel}
          </div>
          <div className="flex items-center gap-2">
            {outlet.menu_item_count > 0 && (
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {outlet.menu_item_count} item{outlet.menu_item_count === 1 ? '' : 's'}
              </span>
            )}
            <span className={`inline-flex items-center justify-center h-8 w-8 rounded-full bg-gradient-to-br ${accent} text-white shadow-md group-hover:scale-110 group-hover:rotate-3 transition-transform`}>
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}