import Link from 'next/link';
import Image from 'next/image';
import { BedDouble, MapPin, ArrowRight, Sparkles } from 'lucide-react';
import { fmtMoney, GENDER_LABEL, GENDER_TONE } from '@/lib/utils';
import { safeSlug } from '@/lib/slug';
import type { HostelSummary } from '@/lib/types';

export function HostelCard({ hostel }: { hostel: HostelSummary }) {
  const slug = safeSlug(hostel.slug);
  if (!slug) return null;

  const available = hostel.available_beds > 0;
  const image = hostel.hero_image ??
    'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=1200';

  const topOccupants = hostel.top_occupants ?? [];
  const totalOccupants = hostel.total_occupants ?? 0;

  return (
    <Link
      href={`/hostels/${slug}`}
      className="group rounded-3xl overflow-hidden bg-white border border-slate-200/60 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all flex flex-col"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        <Image
          src={image}
          alt={hostel.name}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />

        {/* Gender badge — top-left */}
        <div className={`absolute top-3 left-3 badge ring-1 backdrop-blur bg-white/90 ${GENDER_TONE[hostel.gender]}`}>
          {GENDER_LABEL[hostel.gender]}
        </div>

        {/* Featured badge — bottom-left, small */}
        {hostel.is_featured && (
          <div className="absolute bottom-3 left-3 badge bg-amber-400 text-amber-950 shadow-md">
            <Sparkles className="h-2.5 w-2.5" />
            Featured
          </div>
        )}

        {/* Availability badge — top-right */}
        {available ? (
          <div className="absolute top-3 right-3 badge bg-emerald-500 text-white shadow-md">
            {hostel.available_beds} bed{hostel.available_beds === 1 ? '' : 's'} free
          </div>
        ) : (
          <div className="absolute top-3 right-3 badge bg-rose-500 text-white shadow-md">
            Full
          </div>
        )}

        {/* Total beds chip — bottom-right */}
        <div className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-slate-900/80 text-white px-2.5 py-1 text-[10.5px] font-bold backdrop-blur">
          <BedDouble className="h-3 w-3" />
          {hostel.total_beds ?? 0} beds
        </div>

        {/* Occupant avatar strip — appears above the beds chip when available */}
        {topOccupants.length > 0 && (
          <div className="absolute bottom-11 right-3 flex items-center -space-x-1.5">
            {topOccupants.slice(0, 4).map((o, i) => (
              <span
                key={i}
                title={o.name}
                className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white text-[9px] font-extrabold ring-2 ring-white"
              >
                {o.initials}
              </span>
            ))}
            {totalOccupants > 4 && (
              <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-800 text-white text-[9px] font-bold ring-2 ring-white">
                +{totalOccupants - 4}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <h3 className="text-lg font-bold text-slate-900 leading-tight">
          {hostel.name}
        </h3>

        {hostel.campus && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
            <MapPin className="h-3.5 w-3.5" />
            {hostel.campus}
          </div>
        )}

        {hostel.tagline && (
          <div className="mt-2 text-[13px] font-semibold text-sky-700">
            {hostel.tagline}
          </div>
        )}

        {hostel.description && (
          <p className="mt-2 text-sm text-slate-600 line-clamp-2 leading-relaxed">
            {hostel.description}
          </p>
        )}

        {hostel.amenities && hostel.amenities.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {hostel.amenities.slice(0, 3).map((a) => (
              <span
                key={a}
                className="text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-600 px-2 py-1 rounded"
              >
                {a}
              </span>
            ))}
            {hostel.amenities.length > 3 && (
              <span className="text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-500 px-2 py-1 rounded">
                +{hostel.amenities.length - 3}
              </span>
            )}
          </div>
        )}

        <div className="mt-auto pt-4 flex items-end justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
              From
            </div>
            <div className="text-lg font-extrabold text-emerald-700">
              {hostel.from_price != null ? fmtMoney(hostel.from_price) : 'Contact us'}
              {hostel.from_price != null && (
                <span className="text-xs font-normal text-slate-400">/mo</span>
              )}
            </div>
          </div>
          <div className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 group-hover:gap-2 transition-all">
            <BedDouble className="h-3.5 w-3.5" /> View
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </Link>
  );
}