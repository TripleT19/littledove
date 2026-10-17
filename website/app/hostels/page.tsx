import Link from 'next/link';
import { Home, SearchX, Users, User, Sparkles } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { PageHero } from '@/components/layout/PageHero';
import { HostelCard } from '@/components/hostels/HostelCard';
import { getHostels } from '@/lib/api';
import { safeSlug } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { HostelSummary } from '@/lib/types';

/* ══════════════════════════════════════════════════════════════
   Never statically pre-render — always fetch fresh from the DB.
   ══════════════════════════════════════════════════════════════ */
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Student Hostels',
  description:
    'Safe, modern, affordable student accommodation at the UNILIA Laws Campus. Boys, Girls, and Executive hostels.',
  openGraph: {
    title: 'Student Hostels · Little Dove Investments',
    description:
      'Safe, modern, affordable student accommodation at the UNILIA Laws Campus.',
  },
};

/* ══════════════════════════════════════════════════════════════
   FILTERS
   ══════════════════════════════════════════════════════════════ */

type Gender = 'all' | 'male' | 'female' | 'mixed';

const FILTERS: Array<{ key: Gender; label: string; icon: React.ElementType }> = [
  { key: 'all',    label: 'All Hostels', icon: Home },
  { key: 'male',   label: 'Boys',        icon: User },
  { key: 'female', label: 'Girls',       icon: User },
  { key: 'mixed',  label: 'Executive',   icon: Sparkles },
];

function filterByGender(list: HostelSummary[], gender: Gender): HostelSummary[] {
  if (gender === 'all') return list;
  return list.filter((h) => h.gender === gender);
}

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default async function HostelsPage({
  searchParams,
}: {
  searchParams: Promise<{ gender?: string }>;
}) {
  const params = await searchParams;
  const gender = (['male', 'female', 'mixed'].includes(params.gender ?? '')
    ? params.gender
    : 'all') as Gender;

  /* Fetch + filter to only entries with a usable slug */
  const raw = await getHostels();
  const all = raw.filter((h) => safeSlug(h.slug) !== null);

  const hostels = filterByGender(all, gender);

  const counts: Record<Gender, number> = {
    all:    all.length,
    male:   all.filter((h) => h.gender === 'male').length,
    female: all.filter((h) => h.gender === 'female').length,
    mixed:  all.filter((h) => h.gender === 'mixed').length,
  };

  return (
    <>
      <PageHero
        title="Student Hostels"
        subtitle="Safe, modern, affordable accommodation at the UNILIA Laws Campus."
        image="https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=2000"
      />

      <Section>
        <Container>
          <SectionHeading
            eyebrow="Accommodation"
            title="Find your new home"
            description="Choose from Boys, Girls, or Executive (mixed) options. All secured, all walking distance from class."
          />

          {/* Filter tabs */}
          {all.length > 0 && (
            <div className="mt-10 flex flex-wrap justify-center gap-2">
              {FILTERS.map((f) => {
                const active = gender === f.key;
                const Icon = f.icon;
                const count = counts[f.key];
                const href = f.key === 'all' ? '/hostels' : `/hostels?gender=${f.key}`;
                return (
                  <Link
                    key={f.key}
                    href={href}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all',
                      active
                        ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25'
                        : 'bg-white border-2 border-slate-200 text-slate-700 hover:border-sky-300 hover:text-sky-700',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {f.label}
                    <span
                      className={cn(
                        'rounded-full text-[10px] font-bold px-1.5 py-0.5 min-w-[22px] text-center',
                        active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {count}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Grid / empty state */}
          {hostels.length === 0 ? (
            <EmptyState hasAny={all.length > 0} gender={gender} />
          ) : (
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {hostels.map((h) => (
                <HostelCard key={h.id} hostel={h} />
              ))}
            </div>
          )}

          {/* Helper strip */}
          <div className="mt-16 rounded-3xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 border border-sky-100 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-sky-600 ring-1 ring-sky-100 shadow-sm">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[16px] font-bold text-slate-900">
                  Not sure which hostel fits you best?
                </div>
                <div className="text-[13px] text-slate-600 mt-1 max-w-md leading-relaxed">
                  Send us a message — we&apos;ll help you pick the right room, arrange
                  a viewing, and reserve your bed.
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Link href="/book" className="btn-primary">
                Book a bed
              </Link>
              <Link href="/contact" className="btn-outline">
                Talk to us
              </Link>
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   EMPTY STATE
   ══════════════════════════════════════════════════════════════ */

function EmptyState({ hasAny, gender }: { hasAny: boolean; gender: Gender }) {
  if (hasAny && gender !== 'all') {
    const label =
      gender === 'male' ? 'boys' : gender === 'female' ? 'girls' : 'executive';
    return (
      <div className="mt-14 card max-w-xl mx-auto p-10 text-center">
        <SearchX className="h-10 w-10 text-slate-300 mx-auto" />
        <h3 className="mt-4 text-lg font-bold text-slate-900">
          No {label} hostels available right now
        </h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Try another category, or contact us — we may have options opening up soon.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/hostels" className="btn-outline">
            View all hostels
          </Link>
          <Link href="/contact" className="btn-primary">
            Contact us
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-14 card max-w-xl mx-auto p-10 text-center">
      <SearchX className="h-10 w-10 text-slate-300 mx-auto" />
      <h3 className="mt-4 text-lg font-bold text-slate-900">
        No hostels available right now
      </h3>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
        We are updating our listings. Please check back soon or get in touch to find
        out about upcoming availability.
      </p>
      <Link href="/contact" className="btn-primary mt-6">
        Contact us
      </Link>
    </div>
  );
}