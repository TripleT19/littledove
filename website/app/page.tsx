import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Utensils, BedDouble, ShieldCheck, MapPin, Star, Sparkles, Coffee, Users } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { getHostels, getOutlets, getTestimonials } from '@/lib/api';
import { CAMPUSES, WHATSAPP_LINK } from '@/lib/config';
import { fmtMoney, GENDER_LABEL, GENDER_TONE } from '@/lib/utils';

export const revalidate = 300; // ISR — 5 min

export default async function HomePage() {
  const [hostels, outlets, testimonials] = await Promise.all([
    getHostels(), getOutlets(), getTestimonials(),
  ]);

  return (
    <>
      {/* ── HERO ────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src="https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=2000"
            alt=""
            fill
            priority
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-sky-900/85 via-sky-800/75 to-emerald-900/80" />
        </div>

        <Container className="relative py-20 sm:py-28 lg:py-36 text-white">
          <div className="max-w-3xl animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur ring-1 ring-white/20 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest mb-5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
              Serving UNILIA since day one
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05]">
              Great food.<br />
              Safe stays.<br />
              <span className="bg-gradient-to-r from-sky-300 to-emerald-300 bg-clip-text text-transparent">
                Right on campus.
              </span>
            </h1>

            <p className="mt-6 text-base sm:text-lg text-white/85 leading-relaxed max-w-2xl">
              Little Dove Investments runs trusted restaurants, cafés and student hostels at the
              University of Livingstonia — Laws Campus and Kaning&apos;ina Campus.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/hostels" className="btn-primary !bg-white !text-sky-700 hover:!bg-sky-50 !shadow-xl">
                <BedDouble className="h-4 w-4" />
                Find a Hostel
              </Link>
              <Link href="/restaurants" className="btn-outline !bg-white/10 !text-white !border-white/30 hover:!bg-white/20 hover:!text-white">
                <Utensils className="h-4 w-4" />
                View Menus
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-3 max-w-lg gap-4">
              {[
                { v: `${hostels.length}`, l: 'Hostels' },
                { v: `${outlets.length}`, l: 'Outlets' },
                { v: '24/7', l: 'Support' },
              ].map((s) => (
                <div key={s.l} className="rounded-xl bg-white/10 backdrop-blur ring-1 ring-white/15 p-3 text-center">
                  <div className="text-2xl sm:text-3xl font-extrabold">{s.v}</div>
                  <div className="text-[10px] uppercase tracking-widest text-white/70 font-bold mt-1">{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* ── SERVICES ────────────────────────────────────────── */}
      <Section>
        <Container>
          <SectionHeading
            eyebrow="What we do"
            title="Three services. One standard of care."
            description="From a hot plate of food to a secure bed — we run the day-to-day essentials UNILIA students rely on."
          />

          <div className="mt-14 grid gap-6 md:grid-cols-3">
            <ServiceCard
              icon={Utensils}
              title="Restaurants & Cafés"
              desc="Fresh, affordable meals and coffee at both campuses. Open early, closed late."
              href="/restaurants"
              image="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1200"
              tone="from-sky-500 to-sky-600"
            />
            <ServiceCard
              icon={BedDouble}
              title="Student Hostels"
              desc="Boys, Girls and Executive accommodation — all safe, modern, and walking distance."
              href="/hostels"
              image="https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?w=1200"
              tone="from-emerald-500 to-emerald-600"
            />
            <ServiceCard
              icon={Coffee}
              title="Meal Plans"
              desc="Prepaid monthly meal plans — save money, skip the queue, eat well."
              href="/meal-plans"
              image="https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200"
              tone="from-amber-500 to-amber-600"
            />
          </div>
        </Container>
      </Section>

      {/* ── CAMPUSES ────────────────────────────────────────── */}
      <Section className="bg-white">
        <Container>
          <SectionHeading
            eyebrow="Two campuses"
            title="Wherever you study, we're close by"
          />
          <div className="mt-14 grid gap-6 lg:grid-cols-2">
            {CAMPUSES.map((c, i) => (
              <div
                key={c.id}
                className="relative overflow-hidden rounded-3xl min-h-[320px] group"
              >
                <Image
                  src={i === 0
                    ? 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=1600'
                    : 'https://images.unsplash.com/photo-1562774053-701939374585?w=1600'}
                  alt={c.name}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent" />
                <div className="absolute inset-0 p-8 flex flex-col justify-end text-white">
                  <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-emerald-300 font-bold mb-2">
                    <MapPin className="h-3.5 w-3.5" />
                    {c.location}
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-extrabold">{c.name}</h3>
                  <p className="text-sm text-white/80 mt-1">{c.tagline}</p>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* ── HOSTEL PREVIEW ──────────────────────────────────── */}
      <Section>
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <SectionHeading
              align="left"
              eyebrow="Accommodation"
              title="Our Hostels"
              description="Safe, well-managed student residences — Boys, Girls, and Executive."
              className="!max-w-xl"
            />
            <Link href="/hostels" className="btn-outline">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {hostels.slice(0, 3).map((h) => (
              <Link key={h.id} href={`/hostels/${h.slug}`} className="card overflow-hidden hover:shadow-card-hover hover:-translate-y-1 group">
                <div className="relative aspect-[4/3] overflow-hidden">
                  <Image
                    src={h.hero_image ?? 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=1200'}
                    alt={h.name}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className={`absolute top-3 left-3 badge ring-1 backdrop-blur ${GENDER_TONE[h.gender]}`}>
                    {GENDER_LABEL[h.gender]}
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-bold text-slate-900 leading-tight">{h.name}</h3>
                  <p className="text-sm text-slate-500 mt-1 line-clamp-2">{h.description}</p>
                  <div className="mt-4 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">From</div>
                      <div className="text-lg font-extrabold text-emerald-700">
                        {fmtMoney(h.from_price ?? 0)}
                        <span className="text-xs font-normal text-slate-400">/mo</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Available</div>
                      <div className="text-sm font-bold text-sky-700">
                        {h.available_beds ?? 0} bed{h.available_beds === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </Section>

      {/* ── WHY US ──────────────────────────────────────────── */}
      <Section className="bg-white">
        <Container>
          <SectionHeading eyebrow="Why choose us" title="Trusted by students and parents" />
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <WhyCard icon={ShieldCheck} title="Safety First" desc="24/7 security, CCTV and on-site staff at every hostel." />
            <WhyCard icon={Users} title="Campus-close" desc="Walk to class in minutes. No transport costs." />
            <WhyCard icon={Utensils} title="Quality Food" desc="Fresh ingredients, local recipes, fair prices." />
            <WhyCard icon={Star} title="Trusted Service" desc="Years of serving the UNILIA community." />
          </div>
        </Container>
      </Section>

      {/* ── TESTIMONIALS ────────────────────────────────────── */}
      <Section>
        <Container>
          <SectionHeading eyebrow="Testimonials" title="What our residents say" />
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <div key={t.id} className="card p-6">
                <div className="flex gap-0.5 mb-3 text-amber-500">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-500" />
                  ))}
                </div>
                <p className="text-slate-700 leading-relaxed text-[15px]">&ldquo;{t.quote}&rdquo;</p>
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="font-bold text-slate-900 text-sm">{t.name}</div>
                  {t.role && <div className="text-xs text-slate-500 mt-0.5">{t.role}</div>}
                </div>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* ── CTA ─────────────────────────────────────────────── */}
      <Section>
        <Container>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-600 via-sky-700 to-emerald-700 px-6 py-16 sm:p-16 text-white text-center">
            <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
            <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
            <div className="relative max-w-2xl mx-auto">
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                Ready to book your stay?
              </h2>
              <p className="mt-4 text-white/85 text-base sm:text-lg leading-relaxed">
                Reserve a bed at any of our hostels in under a minute. We&apos;ll confirm within 24 hours.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/book" className="btn-primary !bg-white !text-sky-700 hover:!bg-sky-50 !shadow-xl">
                  Book Online <ArrowRight className="h-4 w-4" />
                </Link>
                <a href={WHATSAPP_LINK('Hello, I would like to book a hostel')} target="_blank" rel="noreferrer" className="btn-outline !bg-white/10 !text-white !border-white/30 hover:!bg-white/20 hover:!text-white">
                  Chat on WhatsApp
                </a>
              </div>
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ── Sub-components ────────────────────────────────────── */

function ServiceCard({
  icon: Icon, title, desc, href, image, tone,
}: {
  icon: React.ElementType; title: string; desc: string; href: string;
  image: string; tone: string;
}) {
  return (
    <Link href={href} className="card overflow-hidden group hover:shadow-card-hover hover:-translate-y-1">
      <div className="relative aspect-[16/10] overflow-hidden">
        <Image src={image} alt={title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" />
        <div className={`absolute inset-0 bg-gradient-to-br ${tone} opacity-30`} />
        <div className={`absolute top-4 left-4 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br ${tone} text-white shadow-lg`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="p-6">
        <h3 className="text-xl font-bold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
        <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-sky-700 group-hover:gap-2.5 transition-all">
          Learn more <ArrowRight className="h-4 w-4" />
        </div>
      </div>
    </Link>
  );
}

function WhyCard({ icon: Icon, title, desc }: { icon: React.ElementType; title: string; desc: string }) {
  return (
    <div className="text-center p-6 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:shadow-card transition">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 font-bold text-slate-900">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{desc}</p>
    </div>
  );
}