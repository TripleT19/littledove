import Link from 'next/link';
import { Store, Sparkles, ArrowRight, SearchX, ShoppingBag } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { OutletCard } from '@/components/outlets/OutletCard';
import { CartFloating } from '@/components/restaurants/CartFloating';
import { getOutlets } from '@/lib/api';
import { safeSlug } from '@/lib/slug';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Restaurants & Cafés',
  description: "Quality dining at UNILIA Laws Campus and Kaning'ina Campus.",
};

export default async function RestaurantsPage() {
  const all = await getOutlets();
  const outlets = all.filter((o) => safeSlug(o.slug) !== null);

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
              <Sparkles className="h-3 w-3" /> Now serving
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Pick your spot
            </h2>
            <p className="mt-3 text-[15px] text-slate-600 leading-relaxed">
              Each outlet has its own menu and vibe. Order online and pay with Mobile Money.
            </p>
            <Link
              href="/order-status"
              className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-sky-700 hover:text-sky-800"
            >
              <ShoppingBag className="h-4 w-4" /> Track an existing order
            </Link>
          </div>

          {outlets.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="mt-14 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
              {outlets.map((o) => <OutletCard key={o.id} outlet={o} />)}
            </div>
          )}

          <div className="mt-20 relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 p-8 sm:p-12 text-white">
            <div className="relative flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur ring-1 ring-white/20 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest mb-4">
                  <Store className="h-3 w-3 text-emerald-300" /> Meal plans
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                  Save money with a monthly meal plan
                </h3>
                <p className="mt-3 text-[14px] text-white/75 leading-relaxed">
                  Prepaid plans skip the queue and can be upgraded anytime.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/meal-plans" className="inline-flex items-center gap-2 rounded-xl bg-white text-slate-900 px-5 py-3 text-[13px] font-bold hover:bg-slate-100">
                  See meal plans <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/contact" className="inline-flex items-center rounded-xl bg-white/10 backdrop-blur ring-1 ring-white/20 px-5 py-3 text-[13px] font-bold text-white hover:bg-white/20">
                  Talk to us
                </Link>
              </div>
            </div>
          </div>
        </Container>
      </Section>

      <CartFloating currentSlug="" />
    </>
  );
}

function EmptyState() {
  return (
    <div className="mt-14 max-w-xl mx-auto rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-12 text-center">
      <SearchX className="h-10 w-10 text-slate-300 mx-auto" />
      <h3 className="mt-5 text-lg font-bold text-slate-900">Outlets coming soon</h3>
      <p className="mt-2 text-sm text-slate-600">Check back shortly.</p>
      <Link href="/contact" className="btn-primary mt-6 inline-flex">Contact us</Link>
    </div>
  );
}