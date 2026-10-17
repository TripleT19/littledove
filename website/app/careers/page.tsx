'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Loader2, Briefcase, MapPin, Clock, Calendar, ArrowRight,
  Search, Sparkles, Store, Filter, X, AlertCircle, Building2,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { getCareers } from '@/lib/api';
import { fmtDate, cn } from '@/lib/utils';
import type { Career, JobType } from '@/lib/types';

const JOB_TYPE_OPTIONS: Array<{ key: JobType | 'all'; label: string }> = [
  { key: 'all',        label: 'All types' },
  { key: 'full_time',  label: 'Full-time' },
  { key: 'part_time',  label: 'Part-time' },
  { key: 'contract',   label: 'Contract' },
  { key: 'internship', label: 'Internship' },
  { key: 'casual',     label: 'Casual' },
];

const JOB_TYPE_TONE: Record<JobType, { bg: string; text: string; ring: string }> = {
  full_time:  { bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-100' },
  part_time:  { bg: 'bg-sky-50',     text: 'text-sky-700',     ring: 'ring-sky-100' },
  contract:   { bg: 'bg-amber-50',   text: 'text-amber-700',   ring: 'ring-amber-100' },
  internship: { bg: 'bg-violet-50',  text: 'text-violet-700',  ring: 'ring-violet-100' },
  casual:     { bg: 'bg-slate-100',  text: 'text-slate-700',   ring: 'ring-slate-200' },
};

export default function CareersPage() {
  const [careers, setCareers] = useState<Career[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<JobType | 'all'>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');

  useEffect(() => {
    (async () => {
      try { setCareers(await getCareers()); }
      finally { setLoading(false); }
    })();
  }, []);

  const departments = useMemo(() => {
    const set = new Set<string>();
    careers.forEach((c) => { if (c.department) set.add(c.department); });
    return Array.from(set).sort();
  }, [careers]);

  const filtered = useMemo(() => {
    let list = [...careers];

    if (typeFilter !== 'all') {
      list = list.filter((c) => c.job_type === typeFilter);
    }
    if (deptFilter !== 'all') {
      list = list.filter((c) => c.department === deptFilter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((c) =>
        c.title.toLowerCase().includes(q) ||
        (c.department ?? '').toLowerCase().includes(q) ||
        (c.location ?? '').toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q),
      );
    }
    return list;
  }, [careers, typeFilter, deptFilter, search]);

  const hasFilters = search || typeFilter !== 'all' || deptFilter !== 'all';

  return (
    <>
      <PageHero
        title="Careers"
        subtitle="Join our team — build a career with Little Dove."
        image="https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=2000"
      />

      <Section>
        <Container>
          <div className="max-w-4xl mx-auto">
            {/* Intro */}
            <div className="text-center mb-10">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 ring-1 ring-emerald-100 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-emerald-700 mb-4">
                <Sparkles className="h-3 w-3" /> We're hiring
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Open positions
              </h2>
              <p className="mt-3 text-[15px] text-slate-600 leading-relaxed max-w-2xl mx-auto">
                Explore opportunities across our restaurants, cafés, hostels, and offices.
              </p>
            </div>

            {/* Filters */}
            {careers.length > 0 && (
              <div className="card !p-3 sm:!p-4 mb-6">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      className="input pl-10 pr-10"
                      placeholder="Search by title, department, location…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    {search && (
                      <button
                        onClick={() => setSearch('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                      >
                        <X className="h-3.5 w-3.5 text-slate-500" />
                      </button>
                    )}
                  </div>

                  <select
                    className="input w-auto min-w-[130px]"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as JobType | 'all')}
                  >
                    {JOB_TYPE_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>{o.label}</option>
                    ))}
                  </select>

                  {departments.length > 0 && (
                    <select
                      className="input w-auto min-w-[130px]"
                      value={deptFilter}
                      onChange={(e) => setDeptFilter(e.target.value)}
                    >
                      <option value="all">All departments</option>
                      {departments.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  )}
                </div>

                {hasFilters && (
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>Showing <strong>{filtered.length}</strong> of {careers.length}</span>
                    <button
                      onClick={() => { setSearch(''); setTypeFilter('all'); setDeptFilter('all'); }}
                      className="text-sky-600 hover:text-sky-700 font-semibold"
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* List */}
            {loading ? (
              <div className="grid place-items-center py-24">
                <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
              </div>
            ) : careers.length === 0 ? (
              <div className="card p-12 text-center">
                <Briefcase className="h-10 w-10 text-slate-300 mx-auto" />
                <h3 className="mt-3 text-lg font-bold text-slate-900">No open positions</h3>
                <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
                  We&apos;re not hiring right now. Check back soon, or send us
                  your CV and we&apos;ll reach out when a role opens.
                </p>
                <Link href="/contact" className="btn-primary mt-6">
                  Send us your CV
                </Link>
              </div>
            ) : filtered.length === 0 ? (
              <div className="card p-12 text-center">
                <Filter className="h-8 w-8 text-slate-300 mx-auto" />
                <h3 className="mt-3 text-[15px] font-bold text-slate-900">No matches</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Try another search or clear the filters.
                </p>
                <button
                  onClick={() => { setSearch(''); setTypeFilter('all'); setDeptFilter('all'); }}
                  className="btn-outline mt-4"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filtered.map((career) => (
                  <CareerCard key={career.id} career={career} />
                ))}
              </div>
            )}
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ── Career card ─────────────────────────────────────── */

function CareerCard({ career }: { career: Career }) {
  const tone = JOB_TYPE_TONE[career.job_type];
  const closingSoon = career.days_remaining != null && career.days_remaining <= 5;

  return (
    <Link
      href={`/careers/${career.slug}`}
      className="group block card !p-5 hover:border-sky-300 hover:shadow-lg transition-all"
    >
      <div className="flex items-start gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
          <Briefcase className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <h3 className="text-[16px] font-extrabold text-slate-900 group-hover:text-sky-700 transition">
                {career.title}
              </h3>
              {career.description && (
                <p className="mt-1 text-[12.5px] text-slate-600 leading-relaxed line-clamp-2">
                  {career.description}
                </p>
              )}
            </div>
            {career.is_featured && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest">
                <Sparkles className="h-2.5 w-2.5" /> Featured
              </span>
            )}
          </div>

          {/* Meta row */}
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <span className={cn(
              'inline-flex items-center gap-1 rounded-full ring-1 px-2 py-0.5 font-bold uppercase tracking-wider',
              tone.bg, tone.text, tone.ring,
            )}>
              {career.job_type_label}
            </span>
            {career.department && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 font-semibold">
                <Building2 className="h-2.5 w-2.5" /> {career.department}
              </span>
            )}
            {career.location && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 font-semibold">
                <MapPin className="h-2.5 w-2.5" /> {career.location}
              </span>
            )}
            {career.positions_available > 1 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 font-semibold">
                <Store className="h-2.5 w-2.5" /> {career.positions_available} slots
              </span>
            )}
          </div>

          {/* Footer row */}
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap text-[11px]">
            {career.closing_date ? (
              <span className={cn(
                'inline-flex items-center gap-1 font-semibold',
                closingSoon ? 'text-rose-600' : 'text-slate-500',
              )}>
                <Calendar className="h-3 w-3" />
                {closingSoon
                  ? `Closing ${career.days_remaining === 0 ? 'today' : `in ${career.days_remaining} day${career.days_remaining === 1 ? '' : 's'}`}`
                  : `Closes ${fmtDate(career.closing_date)}`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Clock className="h-3 w-3" /> Open until filled
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-bold text-sky-700 group-hover:text-sky-800">
              View & apply <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}