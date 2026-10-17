'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Loader2, CheckCircle2, AlertCircle, Clock, Mail, CalendarDays,
  GraduationCap, CreditCard, Lock, ShieldCheck, Sparkles, ArrowRight,
  KeyRound, RefreshCw,
} from 'lucide-react';
import {
  submitHostelBooking,
  initiateBookingPayment,
} from '@/lib/api';
import { cn, fmtMoney, fmtDate } from '@/lib/utils';
import type {
  HostelRoom,
  BookingResponse,
  SemesterInfo,
} from '@/lib/types';

interface Props {
  hostelSlug: string;
  rooms?: HostelRoom[];
}

type State = 'idle' | 'creating' | 'reserved' | 'redirecting' | 'error';

export function BookingForm({ hostelSlug, rooms = [] }: Props) {
  const [state, setState] = useState<State>('idle');
  const [message, setMessage] = useState('');
  const [booking, setBooking] = useState<BookingResponse | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);

  const availableRooms = rooms.filter((r) => r.available_beds > 0);
  const selectedRoom = availableRooms.find((r) => r.id === selectedRoomId);

  /* ══════════════════════════════════════════════════════════════
     STEP 1 — Create the booking
     ══════════════════════════════════════════════════════════════ */
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('creating');
    setMessage('');

    const fd = new FormData(e.currentTarget);
    const payload = {
      full_name:   String(fd.get('full_name') ?? '').trim(),
      email:       String(fd.get('email') ?? '').trim(),
      phone:       String(fd.get('phone') ?? '').trim(),
      hostel_slug: hostelSlug,
      room_id:     fd.get('room_id') ? Number(fd.get('room_id')) : undefined,
      check_in:    String(fd.get('check_in') ?? ''),
      message:     String(fd.get('message') ?? '').trim() || undefined,
      _hp:         String(fd.get('_hp') ?? ''),
    };

    try {
      const res = await submitHostelBooking(payload);

      if (!res?.id || !res?.checkout_available) {
        // Booking created, but payment couldn't be initiated.
        // Show the reserved state so the user can pay later.
        setBooking(res);
        setState('reserved');
        return;
      }

      // Booking created — proceed straight to payment
      setBooking(res);
      setState('redirecting');

      const { checkout_url } = await initiateBookingPayment(res.id);

      // Brief pause so the "redirecting" state is visible
      setTimeout(() => {
        window.location.href = checkout_url;
      }, 600);
    } catch (err: any) {
      setState('error');
      setMessage(
        err?.response?.data?.error ??
        err?.response?.data?.message ??
        'Something went wrong. Please try again or WhatsApp us.',
      );
    }
  }

  /* ══════════════════════════════════════════════════════════════
     STEP 2 — Pay (for the "reserved but not redirecting" state)
     ══════════════════════════════════════════════════════════════ */
  async function payNow() {
    if (!booking?.id) return;
    setState('redirecting');
    setMessage('');

    try {
      const { checkout_url } = await initiateBookingPayment(booking.id);
      setTimeout(() => {
        window.location.href = checkout_url;
      }, 400);
    } catch (err: any) {
      setState('reserved');
      setMessage(
        err?.response?.data?.error ??
        'Could not start the payment. Please try again.',
      );
    }
  }

  /* ══════════════════════════════════════════════════════════════
     REDIRECTING SCREEN
     ══════════════════════════════════════════════════════════════ */
  if (state === 'redirecting') {
    return (
      <div className="card p-10 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Loader2 className="h-7 w-7 animate-spin" />
        </div>
        <h3 className="mt-4 text-xl font-bold text-slate-900">
          Redirecting to secure payment…
        </h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          You&apos;ll be taken to PayChangu to complete your payment via Airtel
          Money, Mpamba, or card.
        </p>
        <div className="mt-5 inline-flex items-center gap-2 text-[11px] text-slate-500">
          <Lock className="h-3 w-3 text-emerald-600" />
          Secure connection · Powered by PayChangu
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════
     RESERVED STATE — booking created, awaiting payment
     ══════════════════════════════════════════════════════════════ */
  if (state === 'reserved' && booking) {
    return (
      <ReservedPanel
        booking={booking}
        selectedRoom={selectedRoom}
        onPay={payNow}
        message={message}
      />
    );
  }

  /* ══════════════════════════════════════════════════════════════
     FORM
     ══════════════════════════════════════════════════════════════ */
  return (
    <form onSubmit={onSubmit} className="card p-6 sm:p-8 space-y-5">
      <div>
        <h3 className="text-xl font-extrabold text-slate-900">
          Reserve your bed
        </h3>
        <p className="text-sm text-slate-500 mt-1 leading-relaxed">
          Pay securely online. Your room is held while you complete the payment.
        </p>
      </div>

      {/* Honeypot */}
      <input
        type="text"
        name="_hp"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      {/* Name + phone */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="full_name" className="label">
            Full Name *
          </label>
          <input
            id="full_name"
            name="full_name"
            required
            className="input"
            placeholder="e.g. John Mbewe"
            disabled={state === 'creating'}
          />
        </div>
        <div>
          <label htmlFor="phone" className="label">
            Phone *
          </label>
          <input
            id="phone"
            name="phone"
            required
            className="input"
            placeholder="+265 9XX XXX XXX"
            disabled={state === 'creating'}
          />
        </div>
      </div>

      {/* Email */}
      <div>
        <label htmlFor="email" className="label">
          Email *{' '}
          <span className="text-slate-400 font-normal normal-case">
            — we send your receipt here
          </span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          className="input"
          placeholder="you@example.com"
          disabled={state === 'creating'}
        />
      </div>

      {/* Room picker */}
      {availableRooms.length > 0 && (
        <div>
          <label htmlFor="room_id" className="label">
            Preferred Room
          </label>
          <select
            id="room_id"
            name="room_id"
            className="input"
            disabled={state === 'creating'}
            onChange={(e) =>
              setSelectedRoomId(e.target.value ? Number(e.target.value) : null)
            }
          >
            <option value="">Any available room</option>
            {availableRooms.map((r) => (
              <option key={r.id} value={r.id}>
                Room {r.room_number} · {r.room_type} ·{' '}
                {fmtMoney(r.price_per_month)}/month
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Move-in date */}
      <div>
        <label htmlFor="check_in" className="label">
          Move-in Date *
        </label>
        <input
          id="check_in"
          name="check_in"
          type="date"
          required
          min={new Date().toISOString().slice(0, 10)}
          className="input"
          disabled={state === 'creating'}
        />
        <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
          Day you&apos;ll actually move in. Payment is for the full semester —
          price doesn&apos;t change.
        </p>
      </div>

      {/* Message */}
      <div>
        <label htmlFor="message" className="label">
          Message (optional)
        </label>
        <textarea
          id="message"
          name="message"
          rows={2}
          className="input resize-none"
          placeholder="Any preferences or questions?"
          disabled={state === 'creating'}
        />
      </div>

      {/* Error */}
      {state === 'error' && message && (
        <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{message}</div>
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={state === 'creating'}
        className={cn('btn-primary w-full !py-3.5', state === 'creating' && 'opacity-70')}
      >
        {state === 'creating' ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Reserving your room…
          </>
        ) : (
          <>
            <CreditCard className="h-4 w-4" />
            Reserve &amp; Pay Now
          </>
        )}
      </button>

      {/* Trust bar */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-500 pt-1">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3 w-3 text-emerald-600" />
          Secure checkout
        </span>
        <span className="inline-flex items-center gap-1">
          <Lock className="h-3 w-3 text-emerald-600" />
          PayChangu
        </span>
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3 w-3 text-emerald-600" />
          Instant confirmation
        </span>
      </div>
    </form>
  );
}

/* ══════════════════════════════════════════════════════════════
   RESERVED PANEL
   ══════════════════════════════════════════════════════════════ */

function ReservedPanel({
  booking,
  selectedRoom,
  onPay,
  message,
}: {
  booking: BookingResponse;
  selectedRoom?: HostelRoom;
  onPay: () => void;
  message: string;
}) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="card p-6 sm:p-8 space-y-5 border-amber-200 bg-gradient-to-br from-amber-50/40 to-white">
      {/* Header */}
      <div className="text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700">
          <Clock className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-xl font-extrabold text-slate-900">
          Room reserved!
        </h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Complete payment to confirm your bed. The room is held for{' '}
          <strong className="text-amber-800">
            ~{booking.hours_left} hour{booking.hours_left === 1 ? '' : 's'}
          </strong>
          .
        </p>
      </div>

      {/* Payment error / notice */}
      {message && (
        <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{message}</div>
        </div>
      )}

      {/* Booking summary */}
      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <SummaryRow
          icon={KeyRound}
          label="Booking code"
          value={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[15px] font-extrabold tracking-[0.15em] text-slate-900">
                {booking.booking_code}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="text-slate-400 hover:text-slate-700 text-[10px] font-bold uppercase tracking-wider"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          }
        />

        {selectedRoom && (
          <SummaryRow
            icon={CalendarDays}
            label="Room"
            value={`Room ${selectedRoom.room_number} · ${selectedRoom.room_type}`}
          />
        )}

        {selectedRoom && (
          <SummaryRow
            icon={CreditCard}
            label="Amount due"
            value={
              <span className="text-[15px] font-extrabold text-emerald-700">
                {fmtMoney(selectedRoom.price_per_month)}
              </span>
            }
          />
        )}

        {booking.semester && (
          <SummaryRow
            icon={GraduationCap}
            label="Semester"
            value={
              <span>
                <strong className="text-slate-800">
                  {booking.semester.name}
                </strong>
                <br />
                <span className="text-[11px] text-slate-500">
                  {fmtDate(booking.semester.start)} — {fmtDate(booking.semester.end)}
                </span>
              </span>
            }
          />
        )}
      </div>

      {/* Email reminder */}
      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 flex gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
          <Mail className="h-4 w-4" />
        </div>
        <div className="text-[12px] text-slate-700 leading-relaxed">
          We sent your booking code and payment link to your email. Keep that
          email — it has everything you need.
        </div>
      </div>

      {/* Primary CTA — Pay Now */}
      <button
        type="button"
        onClick={onPay}
        className="btn-primary w-full !py-3.5 !text-[14px]"
      >
        <CreditCard className="h-4 w-4" />
        Pay Now to Confirm
      </button>

      {/* Trust bar */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3 w-3 text-emerald-600" />
          Secure payment
        </span>
        <span className="inline-flex items-center gap-1">
          <Lock className="h-3 w-3 text-emerald-600" />
          Powered by PayChangu
        </span>
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3 w-3 text-emerald-600" />
          Instant confirmation
        </span>
      </div>

      {/* Pay later link */}
      <Link
        href={`/booking-status?token=${booking.access_token}`}
        className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-sky-700 hover:text-sky-800 py-2"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Prefer to pay later? Open your booking
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

function SummaryRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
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