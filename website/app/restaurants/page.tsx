import Link from 'next/link';
import { Store, Sparkles, ArrowRight } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { OutletCard } from '@/components/outlets/OutletCard';
import { getOutlets } from '@/lib/api';

export const metadata = {
  title: 'Restaurants & Cafés',
  description:
    "Quality dining at UNILIA Laws Campus and Kaning'ina Campus. Fresh food, great coffee, warm service.",
  openGraph: {
    title: 'Restaurants & Cafés · Little Dove Investments',
    description: 'Fresh food, great coffee, and warm service at both UNILIA campuses.',
  },
};

export const revalidate = 60;

export default async function RestaurantsPage() {
  const all = await getOutlets();

  // Guard: only render outlets with a real slug
  const outlets = all.filter(
    (o) => o.slug && o.slug !== 'null' && o.slug !== 'undefined',
  );

  return (
    <>
      <PageHero
        title="Restaurants & Cafés"
        subtitle="Fresh food, great coffee, and warm service — served daily at both UNILIA campuses."
        image="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=2000"
      />

      <Section>
        <Container>
          <div className="max-w-2xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-orange-50 ring-1 ring-orange-100 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-orange-700 mb-4">
              <Sparkles className="h-3 w-3" />
              Now serving
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Pick your spot
            </h2>
            <p className="mt-3 text-[15px] text-slate-600 leading-relaxed">
              Each outlet has its own menu, opening hours and vibe. Tap a card to
              see today&apos;s full menu.
            </p>
          </div>

          {outlets.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="mt-14 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
              {outlets.map((o) => (
                <OutletCard key={o.id} outlet={o} />
              ))}
            </div>
          )}

          <div className="mt-20 relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 p-8 sm:p-12 text-white">
            <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-gradient-to-br from-orange-500/30 to-rose-500/20 blur-3xl" />
            <div className="absolute -bottom-32 -left-32 h-80 w-80 rounded-full bg-gradient-to-br from-sky-500/20 to-emerald-500/10 blur-3xl" />

            <div className="relative flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur ring-1 ring-white/20 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest mb-4">
                  <Store className="h-3 w-3 text-emerald-300" />
                  Meal plans available
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                  Save money with a monthly meal plan
                </h3>
                <p className="mt-3 text-[14px] text-white/75 leading-relaxed">
                  Prepaid plans skip the queue and can be upgraded or paused anytime.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/meal-plans"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-slate-900 px-5 py-3 text-[13px] font-bold hover:bg-slate-100 transition"
                >
                  See meal plans
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center justify-center rounded-xl bg-white/10 backdrop-blur ring-1 ring-white/20 px-5 py-3 text-[13px] font-bold text-white hover:bg-white/20 transition"
                >
                  Talk to us
                </Link>
              </div>
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}

function EmptyState() {
  return (
    <div className="mt-14 max-w-xl mx-auto rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-12 text-center">
      <div className="grid h-14 w-14 mx-auto place-items-center rounded-2xl bg-white ring-1 ring-slate-100 text-slate-400 shadow-sm">
        <Store className="h-6 w-6" />
      </div>
      <h3 className="mt-5 text-lg font-bold text-slate-900">Outlets coming soon</h3>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
        We are updating our listings. Check back shortly or get in touch to find out
        what&apos;s cooking.
      </p>
      <Link href="/contact" className="btn-primary mt-6 inline-flex">
        Contact us
      </Link>
    </div>
  );
}