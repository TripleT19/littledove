'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2, ArrowLeft, Briefcase, MapPin, Calendar, Building2,
  CheckCircle2, Sparkles, ArrowRight, Store, AlertCircle, Star,
  Clock,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { ApplyModal } from '@/components/careers/ApplyModal';
import { getCareer } from '@/lib/api';
import { fmtDate, cn } from '@/lib/utils';
import type { Career, JobType } from '@/lib/types';

/* ══════════════════════════════════════════════════════════════
   JOB TYPE TONES
   ══════════════════════════════════════════════════════════════ */

const JOB_TYPE_TONE: Record<JobType, { bg: string; text: string; ring: string }> = {
  full_time:  { bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-100' },
  part_time:  { bg: 'bg-sky-50',     text: 'text-sky-700',     ring: 'ring-sky-100' },
  contract:   { bg: 'bg-amber-50',   text: 'text-amber-700',   ring: 'ring-amber-100' },
  internship: { bg: 'bg-violet-50',  text: 'text-violet-700',  ring: 'ring-violet-100' },
  casual:     { bg: 'bg-slate-100',  text: 'text-slate-700',   ring: 'ring-slate-200' },
};

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default function CareerDetailPage() {
  const params = useParams();
  const slug   = params.slug as string;

  const [career, setCareer]       = useState<Career | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [showApply, setShowApply] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      try {
        const c = await getCareer(slug);
        if (!c) {
          setError('This job posting was not found or is no longer available.');
          return;
        }
        setCareer(c);
      } catch {
        setError('Could not load this job posting. Please try again.');
      } finally {
        setLoading(false);
      }
    })();
  }, [slug]);

  /* ── Loading ─────────────────────────────────────── */
  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
      </div>
    );
  }

  /* ── Not found / error ───────────────────────────── */
  if (error || !career) {
    return (
      <>
        <PageHero
          title="Position not found"
          subtitle={error || 'This job posting may have closed.'}
          image="https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=2000"
        />
        <Section>
          <Container>
            <div className="max-w-md mx-auto card p-10 text-center">
              <AlertCircle className="h-10 w-10 text-amber-400 mx-auto" />
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                {error || 'This job posting may have closed.'}
              </p>
              <Link href="/careers" className="btn-primary mt-6">
                <ArrowLeft className="h-4 w-4" /> Back to careers
              </Link>
            </div>
          </Container>
        </Section>
      </>
    );
  }

  /* ── Ready ───────────────────────────────────────── */
  const tone = JOB_TYPE_TONE[career.job_type];
  const closingSoon =
    career.days_remaining != null &&
    career.days_remaining <= 5 &&
    career.days_remaining >= 0;

  return (
    <>
      <PageHero
        title={career.title}
        subtitle={
          career.description ??
          `Join our team at Little Dove — ${career.job_type_label.toLowerCase()} position.`
        }
        image="https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=2000"
      />

      <Section>
        <Container>
          <div className="max-w-3xl mx-auto">
            {/* Back link */}
            <Link href="/careers" className="btn-ghost mb-6">
              <ArrowLeft className="h-4 w-4" /> All positions
            </Link>

            {/* ── Meta chips ────────────────────────── */}
            <div className="flex flex-wrap gap-2 mb-6">
              <span className={cn(
                'inline-flex items-center gap-1 rounded-full ring-1 px-3 py-1 text-[11px] font-bold uppercase tracking-wider',
                tone.bg, tone.text, tone.ring,
              )}>
                <Briefcase className="h-3 w-3" />
                {career.job_type_label}
              </span>

              {career.department && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-[11px] font-semibold">
                  <Building2 className="h-3 w-3" /> {career.department}
                </span>
              )}

              {career.location && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-[11px] font-semibold">
                  <MapPin className="h-3 w-3" /> {career.location}
                </span>
              )}

              {career.salary_range && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-[11px] font-bold">
                  <Star className="h-3 w-3" /> {career.salary_range}
                </span>
              )}

              {career.positions_available > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-[11px] font-semibold">
                  <Store className="h-3 w-3" /> {career.positions_available} openings
                </span>
              )}

              {career.is_featured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                  <Sparkles className="h-3 w-3" /> Featured
                </span>
              )}
            </div>

            {/* ── Closing banner ────────────────────── */}
            {career.closing_date && (
              <div className={cn(
                'flex items-start gap-3 rounded-xl p-3 mb-6 ring-1',
                closingSoon
                  ? 'bg-rose-50 text-rose-900 ring-rose-100'
                  : 'bg-slate-50 text-slate-700 ring-slate-200',
              )}>
                <Calendar className={cn(
                  'h-4 w-4 shrink-0 mt-0.5',
                  closingSoon ? 'text-rose-500' : 'text-slate-400',
                )} />
                <div className="text-[12.5px] font-semibold">
                  {!career.is_open ? (
                    <>Applications for this position have closed.</>
                  ) : closingSoon ? (
                    <>
                      Applications close{' '}
                      <strong>
                        {career.days_remaining === 0
                          ? 'today'
                          : `in ${career.days_remaining} day${career.days_remaining === 1 ? '' : 's'}`}
                      </strong>
                      {' '}— apply soon.
                    </>
                  ) : (
                    <>Applications close on <strong>{fmtDate(career.closing_date)}</strong>.</>
                  )}
                </div>
              </div>
            )}

            {!career.is_open && !career.closing_date && (
              <div className="flex items-start gap-3 rounded-xl p-3 mb-6 ring-1 bg-rose-50 text-rose-900 ring-rose-100">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
                <div className="text-[12.5px] font-semibold">
                  Applications for this position are no longer being accepted.
                </div>
              </div>
            )}

            {/* ── Content ───────────────────────────── */}
            <div className="space-y-8">
              {(career.long_description || career.description) && (
                <SectionBlock title="About the role">
                  <div className="text-[14px] text-slate-600 leading-relaxed whitespace-pre-line">
                    {career.long_description || career.description}
                  </div>
                </SectionBlock>
              )}

              {career.responsibilities.length > 0 && (
                <ListBlock
                  title="Responsibilities"
                  items={career.responsibilities}
                  tone="sky"
                />
              )}

              {career.requirements.length > 0 && (
                <ListBlock
                  title="Requirements"
                  items={career.requirements}
                  tone="emerald"
                />
              )}

              {career.benefits.length > 0 && (
                <ListBlock
                  title="What we offer"
                  items={career.benefits}
                  tone="amber"
                />
              )}
            </div>

            {/* ── Apply CTA ─────────────────────────── */}
            <div className="mt-12 rounded-2xl bg-gradient-to-br from-sky-50 to-emerald-50 border border-sky-100 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-100 shadow-sm">
                    <Briefcase className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[15px] font-extrabold text-slate-900">
                      {career.is_open ? 'Ready to apply?' : 'Applications closed'}
                    </div>
                    <p className="text-[13px] text-slate-600 mt-0.5 max-w-md leading-relaxed">
                      {career.is_open
                        ? 'Fill the form, or upload your CV and application letter — whichever you prefer.'
                        : 'This position is no longer accepting applications. Browse other openings below.'}
                    </p>
                  </div>
                </div>

                {career.is_open ? (
                  <button
                    onClick={() => setShowApply(true)}
                    className="btn-primary !py-3 !px-5"
                  >
                    Apply for this role
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <Link href="/careers" className="btn-outline !py-3 !px-5">
                    Browse other roles
                  </Link>
                )}
              </div>

              {career.is_open && (
                <div className="mt-5 pt-4 border-t border-sky-200/60 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    Free to apply
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    We reply to every applicant
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    Your data stays private
                  </span>
                </div>
              )}
            </div>

            {/* ── Back link ─────────────────────────── */}
            <div className="mt-8 pt-6 border-t border-slate-100">
              <Link
                href="/careers"
                className="btn-ghost justify-start text-[13px]"
              >
                <ArrowLeft className="h-4 w-4" /> All open positions
              </Link>
            </div>
          </div>
        </Container>
      </Section>

      {/* Apply modal */}
      {showApply && (
        <ApplyModal career={career} onClose={() => setShowApply(false)} />
      )}
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ══════════════════════════════════════════════════════════════ */

function SectionBlock({
  title, children,
}: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-500 mb-3 flex items-center gap-2">
        <span className="h-1 w-4 rounded bg-gradient-to-r from-sky-500 to-emerald-500" />
        {title}
      </h2>
      {children}
    </div>
  );
}

function ListBlock({
  title, items, tone,
}: {
  title: string;
  items: string[];
  tone: 'sky' | 'emerald' | 'amber';
}) {
  const tones = {
    sky:     { bg: 'bg-sky-50',     text: 'text-sky-600',     ring: 'ring-sky-100' },
    emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', ring: 'ring-emerald-100' },
    amber:   { bg: 'bg-amber-50',   text: 'text-amber-600',   ring: 'ring-amber-100' },
  };
  const t = tones[tone];

  return (
    <SectionBlock title={title}>
      <ul className="space-y-2.5">
        {items.map((item, i) => (
          <li
            key={i}
            className="flex items-start gap-3 text-[13.5px] text-slate-700 leading-relaxed"
          >
            <div className={cn(
              'grid h-6 w-6 shrink-0 place-items-center rounded-md ring-1 mt-0.5',
              t.bg, t.text, t.ring,
            )}>
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </SectionBlock>
  );
}