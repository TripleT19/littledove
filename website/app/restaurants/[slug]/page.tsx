import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  MapPin, Clock, Phone, MessageCircle, Utensils, Coffee, CakeSlice,
  Camera, CheckCircle2, XCircle, ArrowLeft, Sparkles, Star,
  Navigation, Store,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { getOutlet } from '@/lib/api';
import { SITE, WHATSAPP_LINK } from '@/lib/config';
import { fmtMoney, cleanPhone, cn } from '@/lib/utils';
import type { MenuCategory, MenuItem, OpeningHours } from '@/lib/types';

export const revalidate = 60;

/* ══════════════════════════════════════════════════════════════
   TYPE MAPS
   ══════════════════════════════════════════════════════════════ */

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

/* ══════════════════════════════════════════════════════════════
   METADATA
   ══════════════════════════════════════════════════════════════ */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const outlet = await getOutlet(slug);
  if (!outlet) return { title: 'Outlet not found' };

  return {
    title: outlet.meta_title ?? outlet.name,
    description:
      outlet.meta_description ??
      outlet.tagline ??
      outlet.description ??
      `Visit ${outlet.name}.`,
    openGraph: {
      title: outlet.meta_title ?? outlet.name,
      description: outlet.meta_description ?? outlet.description ?? '',
      images: outlet.hero_image ? [outlet.hero_image] : [],
    },
  };
}

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default async function RestaurantDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const outlet = await getOutlet(slug);
  if (!outlet) notFound();

  const Icon       = TYPE_ICON[outlet.type] ?? TYPE_ICON.default;
  const typeLabel  = TYPE_LABEL[outlet.type] ?? outlet.type;
  const accent     = TYPE_ACCENT[outlet.type] ?? TYPE_ACCENT.default;
  const menu       = outlet.menu ?? [];
  const gallery    = outlet.gallery ?? [];
  const totalItems = menu.reduce((n, c) => n + c.items.length, 0);

  return (
    <>
      {/* ══ HERO ══════════════════════════════════════════════ */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          {outlet.hero_image ? (
            <Image
              src={outlet.hero_image}
              alt={outlet.name}
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 to-sky-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-slate-950/40" />
        </div>

        {/* Colored accent ribbon */}
        <div className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${accent}`} />

        <Container className="relative py-20 sm:py-28 lg:py-32 text-white">
          <nav className="mb-6 text-[11px] text-white/60 flex items-center gap-2 flex-wrap">
            <Link href="/" className="hover:text-white transition">Home</Link>
            <span className="opacity-40">/</span>
            <Link href="/restaurants" className="hover:text-white transition">
              Restaurants &amp; Cafés
            </Link>
            <span className="opacity-40">/</span>
            <span className="text-white/90">{outlet.name}</span>
          </nav>

          {/* Badges */}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur text-slate-800 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] ring-1 ring-white/60 shadow-sm">
              <Icon className="h-3.5 w-3.5" />
              {typeLabel}
            </span>
            {outlet.is_open_now ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 text-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] shadow-lg shadow-emerald-500/40">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                </span>
                Open now
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/80 backdrop-blur text-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em]">
                Closed
              </span>
            )}
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight max-w-3xl leading-[1.05] drop-shadow-sm">
            {outlet.name}
          </h1>

          {outlet.tagline && (
            <p className="mt-4 text-lg sm:text-xl text-white/85 max-w-2xl leading-relaxed">
              {outlet.tagline}
            </p>
          )}

          <div className="mt-7 flex flex-wrap gap-2.5 text-sm">
            {outlet.campus && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur ring-1 ring-white/15 rounded-full px-3.5 py-1.5">
                <MapPin className="h-4 w-4" />
                {outlet.campus}
                {outlet.location && (
                  <span className="text-white/70">· {outlet.location}</span>
                )}
              </span>
            )}

            {outlet.today_hours && !outlet.today_hours.closed && outlet.today_hours.open && outlet.today_hours.close && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur ring-1 ring-white/15 rounded-full px-3.5 py-1.5">
                <Clock className="h-4 w-4" />
                Today {outlet.today_hours.open} – {outlet.today_hours.close}
              </span>
            )}

            {totalItems > 0 && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur ring-1 ring-white/15 rounded-full px-3.5 py-1.5">
                <Sparkles className="h-4 w-4" />
                {totalItems} item{totalItems === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </Container>
      </section>

      {/* ══ MAIN ══════════════════════════════════════════════ */}
      <Section>
        <Container>
          <div className="grid gap-10 lg:grid-cols-3">
            {/* ── Left column ─────────────────────────── */}
            <div className="lg:col-span-2 space-y-14">

              {/* About */}
              {(outlet.long_description || outlet.description) && (
                <Block kicker="About" title="About this outlet" accent={accent}>
                  <div className="text-slate-600 leading-relaxed text-[15px] whitespace-pre-line">
                    {outlet.long_description || outlet.description}
                  </div>
                </Block>
              )}

              {/* Features */}
              {outlet.features && outlet.features.length > 0 && (
                <Block kicker="Highlights" title="What to expect" accent={accent}>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {outlet.features.map((f) => (
                      <div
                        key={f}
                        className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3.5 hover:border-sky-200 hover:shadow-sm transition"
                      >
                        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-sm`}>
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <span className="text-[13px] font-semibold text-slate-700">
                          {f}
                        </span>
                      </div>
                    ))}
                  </div>
                </Block>
              )}

              {/* Menu — the main event */}
              <Block kicker="Menu" title="What's available" icon={Utensils} accent={accent}>
                {menu.length === 0 ? (
                  <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-12 text-center">
                    <Utensils className="h-9 w-9 text-slate-300 mx-auto" />
                    <div className="mt-4 text-[16px] font-bold text-slate-900">
                      Menu coming soon
                    </div>
                    <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                      We&apos;re updating our menu. Call us or check back shortly
                      for today&apos;s offerings.
                    </p>
                    {outlet.phone && (
                      <a
                        href={`tel:${cleanPhone(outlet.phone)}`}
                        className="btn-primary mt-6 inline-flex"
                      >
                        <Phone className="h-4 w-4" /> Call {outlet.phone}
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="space-y-14">
                    {menu.map((cat) => (
                      <MenuCategorySection key={cat.id} category={cat} accent={accent} />
                    ))}
                  </div>
                )}
              </Block>

              {/* Gallery */}
              {gallery.length > 0 && (
                <Block kicker="Gallery" title="Photos" icon={Camera} accent={accent}>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {gallery.map((img, i) => (
                      <figure
                        key={i}
                        className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100 ring-1 ring-slate-200 group"
                      >
                        <Image
                          src={img.url}
                          alt={img.caption ?? outlet.name}
                          fill
                          sizes="(max-width: 768px) 50vw, 33vw"
                          className="object-cover group-hover:scale-105 transition-transform duration-500"
                        />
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

            {/* ── Right column ─────────────────────────── */}
            <aside className="lg:sticky lg:top-24 h-fit space-y-5">

              {/* Hours */}
              <div className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,.06)]">
                <div className="flex items-center gap-2.5 mb-5">
                  <div className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-sm`}>
                    <Clock className="h-4 w-4" />
                  </div>
                  <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-slate-700">
                    Opening hours
                  </div>
                </div>

                {outlet.opening_hours && outlet.opening_hours.length > 0 ? (
                  <ul className="space-y-1">
                    {outlet.opening_hours.map((h) => (
                      <HoursRow
                        key={h.day}
                        hours={h}
                        isToday={
                          h.day.toLowerCase() ===
                          new Date()
                            .toLocaleDateString('en-GB', { weekday: 'long' })
                            .toLowerCase()
                        }
                      />
                    ))}
                  </ul>
                ) : (
                  <div className="text-[13px] text-slate-500 italic">
                    Hours not set — call us to confirm.
                  </div>
                )}
              </div>

              {/* Contact */}
              <div className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,.06)]">
                <div className="text-[11px] uppercase tracking-[0.14em] text-slate-400 font-bold mb-4">
                  Get in touch
                </div>

                {outlet.campus && (
                  <div className="flex items-start gap-2.5 text-[13px] text-slate-600 mb-4">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-100">
                      <MapPin className="h-4 w-4" />
                    </div>
                    <span className="pt-1">
                      <strong className="text-slate-800">{outlet.campus}</strong>
                      {outlet.location && (
                        <>
                          <br />
                          <span className="text-slate-500">{outlet.location}</span>
                        </>
                      )}
                    </span>
                  </div>
                )}

                <div className="space-y-2">
                  <a
                    href={WHATSAPP_LINK(`Hi, I'd like to ask about ${outlet.name}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary w-full !bg-emerald-600 hover:!bg-emerald-500"
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                  {(outlet.phone || SITE.phone) && (
                    <a
                      href={`tel:${cleanPhone(outlet.phone || SITE.phone)}`}
                      className="btn-outline w-full"
                    >
                      <Phone className="h-4 w-4" /> {outlet.phone || SITE.phone}
                    </a>
                  )}
                  {outlet.map_embed_url && (
                    <a
                      href={outlet.map_embed_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-outline w-full"
                    >
                      <Navigation className="h-4 w-4" /> Directions
                    </a>
                  )}
                </div>
              </div>

              <Link
                href="/restaurants"
                className="btn-ghost w-full justify-start text-[13px]"
              >
                <ArrowLeft className="h-4 w-4" /> All outlets
              </Link>
            </aside>
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   MENU CATEGORY SECTION
   ══════════════════════════════════════════════════════════════ */

function MenuCategorySection({
  category,
  accent,
}: {
  category: MenuCategory;
  accent: string;
}) {
  const available = category.items.filter((i) => i.is_available);
  const soldOut   = category.items.filter((i) => !i.is_available);

  if (category.items.length === 0) return null;

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-1">
        <h3 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
          <span className={`h-2 w-2 rounded-full bg-gradient-to-br ${accent}`} />
          {category.name}
        </h3>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
          {available.length} item{available.length === 1 ? '' : 's'}
        </span>
      </div>

      {category.description && (
        <p className="text-[13px] text-slate-500 mb-5 leading-relaxed">
          {category.description}
        </p>
      )}

      <div className="mt-4 space-y-2.5">
        {available.map((item) => (
          <MenuRow key={item.id} item={item} />
        ))}

        {soldOut.length > 0 && (
          <div className="pt-4">
            <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400 font-bold mb-2">
              Currently unavailable
            </div>
            <div className="space-y-2">
              {soldOut.map((item) => (
                <MenuRow key={item.id} item={item} unavailable />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════
   MENU ROW
   ══════════════════════════════════════════════════════════════ */

function MenuRow({
  item,
  unavailable = false,
}: {
  item: MenuItem;
  unavailable?: boolean;
}) {
  return (
    <div
      className={cn(
        'group rounded-2xl border bg-white p-4 transition flex gap-4',
        unavailable
          ? 'border-slate-100 opacity-60'
          : 'border-slate-100 hover:border-sky-200 hover:shadow-[0_12px_28px_-8px_rgba(16,24,40,.12)]',
      )}
    >
      {item.image && (
        <div className="relative h-20 w-20 shrink-0 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200">
          <Image
            src={item.image}
            alt={item.name}
            fill
            sizes="80px"
            className="object-cover group-hover:scale-105 transition-transform duration-500"
          />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2 flex-wrap">
          <span className="text-[15px] font-bold text-slate-900 leading-snug">
            {item.name}
          </span>
          {item.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest">
              <Star className="h-2.5 w-2.5 fill-amber-600" />
              Popular
            </span>
          )}
          {unavailable && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest">
              <XCircle className="h-2.5 w-2.5" />
              Sold out
            </span>
          )}
        </div>

        {item.description && (
          <p className="mt-1 text-[13px] text-slate-500 leading-relaxed line-clamp-2">
            {item.description}
          </p>
        )}
      </div>

      <div className="shrink-0 text-right">
        <div
          className={cn(
            'text-[15px] font-extrabold whitespace-nowrap tabular-nums',
            unavailable ? 'text-slate-400' : 'text-emerald-700',
          )}
        >
          {fmtMoney(item.price)}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   HOURS ROW
   ══════════════════════════════════════════════════════════════ */

function HoursRow({ hours, isToday }: { hours: OpeningHours; isToday: boolean }) {
  return (
    <li
      className={cn(
        'flex items-center justify-between gap-2 text-[13px] py-1.5 rounded-lg px-2.5 -mx-2.5',
        isToday && 'bg-sky-50 ring-1 ring-sky-100',
      )}
    >
      <span
        className={cn(
          'font-medium',
          isToday ? 'text-sky-900 font-bold' : 'text-slate-600',
        )}
      >
        {hours.day}
      </span>
      <span
        className={cn(
          'tabular-nums text-[12px]',
          hours.closed
            ? 'text-rose-600 font-bold'
            : isToday
              ? 'text-sky-900 font-bold'
              : 'text-slate-800 font-semibold',
        )}
      >
        {hours.closed
          ? 'Closed'
          : hours.open && hours.close
            ? `${hours.open} – ${hours.close}`
            : '—'}
      </span>
    </li>
  );
}

/* ══════════════════════════════════════════════════════════════
   BLOCK
   ══════════════════════════════════════════════════════════════ */

function Block({
  kicker,
  title,
  icon: Icon,
  accent,
  children,
}: {
  kicker: string;
  title: string;
  icon?: React.ElementType;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
        <span className={`h-1 w-6 rounded bg-gradient-to-r ${accent}`} />
        {kicker}
      </div>
      <h2 className="mt-2 text-2xl font-extrabold text-slate-900 flex items-center gap-2.5 mb-6">
        {Icon && <Icon className="h-5 w-5 text-slate-400" />}
        {title}
      </h2>
      {children}
    </div>
  );
}