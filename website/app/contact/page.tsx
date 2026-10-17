'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Phone, Mail, MessageCircle, MapPin, Loader2, CheckCircle2,
  Clock, ShoppingBag, BedDouble, UtensilsCrossed, Coffee,
  ArrowRight, Sparkles, AlertCircle, Briefcase,
} from 'lucide-react';
import { FacebookIcon, InstagramIcon } from '@/components/ui/BrandIcons';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { submitInquiry } from '@/lib/api';
import { CAMPUSES } from '@/lib/config';
import { useSiteSettings } from '@/lib/site-settings';
import { cleanPhone, cn } from '@/lib/utils';

/* ══════════════════════════════════════════════════════════════
   SUBJECT PRESETS
   ══════════════════════════════════════════════════════════════ */

type InquiryType = 'contact' | 'catering' | 'career' | 'other';

interface SubjectPreset {
  key: string;
  label: string;
  icon: React.ElementType;
  type: InquiryType;
  placeholder: string;
}

const SUBJECTS: SubjectPreset[] = [
  {
    key: 'general',
    label: 'General question',
    icon: MessageCircle,
    type: 'contact',
    placeholder: 'Ask us anything…',
  },
  {
    key: 'catering',
    label: 'Event / catering',
    icon: Coffee,
    type: 'catering',
    placeholder: 'Event date, number of guests, menu ideas…',
  },
  {
    key: 'hostel',
    label: 'Hostel enquiry',
    icon: BedDouble,
    type: 'contact',
    placeholder: 'Which hostel, dates, room preference…',
  },
  {
    key: 'meal',
    label: 'Meal plan',
    icon: UtensilsCrossed,
    type: 'contact',
    placeholder: 'Which café, plan, dietary needs…',
  },
  {
    key: 'order',
    label: 'Food order',
    icon: ShoppingBag,
    type: 'contact',
    placeholder: 'Order code or restaurant, what went wrong…',
  },
  {
    key: 'career',
    label: 'Careers',
    icon: Briefcase,
    type: 'career',
    placeholder: 'Role you want, brief background…',
  },
];

/* ══════════════════════════════════════════════════════════════
   TRACK SHORTCUTS
   ══════════════════════════════════════════════════════════════ */

const TRACK_LINKS = [
  { href: '/order-status',     label: 'Food order',     icon: ShoppingBag,     tone: 'amber'   as const },
  { href: '/meal-plan-status', label: 'Meal plan',      icon: UtensilsCrossed, tone: 'emerald' as const },
  { href: '/booking-status',   label: 'Hostel booking', icon: BedDouble,       tone: 'sky'     as const },
];

const TRACK_TONES = {
  amber:   { bg: 'bg-amber-50',   ring: 'ring-amber-100',   text: 'text-amber-600' },
  emerald: { bg: 'bg-emerald-50', ring: 'ring-emerald-100', text: 'text-emerald-600' },
  sky:     { bg: 'bg-sky-50',     ring: 'ring-sky-100',     text: 'text-sky-600' },
};

/* ══════════════════════════════════════════════════════════════
   PAGE (wrapped in Suspense because of useSearchParams)
   ══════════════════════════════════════════════════════════════ */

export default function ContactPage() {
  return (
    <Suspense
      fallback={
        <div className="grid place-items-center py-24">
          <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
        </div>
      }
    >
      <ContactInner />
    </Suspense>
  );
}

function ContactInner() {
  const { settings, whatsappLink } = useSiteSettings();
  const sp = useSearchParams();

  /* ── Deep-link support: /contact?type=career&job=Senior%20Chef ── */
  const jobTitle  = sp.get('job');
  const typeParam = sp.get('type');

  const initialSubject: SubjectPreset =
    typeParam === 'career'
      ? SUBJECTS.find((s) => s.key === 'career') ?? SUBJECTS[0]
      : SUBJECTS[0];

  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [activeSubject, setActiveSubject] = useState<SubjectPreset>(initialSubject);

  /* ── Contact availability (from backend) ─────────── */
  const phone    = (settings.contact_phone   || '').trim();
  const email    = (settings.contact_email   || '').trim();
  const whatsapp = (settings.whatsapp_number || '').trim();

  const address    = (settings.physical_address || '').trim();
  const hours      = (settings.office_hours     || '').trim();
  const facebook   = (settings.facebook_url     || '').trim();
  const instagram  = (settings.instagram_url    || '').trim();

  const hasPhone     = !!phone;
  const hasEmail     = !!email;
  const hasWhatsApp  = !!whatsapp;
  const hasAddress   = !!address;
  const hasHours     = !!hours;
  const hasFacebook  = !!facebook;
  const hasInstagram = !!instagram;

  /* ── Prefill when applying for a specific job ────── */
  const prefillSubject = jobTitle ? `Application: ${jobTitle}` : '';
  const prefillMessage = jobTitle
    ? `I would like to apply for the ${jobTitle} position.\n\n[Add a short cover letter here — describe your experience, availability, and why you're a great fit.]`
    : '';

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('loading');
    const fd = new FormData(e.currentTarget);
    try {
      const res = await submitInquiry({
        type:      activeSubject.type,
        full_name: String(fd.get('full_name') ?? '').trim(),
        email:     String(fd.get('email') ?? '').trim() || undefined,
        phone:     String(fd.get('phone') ?? '').trim() || undefined,
        subject:   `${activeSubject.label} — ${String(fd.get('subject') ?? '').trim() || 'No subject'}`,
        message:   String(fd.get('message') ?? '').trim(),
        _hp:       String(fd.get('_hp') ?? ''),
      });
      setState('success');
      setMessage(res?.message ?? 'Thank you! We will get back to you shortly.');
      (e.target as HTMLFormElement).reset();
    } catch (err: any) {
      setState('error');
      setMessage(
        err?.response?.data?.message ??
        err?.response?.data?.error ??
        'Something went wrong. Please try again.',
      );
    }
  }

  return (
    <>
      <PageHero
        title={jobTitle ? 'Apply for a position' : 'Get in touch'}
        subtitle={
          jobTitle
            ? `You're applying for: ${jobTitle}`
            : "Questions, bookings, feedback — we're here to help."
        }
        image="https://images.unsplash.com/photo-1423666639041-f56000c27a9a?w=2000"
      />

      <Section>
        <Container>
          <div className="grid gap-10 lg:grid-cols-5">
            {/* ══════════════ LEFT — CHANNELS ════════════ */}
            <div className="lg:col-span-2 space-y-5">
              {/* Contact channels */}
              <div className="card p-6">
                <h3 className="font-extrabold text-slate-900 mb-1">Talk to us</h3>
                <p className="text-[12px] text-slate-500 mb-5">
                  Pick whichever is easiest — we monitor all three.
                </p>

                <ul className="space-y-3 text-sm">
                  {hasWhatsApp && (
                    <li>
                      <a
                        href={whatsappLink()}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 rounded-xl border-2 border-emerald-100 bg-emerald-50/60 p-3 hover:border-emerald-300 hover:bg-emerald-50 transition"
                      >
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white shadow-sm">
                          <MessageCircle className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] uppercase tracking-widest text-emerald-700 font-bold">
                            WhatsApp — fastest
                          </div>
                          <div className="font-bold text-slate-900 truncate">
                            {whatsapp}
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-emerald-600 shrink-0" />
                      </a>
                    </li>
                  )}

                  {hasPhone && (
                    <li>
                      <a
                        href={`tel:${cleanPhone(phone)}`}
                        className="flex items-center gap-3 rounded-xl border-2 border-sky-100 bg-sky-50/60 p-3 hover:border-sky-300 hover:bg-sky-50 transition"
                      >
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500 text-white shadow-sm">
                          <Phone className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] uppercase tracking-widest text-sky-700 font-bold">
                            Call us
                          </div>
                          <div className="font-bold text-slate-900 truncate">
                            {phone}
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-sky-600 shrink-0" />
                      </a>
                    </li>
                  )}

                  {hasEmail && (
                    <li>
                      <a
                        href={`mailto:${email}`}
                        className="flex items-center gap-3 rounded-xl border-2 border-amber-100 bg-amber-50/60 p-3 hover:border-amber-300 hover:bg-amber-50 transition"
                      >
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-sm">
                          <Mail className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] uppercase tracking-widest text-amber-700 font-bold">
                            Email
                          </div>
                          <div className="font-bold text-slate-900 truncate break-all">
                            {email}
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-amber-600 shrink-0" />
                      </a>
                    </li>
                  )}

                  {!hasPhone && !hasEmail && !hasWhatsApp && (
                    <li className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[12.5px] text-slate-600 text-center">
                      <AlertCircle className="h-4 w-4 text-amber-500 mx-auto mb-1" />
                      Contact details aren&apos;t configured yet.
                      Please check back shortly.
                    </li>
                  )}
                </ul>

                {(hasFacebook || hasInstagram) && (
                  <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                      Follow
                    </span>
                    {hasFacebook && (
                      <a
                        href={facebook}
                        target="_blank"
                        rel="noreferrer"
                        className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-600 hover:bg-sky-100 hover:text-sky-700 transition"
                        aria-label="Facebook"
                      >
                        <FacebookIcon className="h-4 w-4" />
                      </a>
                    )}
                    {hasInstagram && (
                      <a
                        href={instagram}
                        target="_blank"
                        rel="noreferrer"
                        className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-600 hover:bg-sky-100 hover:text-sky-700 transition"
                        aria-label="Instagram"
                      >
                        <InstagramIcon className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Find us */}
              {(hasAddress || hasHours || CAMPUSES.length > 0) && (
                <div className="card p-6">
                  <h3 className="font-extrabold text-slate-900 mb-4">Find us</h3>

                  {hasAddress && (
                    <div className="flex gap-3 mb-4">
                      <MapPin className="h-5 w-5 text-sky-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                          Head office
                        </div>
                        <div className="text-[13px] font-semibold text-slate-800 mt-0.5">
                          {address}
                        </div>
                      </div>
                    </div>
                  )}

                  {hasHours && (
                    <div className="flex gap-3 mb-4">
                      <Clock className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                          Opening hours
                        </div>
                        <div className="text-[13px] font-semibold text-slate-800 mt-0.5">
                          {hours}
                        </div>
                      </div>
                    </div>
                  )}

                  {CAMPUSES.length > 0 && (
                    <div className={cn('pt-4', (hasAddress || hasHours) && 'border-t border-slate-100')}>
                      <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2">
                        Our campuses
                      </div>
                      <ul className="space-y-2.5">
                        {CAMPUSES.map((c) => (
                          <li key={c.id} className="flex gap-3">
                            <MapPin className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 text-[13px]">{c.name}</div>
                              <div className="text-[11.5px] text-slate-500">
                                {c.location} · {c.tagline}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Track shortcuts */}
              <div className="card p-6">
                <h3 className="font-extrabold text-slate-900 mb-1">Already have a record?</h3>
                <p className="text-[12px] text-slate-500 mb-4">
                  No need to message us — check the status yourself.
                </p>
                <div className="space-y-2">
                  {TRACK_LINKS.map((link) => {
                    const Icon = link.icon;
                    const tone = TRACK_TONES[link.tone];
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        className="group flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-slate-300 hover:bg-slate-50 transition"
                      >
                        <div className={cn(
                          'grid h-9 w-9 shrink-0 place-items-center rounded-lg ring-1',
                          tone.bg, tone.ring, tone.text,
                        )}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="flex-1 text-[13px] font-semibold text-slate-800">
                          {link.label}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500 group-hover:translate-x-0.5 transition-all" />
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ══════════════ RIGHT — FORM ══════════════ */}
            <div className="lg:col-span-3">
              {state === 'success' ? (
                <div className="card p-12 text-center border-emerald-200 bg-emerald-50/40">
                  <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
                  <h3 className="mt-4 text-2xl font-bold text-slate-900">Message sent!</h3>
                  <p className="mt-2 text-slate-600">{message}</p>
                  <div className="mt-6 flex flex-wrap gap-2 justify-center">
                    <button onClick={() => setState('idle')} className="btn-outline">
                      Send another
                    </button>
                    {hasWhatsApp && (
                      <a
                        href={whatsappLink()}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-primary !bg-emerald-600 hover:!bg-emerald-500"
                      >
                        <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={onSubmit} className="card p-7 sm:p-9 space-y-5">
                  <div>
                    <h3 className="text-2xl font-extrabold text-slate-900">
                      {jobTitle ? `Apply for ${jobTitle}` : 'Send us a message'}
                    </h3>
                    <p className="mt-1 text-[13px] text-slate-500">
                      {jobTitle
                        ? "Tell us a bit about yourself — we'll get back to you soon."
                        : "Pick what it's about so we route it to the right team."}
                    </p>
                  </div>

                  {/* Honeypot */}
                  <input type="text" name="_hp" tabIndex={-1} autoComplete="off" className="hidden" />

                  {/* Subject preset chips */}
                  <div>
                    <label className="label">What&apos;s it about?</label>
                    <div className="flex flex-wrap gap-1.5">
                      {SUBJECTS.map((s) => {
                        const Icon = s.icon;
                        const active = activeSubject.key === s.key;
                        return (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => setActiveSubject(s)}
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-[12px] font-bold transition',
                              active
                                ? 'border-sky-500 bg-sky-50 text-sky-800'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Identity */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label">
                        Full name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        name="full_name"
                        required
                        minLength={2}
                        maxLength={150}
                        className="input"
                        placeholder="Your name"
                        autoComplete="name"
                      />
                    </div>
                    <div>
                      <label className="label">Phone</label>
                      <input
                        name="phone"
                        className="input tabular-nums"
                        placeholder="+265 9XX XXX XXX"
                        inputMode="tel"
                        autoComplete="tel"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="label">
                      Email <span className="text-rose-500">*</span>
                    </label>
                    <input
                      name="email"
                      type="email"
                      required
                      className="input"
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      So we can reply to you directly.
                    </p>
                  </div>

                  <div>
                    <label className="label">Subject</label>
                    <input
                      name="subject"
                      maxLength={200}
                      className="input"
                      placeholder={activeSubject.placeholder}
                      defaultValue={prefillSubject}
                      key={`subject-${activeSubject.key}-${jobTitle ?? ''}`}
                    />
                  </div>

                  <div>
                    <label className="label">
                      Message <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      name="message"
                      required
                      rows={6}
                      maxLength={5000}
                      className="input resize-none"
                      placeholder={activeSubject.placeholder}
                      defaultValue={prefillMessage}
                      key={`message-${activeSubject.key}-${jobTitle ?? ''}`}
                    />
                  </div>

                  {state === 'error' && (
                    <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-[13px] text-rose-700">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>{message}</div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={state === 'loading'}
                    className={cn(
                      'btn-primary w-full !py-3.5',
                      state === 'loading' && 'opacity-70',
                    )}
                  >
                    {state === 'loading' ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</>
                    ) : (
                      <><Sparkles className="h-4 w-4" /> Send message</>
                    )}
                  </button>

                  <p className="text-[11px] text-slate-500 text-center">
                    We usually reply within 24 hours
                    {hasHours ? ` · ${hours}` : ''}.
                  </p>
                </form>
              )}
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}