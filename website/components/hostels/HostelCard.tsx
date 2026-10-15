import Link from 'next/link';
import Image from 'next/image';
import { BedDouble, MapPin, ArrowUpRight, Sparkles } from 'lucide-react';
import { fmtMoney, GENDER_LABEL, GENDER_TONE } from '@/lib/utils';
import type { HostelSummary } from '@/lib/types';

export function HostelCard({ hostel }: { hostel: HostelSummary }) {
  const available = hostel.available_beds > 0;
  const image =
    hostel.hero_image ??
    'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=1200';

  return (
    <Link
      href={`/hostels/${hostel.slug}`}
      className="group relative rounded-2xl overflow-hidden bg-white border border-slate-200/70 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 flex flex-col"
    >
      {/* Image */}
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        <Image
          src={image}
          alt={hostel.name}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover group-hover:scale-105 transition-transform duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-slate-900/10 to-transparent" />

        {/* Badges */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span
            className={`badge ring-1 backdrop-blur bg-white/95 ${GENDER_TONE[hostel.gender]}`}
          >
            {GENDER_LABEL[hostel.gender]}
          </span>
          {hostel.is_featured && (
            <span className="badge ring-1 ring-amber-200 bg-amber-400 text-amber-950">
              <Sparkles className="h-2.5 w-2.5" />
              Featured
            </span>
          )}
        </div>

        {/* Availability pill */}
        <div className="absolute top-3 right-3">
          {available ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 shadow-lg shadow-emerald-500/30">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 animate-ping" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
              </span>
              {hostel.available_beds} free
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-rose-500 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 shadow-lg">
              Full
            </span>
          )}
        </div>

        {/* Price overlay */}
        {hostel.from_price != null && (
          <div className="absolute bottom-3 left-3 text-white">
            <div className="text-[9px] uppercase tracking-widest opacity-70 font-bold">
              From
            </div>
            <div className="text-lg font-extrabold leading-none">
              {fmtMoney(hostel.from_price)}
              <span className="text-[11px] font-medium opacity-70 ml-0.5">/mo</span>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[17px] font-bold text-slate-900 leading-tight group-hover:text-sky-700 transition-colors">
            {hostel.name}
          </h3>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-sky-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
        </div>

        {hostel.campus && (
          <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-slate-500">
            <MapPin className="h-3.5 w-3.5" />
            {hostel.campus}
          </div>
        )}

        {hostel.tagline && (
          <div className="mt-2.5 text-[13px] font-semibold text-sky-700">
            {hostel.tagline}
          </div>
        )}

        {hostel.description && (
          <p className="mt-2 text-[13px] text-slate-600 line-clamp-2 leading-relaxed">
            {hostel.description}
          </p>
        )}

        {hostel.amenities && hostel.amenities.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {hostel.amenities.slice(0, 3).map((a) => (
              <span
                key={a}
                className="text-[10px] font-semibold uppercase tracking-wide bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md"
              >
                {a}
              </span>
            ))}
            {hostel.amenities.length > 3 && (
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-sky-50 text-sky-700 px-2 py-0.5 rounded-md">
                +{hostel.amenities.length - 3}
              </span>
            )}
          </div>
        )}

        <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <BedDouble className="h-3.5 w-3.5 text-sky-500" />
            <span>
              {hostel.total_rooms} room{hostel.total_rooms === 1 ? '' : 's'}
            </span>
          </div>
          <div className="text-[11px] font-bold text-sky-700 group-hover:gap-1.5 inline-flex items-center gap-1 transition-all">
            View details
            <ArrowUpRight className="h-3 w-3" />
          </div>
        </div>
      </div>
    </Link>
  );
}