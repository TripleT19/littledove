import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  MapPin, BedDouble, ShieldCheck, Wifi, Droplets, BookOpen, Users,
  CheckCircle2, Phone, MessageCircle, Camera, Sparkles, Utensils,
  Zap, Lock, Sofa, Bath, Car, Coffee, DoorOpen, CalendarClock, ArrowLeft,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { BookingForm } from '@/components/hostels/BookingForm';
import { getHostel } from '@/lib/api';
import { SITE, WHATSAPP_LINK } from '@/lib/config';
import { fmtMoney, GENDER_LABEL, GENDER_TONE } from '@/lib/utils';

export const revalidate = 60;

/* ── Icon resolver ────────────────────────────────────────── */
const AMENITY_ICONS: Array<{ match: RegExp; icon: React.ElementType }> = [
  { match: /wi-?fi/i,             icon: Wifi },
  { match: /water/i,              icon: Droplets },
  { match: /study/i,              icon: BookOpen },
  { match: /security|cctv|guard/i, icon: ShieldCheck },
  { match: /power|electric|backup/i, icon: Zap },
  { match: /key-?card|lock|access/i, icon: Lock },
  { match: /furnit|sofa|bed/i,    icon: Sofa },
  { match: /bath|en-?suite|shower/i, icon: Bath },
  { match: /park|car|garage/i,    icon: Car },
  { match: /laundry|clean/i,      icon: Sparkles },
  { match: /dining|kitchen|meal|cafet/i, icon: Utensils },
  { match: /coffee|tea/i,         icon: Coffee },
  { match: /matron|staff|warden|superv/i, icon: Users },
];

function amenityIcon(label: string): React.ElementType {
  for (const { match, icon } of AMENITY_ICONS) {
    if (match.test(label)) return icon;
  }
  return CheckCircle2;
}

/* ══════════════════════════════════════════════════════════════
   METADATA
   ══════════════════════════════════════════════════════════════ */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hostel = await getHostel(slug);
  if (!hostel) return { title: 'Hostel not found' };

  return {
    title: hostel.meta_title ?? hostel.name,
    description:
      hostel.meta_description ??
      hostel.tagline ??
      hostel.description ??
      `Stay at ${hostel.name} — safe student accommodation.`,
    openGraph: {
      title: hostel.meta_title ?? hostel.name,
      description: hostel.meta_description ?? hostel.description ?? '',
      images: hostel.hero_image ? [hostel.hero_image] : [],
    },
  };
}

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default async function HostelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hostel = await getHostel(slug);
  if (!hostel) notFound();

  const rooms = hostel.rooms ?? [];
  const images = hostel.images ?? [];
  const gallery = images.filter((img) => img.url !== hostel.hero_image);

  return (
    <>
      {/* ══ HERO ══════════════════════════════════════════════ */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          {hostel.hero_image ? (
            <Image
              src={hostel.hero_image}
              alt={hostel.name}
              fill
              priority
              className="object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-sky-900 to-emerald-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/95 via-slate-900/60 to-slate-900/40" />
        </div>

        <Container className="relative py-20 sm:py-28 text-white">
          <nav className="mb-6 text-[11px] text-white/70 flex items-center gap-2">
            <Link href="/" className="hover:text-white">Home</Link>
            <span className="opacity-50">/</span>
            <Link href="/hostels" className="hover:text-white">Hostels</Link>
            <span className="opacity-50">/</span>
            <span className="text-white/90">{hostel.name}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full backdrop-blur px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest ring-1 bg-white/95 ${GENDER_TONE[hostel.gender]}`}
            >
              {GENDER_LABEL[hostel.gender]}
            </span>
            {hostel.is_featured && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 text-amber-950 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest">
                <Sparkles className="h-3 w-3" />
                Featured
              </span>
            )}
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight max-w-3xl leading-[1.05]">
            {hostel.name}
          </h1>

          {hostel.tagline && (
            <p className="mt-4 text-lg text-white/90 max-w-2xl leading-relaxed">
              {hostel.tagline}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-2.5 text-sm">
            {hostel.campus && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur rounded-full px-3.5 py-1.5">
                <MapPin className="h-4 w-4" />
                {hostel.campus}
                {hostel.location && (
                  <span className="text-white/70">· {hostel.location}</span>
                )}
              </span>
            )}
            {hostel.available_beds > 0 ? (
              <span className="inline-flex items-center gap-2 bg-emerald-500 rounded-full px-3.5 py-1.5 font-bold">
                <BedDouble className="h-4 w-4" />
                {hostel.available_beds} bed
                {hostel.available_beds === 1 ? '' : 's'} available
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 bg-rose-500 rounded-full px-3.5 py-1.5 font-bold">
                Currently full
              </span>
            )}
            {images.length > 0 && (
              <span className="inline-flex items-center gap-2 bg-white/10 backdrop-blur rounded-full px-3.5 py-1.5">
                <Camera className="h-4 w-4" />
                {images.length} photo{images.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </Container>
      </section>

      {/* ══ SPEC STRIP ═════════════════════════════════════════ */}
      <div className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <Container className="py-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Spec
              icon={DoorOpen}
              label="Rooms"
              value={hostel.total_rooms.toString()}
            />
            <Spec
              icon={BedDouble}
              label="Total beds"
              value={hostel.total_beds.toString()}
            />
            <Spec
              icon={Users}
              label="Available"
              value={hostel.available_beds.toString()}
              tone={hostel.available_beds > 0 ? 'emerald' : 'rose'}
            />
            <Spec
              icon={Sparkles}
              label="From / month"
              value={hostel.from_price != null ? fmtMoney(hostel.from_price) : '—'}
              tone="sky"
            />
          </div>
        </Container>
      </div>

      {/* ══ MAIN ══════════════════════════════════════════════ */}
      <Section>
        <Container>
          <div className="grid gap-10 lg:grid-cols-3">
            {/* ── Left column ─────────────────────────────── */}
            <div className="lg:col-span-2 space-y-12">

              {/* Description */}
              {(hostel.long_description || hostel.description) && (
                <div>
                  <SectionTitle kicker="About" title="About this hostel" />
                  <div className="mt-4 text-slate-600 leading-relaxed text-[15px] whitespace-pre-line">
                    {hostel.long_description || hostel.description}
                  </div>
                </div>
              )}

              {/* Photos */}
              {gallery.length > 0 && (
                <div>
                  <SectionTitle
                    kicker="Gallery"
                    title="Photos"
                    icon={Camera}
                  />
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {gallery.map((img) => (
                      <figure
                        key={img.id}
                        className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100 group ring-1 ring-slate-200"
                      >
                        <Image
                          src={img.url}
                          alt={img.caption ?? hostel.name}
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
                </div>
              )}

              {/* Amenities */}
              {hostel.amenities && hostel.amenities.length > 0 && (
                <div>
                  <SectionTitle kicker="Amenities" title="What you get" />
                  <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {hostel.amenities.map((a) => {
                      const Icon = amenityIcon(a);
                      return (
                        <div
                          key={a}
                          className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3 hover:border-sky-200 hover:bg-sky-50/40 transition"
                        >
                          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                            <Icon className="h-4 w-4" />
                          </div>
                          <span className="text-sm font-semibold text-slate-700">
                            {a}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* What's included */}
              {hostel.included_items && hostel.included_items.length > 0 && (
                <div>
                  <SectionTitle kicker="Included" title="What&apos;s in your stay" />
                  <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-5 sm:p-6">
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {hostel.included_items.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-3 text-sm text-slate-700"
                        >
                          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 mt-0.5">
                            <CheckCircle2 className="h-3 w-3" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Rooms — only available ones */}
              <div>
                <SectionTitle
                  kicker="Rooms"
                  title="Available rooms"
                  icon={DoorOpen}
                />

                {rooms.length === 0 ? (
                  <div className="mt-5 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
                    <div className="grid h-12 w-12 mx-auto place-items-center rounded-2xl bg-white ring-1 ring-slate-100 text-slate-400">
                      <DoorOpen className="h-5 w-5" />
                    </div>
                    <div className="mt-4 text-[15px] font-bold text-slate-900">
                      All rooms are currently full
                    </div>
                    <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
                      This hostel is fully booked at the moment. Send us a request and
                      we&apos;ll let you know the moment a bed opens up.
                    </p>
                    <div className="mt-5 flex justify-center gap-2">
                      <a
                        href={WHATSAPP_LINK(`Hi, I'd like to be on the waitlist for ${hostel.name}`)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-primary !bg-emerald-600 hover:!bg-emerald-500"
                      >
                        <MessageCircle className="h-4 w-4" /> Join waitlist
                      </a>
                      <Link href="/hostels" className="btn-outline">
                        Browse other hostels
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 space-y-3">
                    {rooms.map((r) => {
                      const utilPct = r.capacity
                        ? Math.round((r.active_occupants / r.capacity) * 100)
                        : 0;
                      return (
                        <div
                          key={r.id}
                          className="rounded-2xl border-2 border-emerald-100 bg-white p-5 hover:border-emerald-300 hover:shadow-card transition"
                        >
                          <div className="flex flex-wrap items-center gap-4">
                            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-extrabold text-[15px] shadow-md shadow-sky-500/20">
                              {r.room_number}
                            </div>

                            <div className="flex-1 min-w-[140px]">
                              <div className="font-bold text-slate-900 capitalize text-[15px]">
                                {r.room_type} room
                              </div>
                              <div className="text-[12px] text-slate-500 mt-0.5">
                                Sleeps {r.capacity} · {r.active_occupants} occupied
                              </div>
                              <div className="mt-2 h-1.5 w-32 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                                  style={{ width: `${utilPct}%` }}
                                />
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                                Per bed / month
                              </div>
                              <div className="text-lg font-extrabold text-emerald-700">
                                {fmtMoney(r.price_per_month)}
                              </div>
                            </div>

                            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold uppercase tracking-wider px-3 py-1">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              {r.available_beds} free
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* House rules */}
              {hostel.house_rules && hostel.house_rules.length > 0 && (
                <div>
                  <SectionTitle kicker="Rules" title="House rules" />
                  <div className="mt-5 rounded-2xl border border-amber-100 bg-amber-50/50 p-5 sm:p-6">
                    <ul className="space-y-3">
                      {hostel.house_rules.map((rule, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-3 text-sm text-slate-700"
                        >
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                            {i + 1}
                          </span>
                          <span className="pt-0.5">{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Nearby */}
              {hostel.nearby_places && hostel.nearby_places.length > 0 && (
                <div>
                  <SectionTitle kicker="Location" title="What&apos;s nearby" />
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {hostel.nearby_places.map((place, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3 hover:border-emerald-200 transition"
                      >
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                          <MapPin className="h-4 w-4" />
                        </div>
                        <span className="text-sm font-semibold text-slate-700">
                          {place}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ── Right column ────────────────────────────── */}
            <aside className="lg:sticky lg:top-24 h-fit space-y-5">
              {rooms.length > 0 ? (
                <BookingForm hostelSlug={hostel.slug} rooms={rooms} />
              ) : (
                <div className="card p-6 text-center">
                  <div className="grid h-12 w-12 mx-auto place-items-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
                    <DoorOpen className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-[15px] font-bold text-slate-900">
                    No beds available right now
                  </h3>
                  <p className="mt-2 text-[13px] text-slate-600 leading-relaxed">
                    This hostel is fully booked. Talk to us to be notified when a bed
                    frees up.
                  </p>
                  <a
                    href={WHATSAPP_LINK(`Hi, I'd like to be on the waitlist for ${hostel.name}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary w-full mt-5 !bg-emerald-600 hover:!bg-emerald-500"
                  >
                    <MessageCircle className="h-4 w-4" /> Join waitlist
                  </a>
                </div>
              )}

              {/* Contact card */}
              <div className="card p-6">
                <div className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
                  Need help?
                </div>
                <p className="mt-2 text-[13px] text-slate-600 leading-relaxed">
                  Talk to us directly — we&apos;re happy to answer questions or arrange
                  a viewing.
                </p>
                <div className="mt-4 space-y-2">
                  <a
                    href={WHATSAPP_LINK(`Hi, I'm interested in ${hostel.name}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary w-full !bg-emerald-600 hover:!bg-emerald-500"
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                  <a
                    href={`tel:${SITE.phone.replace(/\s/g, '')}`}
                    className="btn-outline w-full"
                  >
                    <Phone className="h-4 w-4" /> {SITE.phone}
                  </a>
                </div>
              </div>

              {/* Back link */}
              <Link
                href="/hostels"
                className="btn-ghost w-full justify-start text-[13px]"
              >
                <ArrowLeft className="h-4 w-4" /> All hostels
              </Link>
            </aside>
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ══════════════════════════════════════════════════════════════ */

function Spec({
  icon: Icon,
  label,
  value,
  tone = 'slate',
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  tone?: 'slate' | 'sky' | 'emerald' | 'rose';
}) {
  const toneCls = {
    slate:   'text-slate-700 bg-slate-50 ring-slate-100',
    sky:     'text-sky-700 bg-sky-50 ring-sky-100',
    emerald: 'text-emerald-700 bg-emerald-50 ring-emerald-100',
    rose:    'text-rose-700 bg-rose-50 ring-rose-100',
  }[tone];

  return (
    <div className="flex items-center gap-3">
      <div
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1 ${toneCls}`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
          {label}
        </div>
        <div className="text-[14px] font-bold text-slate-900 truncate">{value}</div>
      </div>
    </div>
  );
}

function SectionTitle({
  kicker,
  title,
  icon: Icon,
}: {
  kicker: string;
  title: string;
  icon?: React.ElementType;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-700">
        <span className="h-1 w-6 rounded bg-gradient-to-r from-sky-500 to-emerald-500" />
        {kicker}
      </div>
      <h2 className="mt-2 text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
        {Icon && <Icon className="h-5 w-5 text-slate-400" />}
        {title}
      </h2>
    </div>
  );
}