import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  MapPin, Clock, Phone, MessageCircle, Utensils, Coffee, CakeSlice,
  Camera, CheckCircle2, ArrowLeft, Sparkles, Navigation, Store, AlertTriangle,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { MenuList } from '@/components/restaurants/MenuList';
import { CartFloating } from '@/components/restaurants/CartFloating';
import { getOutlet } from '@/lib/api';
import { safeSlug } from '@/lib/slug';
import { SITE, WHATSAPP_LINK } from '@/lib/config';
import { fmtMoney, cleanPhone, cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const TYPE_ICON: Record<string, React.ElementType> = {
  restaurant: Utensils, cafe: Coffee, bakery: CakeSlice, cafeteria: Utensils, default: Store,
};
const TYPE_LABEL: Record<string, string> = {
  restaurant: 'Restaurant', cafe: 'Café', bakery: 'Bakery', cafeteria: 'Cafeteria',
};
const TYPE_ACCENT: Record<string, string> = {
  restaurant: 'from-orange-500 to-rose-500',
  cafe: 'from-amber-500 to-orange-500',
  bakery: 'from-rose-400 to-pink-500',
  cafeteria: 'from-sky-500 to-emerald-500',
  default: 'from-sky-500 to-emerald-500',
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const clean = safeSlug(slug);
  if (!clean) return { title: 'Outlet' };
  try {
    const outlet = await getOutlet(clean);
    if (!outlet) return { title: 'Outlet not found' };
    return {
      title: outlet.meta_title ?? outlet.name,
      description: outlet.meta_description ?? outlet.tagline ?? outlet.description ?? `Visit ${outlet.name}.`,
    };
  } catch { return { title: 'Outlet' }; }
}

export default async function RestaurantDetailPage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const clean = safeSlug(slug);
  if (!clean) notFound();

  let outlet;
  try { outlet = await getOutlet(clean); }
  catch { return <BackendError />; }
  if (!outlet) notFound();

  const Icon      = TYPE_ICON[outlet.type] ?? TYPE_ICON.default;
  const typeLabel = TYPE_LABEL[outlet.type] ?? outlet.type;
  const accent    = TYPE_ACCENT[outlet.type] ?? TYPE_ACCENT.default;
  const menu      = outlet.menu ?? [];
  const gallery   = outlet.gallery ?? [];
  const totalItems = menu.reduce((n, c) => n + c.items.length, 0);

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          {outlet.hero_image ? (
            <Image src={outlet.hero_image} alt={outlet.name} fill priority sizes="100vw" className="object-cover" />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 to-sky-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-slate-950/40" />
        </div>
        <div className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${accent}`} />

        <Container className="relative py-20 sm:py-28 lg:py-32 text-white">
          <nav className="mb-6 text-[11px] text-white/60 flex items-center gap-2 flex-wrap">
            <Link href="/" className="hover:text-white">Home</Link>
            <span className="opacity-40">/</span>
            <Link href="/restaurants" className="hover:text-white">Restaurants</Link>
            <span className="opacity-40">/</span>
            <span className="text-white/90">{outlet.name}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur text-slate-800 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] ring-1 ring-white/60">
              <Icon className="h-3.5 w-3.5" /> {typeLabel}
            </span>
            {outlet.is_open_now ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 text-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                </span>
                Open now
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/80 text-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em]">
                Closed
              </span>
            )}
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight max-w-3xl leading-[1.05] drop-shadow-sm">
            {outlet.name}
          </h1>
          {outlet.tagline && (
            <p className="mt-4 text-lg sm:text-xl text-white/85 max-w-2xl leading-relaxed">{outlet.tagline}</p>
          )}

          <div className="mt-7 flex flex-wrap gap-2.5 text-sm">
            {outlet.campus && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur ring-1 ring-white/15 rounded-full px-3.5 py-1.5">
                <MapPin className="h-4 w-4" /> {outlet.campus}
                {outlet.location && <span className="text-white/70">· {outlet.location}</span>}
              </span>
            )}
            {outlet.today_hours && !outlet.today_hours.closed && outlet.today_hours.open && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur ring-1 ring-white/15 rounded-full px-3.5 py-1.5">
                <Clock className="h-4 w-4" /> Today {outlet.today_hours.open} – {outlet.today_hours.close}
              </span>
            )}
            {totalItems > 0 && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur ring-1 ring-white/15 rounded-full px-3.5 py-1.5">
                <Sparkles className="h-4 w-4" /> {totalItems} item{totalItems === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </Container>
      </section>

      <Section>
        <Container>
          <div className="grid gap-10 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-14">
              {(outlet.long_description || outlet.description) && (
                <Block kicker="About" title="About this outlet" accent={accent}>
                  <div className="text-slate-600 leading-relaxed text-[15px] whitespace-pre-line">
                    {outlet.long_description || outlet.description}
                  </div>
                </Block>
              )}

              {outlet.features && outlet.features.length > 0 && (
                <Block kicker="Highlights" title="What to expect" accent={accent}>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {outlet.features.map((f) => (
                      <div key={f} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3.5">
                        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${accent} text-white`}>
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <span className="text-[13px] font-semibold text-slate-700">{f}</span>
                      </div>
                    ))}
                  </div>
                </Block>
              )}

              <Block kicker="Menu" title="Order online" icon={Utensils} accent={accent}>
                {menu.length === 0 ? (
                  <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-12 text-center">
                    <Utensils className="h-9 w-9 text-slate-300 mx-auto" />
                    <div className="mt-4 text-[16px] font-bold text-slate-900">Menu coming soon</div>
                    {outlet.phone && (
                      <a href={`tel:${cleanPhone(outlet.phone)}`} className="btn-primary mt-6 inline-flex">
                        <Phone className="h-4 w-4" /> Call {outlet.phone}
                      </a>
                    )}
                  </div>
                ) : (
                  <MenuList
                    outlet={{ id: outlet.id, slug: outlet.slug, name: outlet.name }}
                    menu={menu}
                    accent={accent}
                  />
                )}
              </Block>

              {gallery.length > 0 && (
                <Block kicker="Gallery" title="Photos" icon={Camera} accent={accent}>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {gallery.map((img, i) => (
                      <figure key={i} className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100 ring-1 ring-slate-200 group">
                        <Image src={img.url} alt={img.caption ?? outlet.name} fill sizes="(max-width:768px) 50vw, 33vw" className="object-cover group-hover:scale-105 transition-transform duration-500" />
                        {img.caption && (
                          <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-white text-[11px] font-medium">
                            {img.caption}
                          </figcaption>
                        )}
                      </figure>
                    ))}
                  </div>
                </Block>
              )}
            </div>

            <aside className="lg:sticky lg:top-24 h-fit space-y-5">
              <div className="rounded-3xl border border-slate-200/70 bg-white p-6">
                <div className="flex items-center gap-2.5 mb-5">
                  <div className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${accent} text-white`}>
                    <Clock className="h-4 w-4" />
                  </div>
                  <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-slate-700">Opening hours</div>
                </div>
                {outlet.opening_hours && outlet.opening_hours.length > 0 ? (
                  <ul className="space-y-1">
                    {outlet.opening_hours.map((h) => (
                      <HoursRow key={h.day} hours={h} isToday={
                        h.day.toLowerCase() === new Date().toLocaleDateString('en-GB', { weekday: 'long' }).toLowerCase()
                      } />
                    ))}
                  </ul>
                ) : (
                  <div className="text-[13px] text-slate-500 italic">Hours not set.</div>
                )}
              </div>

              <div className="rounded-3xl border border-slate-200/70 bg-white p-6">
                <div className="text-[11px] uppercase tracking-[0.14em] text-slate-400 font-bold mb-4">Get in touch</div>
                <div className="space-y-2">
                  <a href={WHATSAPP_LINK(`Hi, I'd like to order from ${outlet.name}`)}
                     target="_blank" rel="noreferrer"
                     className="btn-primary w-full !bg-emerald-600 hover:!bg-emerald-500">
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                  {(outlet.phone || SITE.phone) && (
                    <a href={`tel:${cleanPhone(outlet.phone || SITE.phone)}`} className="btn-outline w-full">
                      <Phone className="h-4 w-4" /> {outlet.phone || SITE.phone}
                    </a>
                  )}
                  {outlet.map_embed_url && (
                    <a href={outlet.map_embed_url} target="_blank" rel="noreferrer" className="btn-outline w-full">
                      <Navigation className="h-4 w-4" /> Directions
                    </a>
                  )}
                </div>
              </div>

              <Link href="/restaurants" className="btn-ghost w-full justify-start text-[13px]">
                <ArrowLeft className="h-4 w-4" /> All outlets
              </Link>
            </aside>
          </div>
        </Container>
      </Section>

      <CartFloating currentSlug={outlet.slug} />
    </>
  );
}

/* ── Helpers ──────────────────────────────────────── */

function HoursRow({ hours, isToday }: { hours: any; isToday: boolean }) {
  return (
    <li className={cn(
      'flex items-center justify-between gap-2 text-[13px] py-1.5 rounded-lg px-2.5 -mx-2.5',
      isToday && 'bg-sky-50 ring-1 ring-sky-100',
    )}>
      <span className={cn('font-medium', isToday ? 'text-sky-900 font-bold' : 'text-slate-600')}>
        {hours.day}
      </span>
      <span className={cn('tabular-nums text-[12px]',
        hours.closed ? 'text-rose-600 font-bold'
          : isToday ? 'text-sky-900 font-bold' : 'text-slate-800 font-semibold')}>
        {hours.closed ? 'Closed' : hours.open && hours.close ? `${hours.open} – ${hours.close}` : '—'}
      </span>
    </li>
  );
}

function Block({ kicker, title, icon: Icon, accent, children }: {
  kicker: string; title: string; icon?: React.ElementType; accent: string; children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
        <span className={`h-1 w-6 rounded bg-gradient-to-r ${accent}`} /> {kicker}
      </div>
      <h2 className="mt-2 text-2xl font-extrabold text-slate-900 flex items-center gap-2.5 mb-6">
        {Icon && <Icon className="h-5 w-5 text-slate-400" />} {title}
      </h2>
      {children}
    </div>
  );
}

function BackendError() {
  return (
    <>
      <PageHero title="Temporarily unavailable" subtitle="We couldn't load this outlet right now."
        image="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=2000" />
      <Section>
        <Container>
          <div className="card max-w-lg mx-auto p-10 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400 mx-auto" />
            <h2 className="mt-4 text-lg font-bold text-slate-900">Something went wrong on our end</h2>
            <p className="mt-2 text-sm text-slate-600">Refresh the page or contact us on WhatsApp.</p>
            <div className="mt-6 flex justify-center gap-2">
              <Link href="/restaurants" className="btn-outline">Back to outlets</Link>
              <a href={WHATSAPP_LINK('Hi, I got an error on the website')}
                 target="_blank" rel="noreferrer"
                 className="btn-primary !bg-emerald-600 hover:!bg-emerald-500">Report</a>
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}