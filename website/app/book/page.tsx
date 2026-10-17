import Link from 'next/link';
import {
  BedDouble, Utensils, ShoppingBag, Coffee, DoorOpen,
  ArrowRight, CreditCard, Mail, Clock, CheckCircle2,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { BookingForm } from '@/components/hostels/BookingForm';
import { getHostels } from '@/lib/api';
import { safeSlug } from '@/lib/slug';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/* ══════════════════════════════════════════════════════════════
   WHAT YOU CAN BOOK
   Three services are fully online (pay with Mobile Money). The
   fourth (catering) is a manual inquiry — everything else is
   instant, code-based, and trackable from `/…-status`.
   ══════════════════════════════════════════════════════════════ */

interface Service {
  key: string;
  label: string;
  description: string;
  icon: React.ElementType;
  href: string;
  tone: 'sky' | 'emerald' | 'amber' | 'rose';
  online: boolean;
  statusHref?: string;
  statusLabel?: string;
}

const SERVICES: Service[] = [
  {
    key: 'hostel',
    label: 'Book a hostel room',
    description: 'Reserve your bed. Confirm with Mobile Money and get your code by email.',
    icon: BedDouble,
    href: '#hostel-booking',
    tone: 'sky',
    online: true,
    statusHref: '/booking-status',
    statusLabel: 'Already booked?',
  },
  {
    key: 'meal',
    label: 'Subscribe to a meal plan',
    description: 'Prepay for breakfast, half-meal, or full-meal at any of our cafés.',
    icon: Utensils,
    href: '/meal-plans',
    tone: 'emerald',
    online: true,
    statusHref: '/meal-plan-status',
    statusLabel: 'Check my plan',
  },
  {
    key: 'food',
    label: 'Order food',
    description: 'Order from a restaurant or café for pickup or delivery.',
    icon: ShoppingBag,
    href: '/restaurants',
    tone: 'amber',
    online: true,
    statusHref: '/order-status',
    statusLabel: 'Track an order',
  },
  {
    key: 'catering',
    label: 'Event catering',
    description: 'Birthdays, meetings, graduations — talk to us about bulk catering.',
    icon: Coffee,
    href: '/contact',
    tone: 'rose',
    online: false,
  },
];

const TONES: Record<Service['tone'], {
  bg: string; ring: string; iconBg: string; iconText: string; hover: string;
}> = {
  sky: {
    bg: 'from-sky-50 to-white',
    ring: 'border-sky-100 hover:border-sky-300',
    iconBg: 'bg-sky-100',
    iconText: 'text-sky-700',
    hover: 'group-hover:text-sky-700',
  },
  emerald: {
    bg: 'from-emerald-50 to-white',
    ring: 'border-emerald-100 hover:border-emerald-300',
    iconBg: 'bg-emerald-100',
    iconText: 'text-emerald-700',
    hover: 'group-hover:text-emerald-700',
  },
  amber: {
    bg: 'from-amber-50 to-white',
    ring: 'border-amber-100 hover:border-amber-300',
    iconBg: 'bg-amber-100',
    iconText: 'text-amber-700',
    hover: 'group-hover:text-amber-700',
  },
  rose: {
    bg: 'from-rose-50 to-white',
    ring: 'border-rose-100 hover:border-rose-300',
    iconBg: 'bg-rose-100',
    iconText: 'text-rose-700',
    hover: 'group-hover:text-rose-700',
  },
};

const TRUST = [
  { icon: CreditCard,    label: 'Secure Mobile Money',  desc: 'PayChangu-powered checkout' },
  { icon: Mail,          label: 'Instant confirmation', desc: 'Code + tracking link by email' },
  { icon: Clock,         label: 'Real-time status',     desc: 'Track anytime, no login needed' },
  { icon: CheckCircle2,  label: 'No hidden fees',       desc: 'Same price, online or in person' },
];

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default async function BookPage() {
  const hostels = (await getHostels()).filter((h) => safeSlug(h.slug) !== null);

  /* Prefer a hostel that actually has beds available */
  const primary = hostels.find((h) => h.available_beds > 0) ?? hostels[0] ?? null;
  const primarySlug = safeSlug(primary?.slug);

  return (
    <>
      <PageHero
        title="Book with us"
        subtitle="Hostels, meal plans, food orders, and catering — all in one place."
        image="https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=2000"
      />

      {/* ══ SERVICE PICKER ═════════════════════════════════ */}
      <Section>
        <Container>
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-2 rounded-full bg-sky-50 ring-1 ring-sky-100 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-700 mb-4">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-sky-500 opacity-75 animate-ping" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-sky-500" />
                </span>
                Online booking
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                What would you like to book?
              </h2>
              <p className="mt-3 text-[15px] text-slate-600 leading-relaxed max-w-2xl mx-auto">
                Three services are fully online — pay with Mobile Money, get your code
                by email, and track everything in real time.
              </p>
            </div>

            {/* Tiles */}
            <div className="grid gap-4 sm:grid-cols-2">
              {SERVICES.map((s) => (
                <ServiceTile key={s.key} service={s} />
              ))}
            </div>
          </div>
        </Container>
      </Section>

      {/* ══ HOSTEL BOOKING FORM ════════════════════════════ */}
      <Section id="hostel-booking" className="pt-0">
        <Container>
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-sky-50 ring-1 ring-sky-100 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-700 mb-3">
                <BedDouble className="h-3 w-3" />
                Step 1 of 1
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                Reserve your bed
              </h2>
              <p className="mt-2 text-[13.5px] text-slate-600 leading-relaxed max-w-lg mx-auto">
                Your bed is held for 24&nbsp;hours while you complete payment. Nothing
                is charged until you confirm on the PayChangu page.
              </p>
            </div>

            {!primarySlug ? (
              <NoHostelsCard />
            ) : (
              <div className="space-y-5">
                {/* Context banner */}
                <div className="card p-4 sm:p-5 bg-gradient-to-br from-sky-50/70 to-white border-sky-100 flex items-start gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-200">
                    <DoorOpen className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 text-[13px] text-slate-700 leading-relaxed">
                    Booking will be for{' '}
                    <strong className="text-slate-900">{primary?.name}</strong>
                    {primary && primary.available_beds > 0 ? (
                      <>
                        {' '}— <strong className="text-emerald-700">
                          {primary.available_beds} bed
                          {primary.available_beds === 1 ? '' : 's'} available
                        </strong>.
                      </>
                    ) : null}
                    {' '}Want a different hostel?{' '}
                    <Link href="/hostels" className="font-bold text-sky-700 underline">
                      Pick one from the hostels page
                    </Link>
                    .
                  </div>
                </div>

                <BookingForm hostelSlug={primarySlug} />

                <div className="text-center pt-2">
                  <Link
                    href="/booking-status"
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-sky-700 hover:text-sky-800"
                  >
                    Already booked? View your status
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </Container>
      </Section>

      {/* ══ TRUST STRIP ════════════════════════════════════ */}
      <Section className="pt-0">
        <Container>
          <div className="max-w-5xl mx-auto rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {TRUST.map((t) => {
                const Icon = t.icon;
                return (
                  <div key={t.label} className="flex items-start gap-2.5">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-500 ring-1 ring-slate-100">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-bold text-slate-900">
                        {t.label}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        {t.desc}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   SERVICE TILE
   ══════════════════════════════════════════════════════════════ */

function ServiceTile({ service }: { service: Service }) {
  const Icon = service.icon;
  const tone = TONES[service.tone];

  return (
    <Link
      href={service.href}
      className={cn(
        'group relative flex flex-col gap-3 rounded-2xl border-2 bg-gradient-to-br p-5 transition-all duration-300',
        'hover:-translate-y-0.5 hover:shadow-lg',
        tone.bg,
        tone.ring,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={cn(
          'grid h-11 w-11 place-items-center rounded-xl transition-transform group-hover:scale-105',
          tone.iconBg,
          tone.iconText,
        )}>
          <Icon className="h-5 w-5" />
        </div>

        {service.online ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 text-white px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider">
            <span className="h-1 w-1 rounded-full bg-white" />
            Online
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-600 px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider">
            Enquiry
          </span>
        )}
      </div>

      <div>
        <div className={cn(
          'text-[15px] font-extrabold text-slate-900 transition-colors',
          tone.hover,
        )}>
          {service.label}
        </div>
        <p className="mt-1 text-[12.5px] text-slate-600 leading-relaxed">
          {service.description}
        </p>
      </div>

      <div className="mt-auto pt-2 flex items-center justify-between gap-2 border-t border-slate-200/60">
        {service.statusHref ? (
          <span className="text-[11px] text-slate-500">
            {service.statusLabel}
          </span>
        ) : (
          <span className="text-[11px] text-slate-500">We reply within 24h</span>
        )}
        <span className={cn(
          'inline-flex items-center gap-1 text-[11.5px] font-bold text-slate-500 transition-colors',
          tone.hover,
        )}>
          Continue
          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

/* ══════════════════════════════════════════════════════════════
   EMPTY STATE
   ══════════════════════════════════════════════════════════════ */

function NoHostelsCard() {
  return (
    <div className="card p-10 text-center max-w-lg mx-auto">
      <div className="grid h-12 w-12 mx-auto place-items-center rounded-2xl bg-slate-100 text-slate-400">
        <DoorOpen className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-lg font-bold text-slate-900">
        No hostels available right now
      </h3>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
        We&apos;re updating our listings. Check back shortly, or get in touch and
        we&apos;ll help you find a room.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/hostels" className="btn-outline">
          Browse hostels
        </Link>
        <Link href="/contact" className="btn-primary">
          Contact us
        </Link>
      </div>
    </div>
  );
}