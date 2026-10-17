'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Loader2, AlertCircle, Clock, Mail, CalendarDays, GraduationCap,
  CreditCard, Lock, ShieldCheck, Sparkles, KeyRound, RefreshCw,
  ArrowRight, BedDouble, User, Phone, Coins,
} from 'lucide-react';
import Link from 'next/link';
import { submitHostelBooking, initiateBookingPayment } from '@/lib/api';
import { cn, fmtMoney, fmtDate } from '@/lib/utils';
import type { HostelRoom, BookingResponse } from '@/lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  hostelSlug: string;
  hostelName: string;
  rooms: HostelRoom[];
  preselectedRoomId?: number | null;
}

type State = 'form' | 'creating' | 'reserved' | 'redirecting';

export function BookingModal({
  open, onClose, hostelSlug, hostelName, rooms, preselectedRoomId,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<State>('form');
  const [error, setError] = useState('');
  const [booking, setBooking] = useState<BookingResponse | null>(null);

  const availableRooms = useMemo(
    () => rooms.filter((r) => r.available_beds > 0),
    [rooms],
  );

  const [roomId, setRoomId] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | ''>('');

  const selectedRoom =
    availableRooms.find((r) => r.id === roomId) ?? availableRooms[0];

  const rate      = selectedRoom?.price_per_month ?? 0;
  const minAmount = Math.round(rate * 2);
  const maxAmount = Math.round(rate * 4);
  const amountNum = typeof amount === 'number' ? amount : 0;
  const minOk     = amountNum >= minAmount;
  const maxOk     = amountNum <= maxAmount;

  /* ── Coverage breakdown ─────────────────────────────────────── */
  const fullMonths        = rate > 0 ? Math.floor(amountNum / rate) : 0;
  const partialRemainder  = rate > 0 ? Math.max(0, round2(amountNum - fullMonths * rate)) : 0;
  const hasPartial        = partialRemainder > 0.009;
  const monthsTouched     = fullMonths + (hasPartial ? 1 : 0);
  const lastMonthBalance  = hasPartial && rate > 0 ? round2(rate - partialRemainder) : 0;

  /* Mount flag for portal */
  useEffect(() => { setMounted(true); }, []);

  /* Body scroll lock */
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  /* Reset when opened */
  useEffect(() => {
    if (!open) return;
    setState('form');
    setError('');
    setBooking(null);
    setRoomId(preselectedRoomId ?? availableRooms[0]?.id ?? null);
    setAmount('');
  }, [open, preselectedRoomId]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Auto-fill amount when room changes */
  useEffect(() => {
    if (!selectedRoom) return;
    setAmount((cur) => {
      if (cur === '') return Math.round(selectedRoom.price_per_month * 2);
      const min = Math.round(selectedRoom.price_per_month * 2);
      const max = Math.round(selectedRoom.price_per_month * 4);
      if (cur < min || cur > max) return min;
      return cur;
    });
  }, [selectedRoom?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Esc closes */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');

    if (!selectedRoom) {
      setError('No rooms available right now.');
      return;
    }
    if (!minOk) {
      setError(`Minimum payment is ${fmtMoney(minAmount)} (2 months).`);
      return;
    }
    if (!maxOk) {
      setError(`Maximum payment is ${fmtMoney(maxAmount)} (4 months / semester).`);
      return;
    }

    setState('creating');

    const fd = new FormData(e.currentTarget);

    try {
      const res = await submitHostelBooking({
        full_name:      String(fd.get('full_name') ?? '').trim(),
        email:          String(fd.get('email') ?? '').trim(),
        phone:          String(fd.get('phone') ?? '').trim(),
        hostel_slug:    hostelSlug,
        room_id:        selectedRoom.id,
        check_in:       String(fd.get('check_in') ?? '').trim() || undefined,
        payment_amount: amountNum,                    /* exact amount typed */
        message:        String(fd.get('message') ?? '').trim() || undefined,
        _hp:            String(fd.get('_hp') ?? ''),
      });

      setBooking(res);

      if (!res?.id || !res?.checkout_available) {
        setState('reserved');
        return;
      }

      setState('redirecting');
      const { checkout_url } = await initiateBookingPayment(res.id);
      setTimeout(() => { window.location.href = checkout_url; }, 500);
    } catch (err: any) {
      setState('form');
      setError(
        err?.response?.data?.error ??
        err?.response?.data?.message ??
        'Something went wrong. Please try again.',
      );
    }
  }

  async function handlePayNow() {
    if (!booking?.id) return;
    setState('redirecting');
    setError('');
    try {
      const { checkout_url } = await initiateBookingPayment(booking.id);
      setTimeout(() => { window.location.href = checkout_url; }, 400);
    } catch (err: any) {
      setState('reserved');
      setError(err?.response?.data?.error ?? 'Could not start payment.');
    }
  }

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-stretch sm:items-center justify-center p-0 sm:p-4">
      <div onClick={onClose} className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" />

      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-5xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-full sm:max-h-[92vh]"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-slate-100 bg-white/95 backdrop-blur z-10">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.18em] text-sky-700 font-bold">
              Reserve a bed
            </div>
            <div className="text-[15px] font-extrabold text-slate-900 truncate">
              {hostelName}
            </div>
          </div>
          <button
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 transition"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {state === 'redirecting' && <RedirectingPanel />}

          {state === 'reserved' && booking && (
            <ReservedPanel booking={booking} onPay={handlePayNow} error={error} />
          )}

          {(state === 'form' || state === 'creating') && (
            <FormPanel
              rooms={availableRooms}
              selectedRoom={selectedRoom}
              onRoomChange={setRoomId}
              amount={amount}
              setAmount={setAmount}
              minAmount={minAmount}
              maxAmount={maxAmount}
              rate={rate}
              fullMonths={fullMonths}
              hasPartial={hasPartial}
              partialRemainder={partialRemainder}
              lastMonthBalance={lastMonthBalance}
              monthsTouched={monthsTouched}
              error={error}
              submitting={state === 'creating'}
              onSubmit={handleSubmit}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ══════════════════════════════════════════════════════════════
   FORM PANEL
   ══════════════════════════════════════════════════════════════ */

function FormPanel({
  rooms, selectedRoom, onRoomChange, amount, setAmount,
  minAmount, maxAmount, rate, fullMonths, hasPartial,
  partialRemainder, lastMonthBalance, monthsTouched,
  error, submitting, onSubmit,
}: {
  rooms: HostelRoom[];
  selectedRoom?: HostelRoom;
  onRoomChange: (id: number) => void;
  amount: number | '';
  setAmount: (v: number | '') => void;
  minAmount: number;
  maxAmount: number;
  rate: number;
  fullMonths: number;
  hasPartial: boolean;
  partialRemainder: number;
  lastMonthBalance: number;
  monthsTouched: number;
  error: string;
  submitting: boolean;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  const amountNum = typeof amount === 'number' ? amount : 0;
  const minOk = amountNum >= minAmount;
  const maxOk = amountNum <= maxAmount;

  return (
    <form onSubmit={onSubmit} className="grid lg:grid-cols-5">
      {/* ── FORM ─────────────────────────────────────── */}
      <div className="lg:col-span-3 p-5 sm:p-7 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-100">
        <input type="text" name="_hp" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field icon={User} label="Full Name" required>
            <input name="full_name" required className="input" placeholder="John Mbewe" disabled={submitting} />
          </Field>
          <Field icon={Phone} label="Phone" required>
            <input name="phone" required className="input" placeholder="+265 9XX XXX XXX" disabled={submitting} />
          </Field>
        </div>

        <Field icon={Mail} label="Email" hint="Receipt is sent here" required>
          <input name="email" type="email" required className="input" placeholder="you@example.com" disabled={submitting} />
        </Field>

        {/* Room picker */}
        <div>
          <label className="label">Pick a room</label>
          {rooms.length === 0 ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-[13px] text-rose-700">
              No rooms available right now.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {rooms.map((r) => {
                const active = r.id === selectedRoom?.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onRoomChange(r.id)}
                    disabled={submitting}
                    className={cn(
                      'flex items-center gap-3 text-left rounded-xl border-2 px-3 py-2.5 transition',
                      active
                        ? 'border-sky-500 bg-sky-50/60 ring-1 ring-sky-200'
                        : 'border-slate-200 hover:border-sky-300 hover:bg-slate-50',
                    )}
                  >
                    <div className={cn(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-lg font-extrabold text-[12px]',
                      active
                        ? 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white'
                        : 'bg-slate-100 text-slate-600',
                    )}>
                      {r.room_number}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-bold text-slate-900 capitalize truncate">
                        {r.room_type}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {fmtMoney(r.price_per_month)}/mo · {r.available_beds} free
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Check-in + amount */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field icon={CalendarDays} label="Move-in date" hint="Optional">
            <input
              name="check_in"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              className="input"
              disabled={submitting}
            />
          </Field>

          <div>
            <label className="label">
              <Coins className="inline h-3 w-3 mr-1" />
              Amount to pay ({selectedRoom ? 'MWK' : ''})
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={minAmount}
              max={maxAmount}
              step={1000}
              required
              className={cn(
                'input tabular-nums',
                amountNum > 0 && (!minOk || !maxOk) && 'border-rose-300 focus:border-rose-400',
              )}
              placeholder={String(minAmount || 0)}
              value={amount}
              onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
              disabled={submitting || !selectedRoom}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Any amount between {fmtMoney(minAmount)} and {fmtMoney(maxAmount)}. Odd amounts get split across months.
            </p>
          </div>
        </div>

        {/* Quick presets — 2 / 3 / 4 full months */}
        <div className="flex flex-wrap gap-1.5">
          {[2, 3, 4].map((m) => {
            const value = Math.round(rate * m);
            const active = amountNum === value;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setAmount(value)}
                disabled={submitting || !rate}
                className={cn(
                  'text-[11px] font-bold px-2.5 py-1 rounded-lg border transition disabled:opacity-40',
                  active
                    ? 'bg-sky-500 text-white border-sky-500'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-sky-300',
                )}
              >
                {m} mo · {fmtMoney(value)}
              </button>
            );
          })}
        </div>

        <div>
          <label className="label">Message (optional)</label>
          <textarea
            name="message"
            rows={2}
            className="input resize-none"
            placeholder="Any preferences?"
            disabled={submitting}
          />
        </div>

        {error && (
          <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}
      </div>

      {/* ── SUMMARY SIDE ─────────────────────────────── */}
      <aside className="lg:col-span-2 bg-gradient-to-br from-slate-50 to-white p-5 sm:p-7 lg:sticky lg:top-0 h-fit">
        <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400 font-bold">
          Live summary
        </div>

        <div className="mt-3 rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          <SummaryLine
            icon={BedDouble}
            label="Room"
            value={selectedRoom ? `${selectedRoom.room_number} · ${selectedRoom.room_type}` : '—'}
          />
          <SummaryLine
            icon={Coins}
            label="Monthly rate"
            value={rate > 0 ? `${fmtMoney(rate)}/mo` : '—'}
          />
          <SummaryLine
            icon={Clock}
            label="Coverage"
            value={
              amountNum > 0 && rate > 0 ? (
                hasPartial ? (
                  <span>
                    <strong>{fullMonths} full month{fullMonths === 1 ? '' : 's'}</strong>
                    <br />
                    <span className="text-[11px] text-slate-500">
                      + {fmtMoney(partialRemainder)} of month {monthsTouched}
                    </span>
                    <br />
                    <span className="text-[11px] text-amber-600 font-semibold">
                      Balance {fmtMoney(lastMonthBalance)}
                    </span>
                  </span>
                ) : (
                  `${fullMonths} month${fullMonths === 1 ? '' : 's'}`
                )
              ) : (
                '—'
              )
            }
          />
        </div>

        <div className="mt-4 rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 p-4 text-white shadow-lg shadow-sky-500/20">
          <div className="text-[10px] uppercase tracking-widest font-bold opacity-90">
            You pay
          </div>
          <div className="mt-1 text-3xl font-extrabold tabular-nums">
            {amountNum > 0 ? fmtMoney(amountNum) : fmtMoney(minAmount || 0)}
          </div>
          <div className="mt-1 text-[11px] opacity-90">
            Min {fmtMoney(minAmount || 0)} · Max {fmtMoney(maxAmount || 0)} (semester)
          </div>
        </div>

        <ul className="mt-4 space-y-2 text-[12px] text-slate-600">
          <li className="flex gap-2 items-start">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
            Pay by Airtel Money, Mpamba, or card.
          </li>
          <li className="flex gap-2 items-start">
            <Clock className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
            Room held 24h while you pay.
          </li>
          <li className="flex gap-2 items-start">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
            Receipt emailed + downloadable.
          </li>
        </ul>

        <button
          type="submit"
          disabled={submitting || !selectedRoom || !minOk || !maxOk}
          className={cn(
            'btn-primary w-full !py-3.5 !text-[14px] mt-5',
            (submitting || !selectedRoom || !minOk || !maxOk) && 'opacity-60',
          )}
        >
          {submitting ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> Reserving…</>
          ) : (
            <><CreditCard className="h-4 w-4" /> Reserve &amp; Pay {amountNum > 0 ? fmtMoney(amountNum) : ''}</>
          )}
        </button>

        <p className="mt-2 text-center text-[10.5px] text-slate-400">
          Secured by PayChangu · no card details stored on our servers
        </p>
      </aside>
    </form>
  );
}

/* ══════════════════════════════════════════════════════════════
   REDIRECTING
   ══════════════════════════════════════════════════════════════ */
function RedirectingPanel() {
  return (
    <div className="p-12 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
      <h3 className="mt-5 text-xl font-extrabold text-slate-900">
        Redirecting to secure payment…
      </h3>
      <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
        You&apos;ll complete your payment on PayChangu via Airtel Money, Mpamba, or card.
      </p>
      <div className="mt-5 inline-flex items-center gap-2 text-[11px] text-slate-500">
        <Lock className="h-3 w-3 text-emerald-600" /> Secure connection
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   RESERVED
   ══════════════════════════════════════════════════════════════ */
function ReservedPanel({
  booking, onPay, error,
}: { booking: BookingResponse; onPay: () => void; error: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  return (
    <div className="p-5 sm:p-8 space-y-5">
      <div className="text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700">
          <Clock className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-xl font-extrabold text-slate-900">Room reserved!</h3>
        <p className="mt-2 text-sm text-slate-600">
          Complete payment to lock your bed. Held for{' '}
          <strong className="text-amber-800">~{booking.hours_left}h</strong>.
        </p>
      </div>

      {error && (
        <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <SummaryLine
          icon={KeyRound}
          label="Booking code"
          value={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[15px] font-extrabold tracking-[0.15em] text-slate-900">
                {booking.booking_code}
              </span>
              <button
                type="button"
                onClick={copy}
                className="text-slate-400 hover:text-slate-700 text-[10px] font-bold uppercase tracking-wider"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          }
        />

        <SummaryLine
          icon={Coins}
          label="Amount due"
          value={
            <span className="text-[15px] font-extrabold text-emerald-700">
              {fmtMoney(booking.payment_amount ?? 0)}
              {booking.payment_months ? (
                <span className="text-[11px] text-slate-500 font-semibold ml-1">
                  · {booking.payment_months} mo
                </span>
              ) : null}
            </span>
          }
        />

        {booking.semester && (
          <SummaryLine
            icon={GraduationCap}
            label="Semester"
            value={
              <span>
                <strong className="text-slate-800">{booking.semester.name}</strong>
                <br />
                <span className="text-[11px] text-slate-500">
                  {fmtDate(booking.semester.start)} — {fmtDate(booking.semester.end)}
                </span>
              </span>
            }
          />
        )}
      </div>

      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 flex gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
          <Mail className="h-4 w-4" />
        </div>
        <div className="text-[12px] text-slate-700 leading-relaxed">
          We sent your booking code and payment link to your email.
        </div>
      </div>

      <button onClick={onPay} className="btn-primary w-full !py-3.5 !text-[14px]">
        <CreditCard className="h-4 w-4" /> Pay Now to Confirm
      </button>

      <Link
        href={`/booking-status?token=${booking.access_token}`}
        className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-sky-700 hover:text-sky-800 py-1"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Pay later? Open your booking
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SHARED
   ══════════════════════════════════════════════════════════════ */
function Field({
  icon: Icon, label, hint, required, children,
}: {
  icon?: React.ElementType; label: string; hint?: string; required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="label">
        {Icon && <Icon className="inline h-3 w-3 mr-1" />}
        {label}{required && ' *'}
        {hint && <span className="text-slate-400 font-normal normal-case"> — {hint}</span>}
      </label>
      {children}
    </div>
  );
}

function SummaryLine({
  icon: Icon, label, value,
}: { icon: React.ElementType; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-0.5">
          {label}
        </div>
        <div className="text-[13px] text-slate-800 font-semibold break-words">{value}</div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   HELPERS
   ══════════════════════════════════════════════════════════════ */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}