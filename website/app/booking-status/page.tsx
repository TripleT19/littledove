'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2, Search, Mail, KeyRound, AlertCircle, CheckCircle2,
  Clock, XCircle, CalendarDays, BedDouble, Building2, ArrowLeft,
  GraduationCap, Copy, Check, MessageCircle, ArrowRight,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { lookupBooking, getBookingByToken, resendBookingEmail } from '@/lib/api';
import { SITE, WHATSAPP_LINK } from '@/lib/config';
import { fmtDate, cleanPhone, cn } from '@/lib/utils';
import type { BookingStatus } from '@/lib/types';

/* ══════════════════════════════════════════════════════════════
   PAGE WRAPPER (Suspense required for useSearchParams)
   ══════════════════════════════════════════════════════════════ */

export default function BookingStatusPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <BookingStatusInner />
    </Suspense>
  );
}

function PageFallback() {
  return (
    <div className="grid place-items-center py-24">
      <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   MAIN
   ══════════════════════════════════════════════════════════════ */

type View = 'form' | 'loading' | 'found';

function BookingStatusInner() {
  const sp = useSearchParams();
  const token = sp.get('token');

  // View state — one job only
  const [view, setView] = useState<View>('form');

  // Data
  const [booking, setBooking] = useState<BookingStatus | null>(null);

  // Form state
  const [email, setEmail] = useState(sp.get('email') ?? '');
  const [code, setCode] = useState(sp.get('code') ?? '');

  // Inline error + notice messages
  const [error, setError] = useState('');

  // Resend
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState('');

  /* Auto-lookup when a token comes in from the email link */
  useEffect(() => {
    if (!token) return;

    setView('loading');
    setError('');

    getBookingByToken(token)
      .then((b) => {
        setBooking(b);
        setView('found');
      })
      .catch(() => {
        setError('This booking link is invalid or has expired.');
        setView('form');
      });
  }, [token]);

  /* Email + code lookup */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setView('loading');
    setError('');

    try {
      const b = await lookupBooking(email.trim(), code.trim().toUpperCase());
      setBooking(b);
      setView('found');
    } catch (err: any) {
      setError(
        err?.response?.data?.error ??
        'No booking found for that email and code.',
      );
      setView('form');
    }
  };

  /* Resend */
  const resend = async () => {
    if (!email.trim()) {
      setResendMsg('Enter your email above first.');
      return;
    }
    setResending(true);
    setResendMsg('');

    try {
      await resendBookingEmail(email.trim());
      setResendMsg('If we found a booking, we just sent it again. Check your inbox.');
    } catch {
      setResendMsg('Could not resend right now. Please try again shortly.');
    } finally {
      setResending(false);
    }
  };

  /* Reset back to form */
  const reset = () => {
    setBooking(null);
    setError('');
    setResendMsg('');
    setView('form');
  };

  return (
    <>
      <PageHero
        title="Check Booking Status"
        subtitle="Enter your email and booking code to see your reservation details."
        image="https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=2000"
      />

      <Section>
        <Container>
          <div className="max-w-2xl mx-auto">
            {/* ── FORM ───────────────────────────────────── */}
            {view === 'form' && (
              <form onSubmit={submit} className="card p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Find your booking
                  </h2>
                  <p className="text-sm text-slate-500 mt-1 leading-relaxed">
                    Use the code we emailed you when you reserved your bed.
                  </p>
                </div>

                <div>
                  <label htmlFor="email" className="label">
                    <Mail className="inline h-3 w-3 mr-1" />
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    className="input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div>
                  <label htmlFor="code" className="label">
                    <KeyRound className="inline h-3 w-3 mr-1" />
                    Booking code
                  </label>
                  <input
                    id="code"
                    required
                    maxLength={10}
                    className="input uppercase tracking-[0.15em] font-mono text-center text-lg"
                    placeholder="ABC123"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                </div>

                {/* Inline error */}
                {error && (
                  <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>{error}</div>
                  </div>
                )}

                <button type="submit" className="btn-primary w-full">
                  <Search className="h-4 w-4" />
                  Look up booking
                </button>

                <div className="pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={resend}
                    disabled={resending}
                    className="text-[12px] text-sky-700 font-semibold hover:text-sky-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {resending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Mail className="h-3.5 w-3.5" />
                    )}
                    Forgot your code? Resend it to my email
                  </button>
                  {resendMsg && (
                    <div className="mt-2 text-[11px] text-slate-500">
                      {resendMsg}
                    </div>
                  )}
                </div>
              </form>
            )}

            {/* ── LOADING ────────────────────────────────── */}
            {view === 'loading' && (
              <div className="card p-12 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-sky-500 mx-auto" />
                <p className="mt-4 text-sm text-slate-500">
                  Looking up your booking…
                </p>
              </div>
            )}

            {/* ── FOUND ──────────────────────────────────── */}
            {view === 'found' && booking && (
              <BookingCard booking={booking} onReset={reset} />
            )}
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   BOOKING CARD
   ══════════════════════════════════════════════════════════════ */

function BookingCard({
  booking,
  onReset,
}: {
  booking: BookingStatus;
  onReset: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard not available */
    }
  };

  const meta = statusMeta(booking);

  return (
    <div className="card overflow-hidden !p-0">
      {/* Header */}
      <div className={cn('px-6 py-5 border-b border-slate-100', meta.bg)}>
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'grid h-11 w-11 place-items-center rounded-xl bg-white ring-1',
              meta.ring,
              meta.iconColor,
            )}
          >
            <meta.icon className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className={cn('text-[15px] font-extrabold', meta.text)}>
              {meta.label}
            </div>
            <div className="text-[12px] text-slate-600 mt-0.5 leading-relaxed">
              {meta.desc}
            </div>
          </div>
        </div>
      </div>

      {/* Booking code */}
      <div className="px-6 py-5 border-b border-slate-100">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2">
          Booking code
        </div>
        <div className="flex items-center gap-2">
          <div className="text-2xl font-extrabold tracking-[0.2em] text-slate-800 font-mono">
            {booking.booking_code}
          </div>
          <button
            onClick={copyCode}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 transition"
            aria-label="Copy booking code"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Details */}
      <div className="divide-y divide-slate-100">
        <DetailRow
          icon={Building2}
          label="Hostel"
          value={booking.hostel?.name ?? '—'}
        />

        {booking.room && (
          <DetailRow
            icon={BedDouble}
            label="Room"
            value={`Room ${booking.room.room_number} · ${booking.room.room_type}`}
          />
        )}

        <DetailRow
          icon={CalendarDays}
          label="Move-in date"
          value={booking.check_in ? fmtDate(booking.check_in) : '—'}
        />

        {booking.semester_name && (
          <DetailRow
            icon={GraduationCap}
            label="Payment covers"
            value={
              <span>
                <strong className="text-slate-800">
                  {booking.semester_name}
                </strong>
                {booking.semester_start && booking.semester_end && (
                  <>
                    <br />
                    <span className="text-[11px] text-slate-500">
                      {fmtDate(booking.semester_start)} —{' '}
                      {fmtDate(booking.semester_end)}
                    </span>
                  </>
                )}
              </span>
            }
          />
        )}

        <DetailRow
          icon={Mail}
          label="Registered email"
          value={booking.email}
        />
      </div>

      {/* Actions */}
      <div className="px-6 py-4 bg-slate-50/60 flex flex-wrap gap-2">
        <button
          onClick={onReset}
          className="btn-outline btn-sm flex-1 min-w-[140px]"
        >
          <Search className="h-3.5 w-3.5" />
          Look up another
        </button>
        <a
          href={WHATSAPP_LINK(
            `Hi, I'd like to discuss booking ${booking.booking_code}`,
          )}
          target="_blank"
          rel="noreferrer"
          className="btn-primary btn-sm flex-1 min-w-[140px] !bg-emerald-600 hover:!bg-emerald-500"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Contact us
        </a>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   STATUS META
   ══════════════════════════════════════════════════════════════ */

function statusMeta(booking: BookingStatus) {
  type Tone = 'emerald' | 'amber' | 'rose' | 'slate';
  const tones: Record<
    Tone,
    { bg: string; text: string; ring: string; iconColor: string }
  > = {
    emerald: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      ring: 'ring-emerald-100',
      iconColor: 'text-emerald-600',
    },
    amber: {
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      ring: 'ring-amber-100',
      iconColor: 'text-amber-600',
    },
    rose: {
      bg: 'bg-rose-50',
      text: 'text-rose-700',
      ring: 'ring-rose-100',
      iconColor: 'text-rose-600',
    },
    slate: {
      bg: 'bg-slate-100',
      text: 'text-slate-700',
      ring: 'ring-slate-200',
      iconColor: 'text-slate-500',
    },
  };

  if (booking.status === 'paid') {
    return {
      label: 'Confirmed — payment received',
      desc: 'Your room is fully confirmed. See you on move-in day!',
      icon: CheckCircle2,
      ...tones.emerald,
    };
  }

  if (booking.status === 'expired') {
    return {
      label: 'Expired',
      desc: 'The 24-hour hold passed without payment. The room was released.',
      icon: XCircle,
      ...tones.rose,
    };
  }

  if (booking.status === 'cancelled') {
    return {
      label: 'Cancelled',
      desc: 'This booking has been cancelled.',
      icon: XCircle,
      ...tones.slate,
    };
  }

  // pending
  if (booking.is_expired) {
    return {
      label: 'Reserved — awaiting payment',
      desc: 'The 24-hour hold has passed. Your reservation is no longer active.',
      icon: Clock,
      ...tones.rose,
    };
  }

  const hoursLeft = booking.hours_left ?? 0;
  return {
    label: 'Reserved — awaiting payment',
    desc: `Room held for approximately ${hoursLeft} more hour${hoursLeft === 1 ? '' : 's'}. Complete payment to confirm.`,
    icon: Clock,
    ...tones.amber,
  };
}

/* ══════════════════════════════════════════════════════════════
   DETAIL ROW
   ══════════════════════════════════════════════════════════════ */

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-6 py-4">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-0.5">
          {label}
        </div>
        <div className="text-[13px] text-slate-800 font-semibold break-words">
          {value}
        </div>
      </div>
    </div>
  );
}