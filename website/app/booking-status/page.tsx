'use client';

import { useState, useEffect, Suspense, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2, Search, Mail, KeyRound, AlertCircle, CheckCircle2,
  Clock, XCircle, CalendarDays, BedDouble, Building2, Copy, Check,
  MessageCircle, CreditCard, Lock, ShieldCheck, Sparkles,
  FileDown, ExternalLink, Wallet, Receipt, Plus, Upload,
  FileCheck2, RefreshCw, LogOut, Landmark, Smartphone, X,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import {
  lookupBooking, getBookingByToken, resendBookingEmail,
  initiateBookingPayment, payMoreOnBooking,
} from '@/lib/api';
import { WHATSAPP_LINK } from '@/lib/config';
import { fmtDate, cn } from '@/lib/utils';
import type { BookingStatus, PaymentCoverage } from '@/lib/types';

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/public'
).replace(/\/$/, '');

const moneyFmt = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2, minimumFractionDigits: 0,
});
const money = (n: number | null | undefined) => moneyFmt.format(Number(n ?? 0));

/* ─── Payment details type ───────────────────────────────────── */

interface PaymentDetails {
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  airtel_money_number: string;
  airtel_money_name: string;
  mpamba_number: string;
  mpamba_name: string;
}

const EMPTY_PAYMENT_DETAILS: PaymentDetails = {
  bank_name: '',
  bank_account_name: '',
  bank_account_number: '',
  airtel_money_number: '',
  airtel_money_name: '',
  mpamba_number: '',
  mpamba_name: '',
};

function hasAnyDetails(d: PaymentDetails): boolean {
  return !!(d.bank_account_number || d.airtel_money_number || d.mpamba_number);
}

/* ─── Date helper ────────────────────────────────────────────── */

function monthLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    const [y, m] = iso.split('-').map(Number);
    if (!y || !m) return iso;
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

/* ─── Live tracking ──────────────────────────────────────────── */

const POLL_INTERVAL_MS = 8000;

function bookingSignature(b: BookingStatus): string {
  const topUps = (b.top_up_requests ?? [])
    .map((t) => `${t.id}:${t.status}:${t.amount}`)
    .sort()
    .join(',');
  return [
    b.status,
    b.payment_status,
    b.payment_amount ?? '',
    b.payment_confirmed_at ?? '',
    b.is_expired ? '1' : '0',
    b.checked_out ? '1' : '0',
    b.receipt_number ?? '',
    topUps,
  ].join('|');
}

function isTerminalStatus(b: BookingStatus): boolean {
  return (
    b.status === 'cancelled' ||
    b.status === 'expired' ||
    b.is_expired === true ||
    b.checked_out === true
  );
}

/* ─── Days-based countdown ───────────────────────────────────── */

function hoursUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.ceil((t - Date.now()) / (1000 * 60 * 60)));
}

function formatDaysLeft(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return '';
  if (hours <= 0) return 'Expired';
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} left`;
  const days = Math.ceil(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} left`;
}

function countdownLabel(
  reservedUntil: string | null | undefined,
  hoursLeft: number | null | undefined,
): string {
  const fromIso = hoursUntil(reservedUntil);
  if (fromIso !== null) return formatDaysLeft(fromIso);
  return formatDaysLeft(hoursLeft ?? null);
}

/* ─── Coverage ───────────────────────────────────────────────── */

function monthsForStart(start?: string | null): number {
  if (!start) return 4;
  const d = new Date(start);
  if (isNaN(d.getTime())) return 4;
  const m = d.getMonth() + 1;
  return m === 5 || m === 6 ? 3 : 4;
}

function computeCoverage(
  amount?: number | null,
  rate?: number | null,
  semesterStart?: string | null,
  monthsFallback?: number | null,
): PaymentCoverage | null {
  if (!amount || amount <= 0) return null;

  let effectiveRate = rate && rate > 0 ? rate : 0;
  if (effectiveRate <= 0 && monthsFallback && monthsFallback > 0) {
    effectiveRate = Math.round((amount / monthsFallback) * 100) / 100;
  }
  if (effectiveRate <= 0) return null;

  const full   = Math.floor(amount / effectiveRate);
  const rem    = Math.round((amount - full * effectiveRate) * 100) / 100;
  const hasP   = rem > 0.009;
  const sm     = monthsForStart(semesterStart);

  return {
    rate: effectiveRate,
    amount,
    full_months: full,
    partial_amount: hasP ? rem : 0,
    partial_balance: hasP ? Math.round((effectiveRate - rem) * 100) / 100 : 0,
    months_touched: full + (hasP ? 1 : 0),
    has_partial: hasP,
    semester_months: sm,
    semester_amount: Math.round(effectiveRate * sm * 100) / 100,
    semester_balance: Math.max(0, Math.round((effectiveRate * sm - amount) * 100) / 100),
    is_semester_paid: amount >= effectiveRate * sm - 0.009,
  };
}

/* ══════════════════════════════════════════════════════════════ */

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

type View = 'form' | 'loading' | 'found';

function BookingStatusInner() {
  const sp    = useSearchParams();
  const token = sp.get('token');

  const [view, setView]           = useState<View>('form');
  const [booking, setBooking]     = useState<BookingStatus | null>(null);
  const [error, setError]         = useState('');
  const [email, setEmail]         = useState(sp.get('email') ?? '');
  const [code, setCode]           = useState(sp.get('code') ?? '');
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState('');
  const [justUpdated, setJustUpdated] = useState(false);

  useEffect(() => {
    if (!justUpdated) return;
    const id = setTimeout(() => setJustUpdated(false), 3000);
    return () => clearTimeout(id);
  }, [justUpdated]);

  useEffect(() => {
    if (!token) return;
    setView('loading');
    setError('');
    const paid = sp.get('paid') === '1';

    (async () => {
      try {
        if (paid) {
          await fetch(`${API_BASE}/bookings/${encodeURIComponent(token)}/verify`)
            .catch(() => null);
        }
        setBooking(await getBookingByToken(token));
        setView('found');
      } catch {
        setError('This booking link is invalid or has expired.');
        setView('form');
      }
    })();
  }, [token, sp]);

  const terminal = booking ? isTerminalStatus(booking) : false;

  useEffect(() => {
    if (!token || terminal) return;
    let cancelled = false;

    const tick = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

      try {
        const fresh = await getBookingByToken(token);
        if (cancelled) return;

        setBooking((prev) => {
          if (!prev) return prev;
          if (isTerminalStatus(prev)) return prev;
          if (bookingSignature(fresh) === bookingSignature(prev)) return prev;
          setJustUpdated(true);
          return fresh;
        });
      } catch { /* silent */ }
    };

    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => { cancelled = true; clearInterval(id); };
  }, [token, terminal]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setView('loading');
    setError('');
    try {
      setBooking(await lookupBooking(email.trim(), code.trim().toUpperCase()));
      setView('found');
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'No booking found for that email and code.');
      setView('form');
    }
  };

  const resend = async () => {
    if (!email.trim()) { setResendMsg('Enter your email above first.'); return; }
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

  const reset = () => {
    setBooking(null);
    setError('');
    setResendMsg('');
    setJustUpdated(false);
    setView('form');
  };

  const refresh = async () => {
    if (!booking) return;
    try {
      const b = token
        ? await getBookingByToken(token)
        : await lookupBooking(booking.email, booking.booking_code);
      if (bookingSignature(b) !== bookingSignature(booking)) {
        setBooking(b);
        setJustUpdated(true);
      }
    } catch { /* ignore */ }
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
            {view === 'form' && (
              <FormView
                email={email} setEmail={setEmail}
                code={code} setCode={setCode}
                onSubmit={submit} onResend={resend}
                resending={resending} resendMsg={resendMsg} error={error}
              />
            )}
            {view === 'loading' && <LoadingView />}
            {view === 'found' && booking && (
              <BookingCard
                booking={booking} token={token}
                onReset={reset} onRefresh={refresh}
                justUpdated={justUpdated}
              />
            )}
          </div>
        </Container>
      </Section>
    </>
  );
}

function FormView({
  email, setEmail, code, setCode, onSubmit, onResend,
  resending, resendMsg, error,
}: any) {
  return (
    <form onSubmit={onSubmit} className="card p-6 sm:p-8 space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Find your booking</h2>
        <p className="text-sm text-slate-500 mt-1 leading-relaxed">
          Use the code we emailed you when you reserved your bed.
        </p>
      </div>
      <div>
        <label htmlFor="email" className="label">
          <Mail className="inline h-3 w-3 mr-1" />Email address
        </label>
        <input
          id="email" type="email" required className="input"
          placeholder="you@example.com" value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="code" className="label">
          <KeyRound className="inline h-3 w-3 mr-1" />Booking code
        </label>
        <input
          id="code" required maxLength={10}
          className="input uppercase tracking-[0.15em] font-mono text-center text-lg"
          placeholder="ABC123" value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
      </div>
      {error && (
        <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
        </div>
      )}
      <button type="submit" className="btn-primary w-full">
        <Search className="h-4 w-4" /> Look up booking
      </button>
      <div className="pt-4 border-t border-slate-100">
        <button
          type="button" onClick={onResend} disabled={resending}
          className="text-[12px] text-sky-700 font-semibold hover:text-sky-800 inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {resending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
          Forgot your code? Resend it to my email
        </button>
        {resendMsg && <div className="mt-2 text-[11px] text-slate-500">{resendMsg}</div>}
      </div>
    </form>
  );
}

function LoadingView() {
  return (
    <div className="card p-12 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-sky-500 mx-auto" />
      <p className="mt-4 text-sm text-slate-500">Loading your booking…</p>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════ */

function BookingCard({
  booking, token, onReset, onRefresh, justUpdated,
}: {
  booking: BookingStatus;
  token: string | null;
  onReset: () => void;
  onRefresh: () => void;
  justUpdated: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [showReturnBanner, setShowReturnBanner] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('paid') === '1';
  });

  const [paymentStartDate, setPaymentStartDate] = useState<string>('');
  const [settingsOnlineEnabled, setSettingsOnlineEnabled] = useState<boolean | null>(null);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetails>(EMPTY_PAYMENT_DETAILS);
  const [showPaymentOptions, setShowPaymentOptions] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/settings`);
        if (!res.ok) return;
        const data = await res.json();

        const startDate = data?.hostel_payment_start_date;
        if (startDate && String(startDate).trim() !== '') {
          setPaymentStartDate(String(startDate));
        }

        const online = data?.online_payments_enabled;
        if (online === '1' || online === 'true' || online === true || online === 1) {
          setSettingsOnlineEnabled(true);
        } else if (online === '0' || online === 'false' || online === false || online === 0) {
          setSettingsOnlineEnabled(false);
        }

        setPaymentDetails({
          bank_name:            String(data?.payment_bank_name ?? ''),
          bank_account_name:    String(data?.payment_bank_account_name ?? ''),
          bank_account_number:  String(data?.payment_bank_account_number ?? ''),
          airtel_money_number:  String(data?.payment_airtel_money_number ?? ''),
          airtel_money_name:    String(data?.payment_airtel_money_name ?? ''),
          mpamba_number:        String(data?.payment_mpamba_number ?? ''),
          mpamba_name:          String(data?.payment_mpamba_name ?? ''),
        });
      } catch { /* ignore */ }
    })();
  }, []);

  /* Escape closes the payment options modal */
  useEffect(() => {
    if (!showPaymentOptions) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPaymentOptions(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPaymentOptions]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  const meta      = statusMeta(booking);
  const isPaid    = booking.status === 'paid' || booking.payment_status === 'paid';
  const isPending = booking.status === 'pending' && !isPaid;
  const isExpired = booking.status === 'expired' || booking.is_expired;
  const isCheckedOut = booking.checked_out === true;
  const terminal  = isTerminalStatus(booking);

  const onlineEnabled =
    booking.online_payments_enabled ??
    settingsOnlineEnabled ??
    false;

  const receiptToken = token ?? booking.access_token ?? '';
  const canDownload  = isPaid && !!booking.payment_confirmed_at && !!receiptToken;
  const pdfUrl = canDownload
    ? `${API_BASE}/bookings/${encodeURIComponent(receiptToken)}/receipt.pdf`
    : '';
  const receiptViewUrl = canDownload
    ? `/booking-status/receipt?token=${encodeURIComponent(receiptToken)}`
    : '';

  const coverage =
    booking.payment_coverage ??
    computeCoverage(
      booking.payment_amount,
      booking.payment_rate,
      booking.semester_start,
      booking.payment_months,
    );

  const currency = booking.payment_currency ?? 'MWK';
  const hasReceipt = booking.payment_proof_uploaded === true;
  const hasDetails = hasAnyDetails(paymentDetails);

  const showPayNow =
    isPending && !isExpired && !isCheckedOut && onlineEnabled && !hasReceipt;

  const showPayMore =
    isPaid && !isCheckedOut && onlineEnabled && !!receiptToken;

  const showManualFlow =
    !isCheckedOut && (!onlineEnabled || (hasReceipt && !isPaid));

  const showExpired  = isPending && isExpired;

  const roomLabel = booking.room
    ? `Room ${booking.room.room_number} · ${booking.room.room_type}`
    : booking.room_id
      ? `Room #${booking.room_id}`
      : null;

  const pendingCountdown = isPending && !isExpired
    ? countdownLabel(booking.reserved_until, booking.hours_left)
    : '';

  return (
    <div className="space-y-4">
      {showReturnBanner && !isPaid && onlineEnabled && !isCheckedOut && (
        <div className="card p-4 border-amber-200 bg-amber-50/60 flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-amber-600 ring-1 ring-amber-200">
            <Clock className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-bold text-amber-900">Checking your payment…</div>
            <p className="text-[12px] text-amber-800 mt-0.5">If you just paid, it may take a moment to reflect.</p>
          </div>
          <button
            onClick={() => { setShowReturnBanner(false); onRefresh(); }}
            className="shrink-0 text-[11px] font-bold text-amber-800 hover:text-amber-900 underline"
          >
            Refresh
          </button>
        </div>
      )}

      {isPaid && !isCheckedOut && (
        <div className="card p-4 border-emerald-200 bg-emerald-50/60 flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-emerald-600 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-bold text-emerald-900">
              Payment received — your bed is confirmed!
            </div>
            <p className="text-[12px] text-emerald-800 mt-0.5">
              {coverage
                ? coverage.is_semester_paid
                  ? 'Your full semester is fully covered.'
                  : `You have ${money(coverage.semester_balance)} ${currency} left to cover the full semester.`
                : 'Your booking is confirmed.'}
            </p>
          </div>
        </div>
      )}

      <div className="card overflow-hidden !p-0">
        <div className={cn('px-6 py-5 border-b border-slate-100', meta.bg)}>
          <div className="flex items-center gap-3">
            <div className={cn('grid h-11 w-11 place-items-center rounded-xl bg-white ring-1', meta.ring, meta.iconColor)}>
              <meta.icon className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className={cn('text-[15px] font-extrabold', meta.text)}>{meta.label}</div>
              <div className="text-[12px] text-slate-600 mt-0.5">{meta.desc}</div>
            </div>
            {!terminal && (
              <div
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-white ring-1 ring-emerald-200 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700"
                title="Updates from admin show automatically"
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span
                    className={cn(
                      'absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75',
                      justUpdated ? 'animate-ping' : 'animate-pulse',
                    )}
                  />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                </span>
                {justUpdated ? 'Updated' : 'Live'}
              </div>
            )}
          </div>

          {pendingCountdown && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white ring-1 ring-amber-200 px-3 py-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              <span className="text-[12px] font-bold text-amber-800 tabular-nums">
                {pendingCountdown}
              </span>
            </div>
          )}
        </div>

        <div className="px-6 py-5 border-b border-slate-100 grid sm:grid-cols-2 gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2">
              Booking code
            </div>
            <div className="flex items-center gap-2">
              <div className="text-2xl font-extrabold tracking-[0.2em] text-slate-800 font-mono">
                {booking.booking_code}
              </div>
              <button
                onClick={copy}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 transition"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {booking.receipt_number && (
            <div className="sm:text-right">
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2">
                Receipt №
              </div>
              <div className="inline-flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5">
                <Receipt className="h-4 w-4 text-slate-500" />
                <span className="font-mono text-[12.5px] font-bold text-slate-800">
                  {booking.receipt_number}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          <DetailRow icon={Building2} label="Hostel" value={booking.hostel?.name ?? '—'} />
          {roomLabel && <DetailRow icon={BedDouble} label="Room" value={roomLabel} />}
          <DetailRow
            icon={CalendarDays}
            label="Move-in date"
            value={booking.check_in ? fmtDate(booking.check_in) : 'To be confirmed'}
          />

          {isCheckedOut && booking.checkout_date && (
            <DetailRow
              icon={LogOut}
              label="Checked out"
              value={<strong className="text-slate-800">{fmtDate(booking.checkout_date)}</strong>}
            />
          )}

          <DetailRow
            icon={CalendarDays}
            label="Semester"
            value={
              <div>
                <strong className="text-slate-800">Current Semester</strong>
                {paymentStartDate && (
                  <span className="block text-[11px] text-slate-500 mt-0.5 font-normal">
                    Payment starts {monthLabel(paymentStartDate)}
                  </span>
                )}
              </div>
            }
          />

          {booking.payment_amount != null && (
            <DetailRow
              icon={CreditCard}
              label="Amount paid"
              value={
                <div>
                  <strong className="text-emerald-700 text-[14px] tabular-nums">
                    {money(booking.payment_amount)} {currency}
                  </strong>
                  {coverage && (
                    <span className="block text-[11px] text-slate-500 mt-0.5 font-normal">
                      {coverage.has_partial
                        ? `${coverage.full_months} full month${coverage.full_months === 1 ? '' : 's'} + ${money(coverage.partial_amount)} of month ${coverage.months_touched}`
                        : `${coverage.full_months} month${coverage.full_months === 1 ? '' : 's'} fully paid`}
                    </span>
                  )}
                </div>
              }
            />
          )}

          {isPaid && !isCheckedOut && (
            <DetailRow
              icon={Wallet}
              label="Balance to complete semester"
              value={
                coverage ? (
                  <div>
                    <strong
                      className={cn(
                        'text-[14px] tabular-nums',
                        coverage.semester_balance > 0 ? 'text-amber-700' : 'text-emerald-700',
                      )}
                    >
                      {money(coverage.semester_balance)} {currency}
                      {coverage.semester_balance <= 0 && ' — fully paid'}
                    </strong>
                    <span className="block text-[11px] text-slate-500 mt-0.5 font-normal">
                      {coverage.full_months} of {coverage.semester_months} semester
                      months covered · Full semester = {money(coverage.semester_amount)} {currency}
                    </span>
                  </div>
                ) : (
                  <span className="text-[12px] text-slate-500 font-normal">
                    Could not calculate the balance — please{' '}
                    <a
                      href={WHATSAPP_LINK(`Hi, I'd like to check my balance for ${booking.booking_code}`)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-700 font-semibold hover:underline"
                    >
                      contact support
                    </a>
                    .
                  </span>
                )
              }
            />
          )}

          <DetailRow icon={Mail} label="Email" value={booking.email} />
        </div>

        {showPayNow && <PayNowBlock booking={booking} currency={currency} />}
        {showPayMore && (
          <PayMoreBlock
            token={receiptToken}
            currency={currency}
            rate={coverage?.rate ?? booking.payment_rate ?? null}
            semesterBalance={coverage?.semester_balance ?? null}
            isSemesterPaid={coverage?.is_semester_paid ?? false}
            hasCoverage={!!coverage}
          />
        )}

        {showManualFlow && (
          <ManualReceiptBlock
            booking={booking}
            token={receiptToken}
            isPaid={isPaid}
            currency={currency}
            paymentDetails={paymentDetails}
            onRefresh={onRefresh}
          />
        )}

        {showExpired && (
          <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-rose-50/60 to-white">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                <XCircle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-[15px] font-bold text-slate-900">Reservation expired</div>
                <p className="text-[12px] text-slate-600 mt-0.5 leading-relaxed">
                  The hold passed without payment, so the bed was released.
                  Browse hostels to make a new reservation.
                </p>
                <Link href="/hostels" className="btn-primary mt-3 inline-flex !py-2 !text-[13px]">
                  Browse hostels
                </Link>
              </div>
            </div>
          </div>
        )}

        {canDownload && (
          <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-sky-50/40 to-white">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700">
                <FileDown className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-[14px] font-bold text-slate-900">Payment receipt</div>
                <p className="text-[12px] text-slate-600 mt-0.5">
                  Download a PDF copy for your records.
                </p>
              </div>
            </div>
            <a
              href={pdfUrl}
              download
              className="btn-primary w-full !py-3 !text-[13.5px] mt-4 !bg-sky-600 hover:!bg-sky-500"
            >
              <FileDown className="h-4 w-4" /> Download Receipt (PDF)
            </a>
            <Link
              href={receiptViewUrl}
              className="mt-2 flex items-center justify-center gap-1.5 text-[12px] font-semibold text-sky-700 hover:text-sky-800 py-2"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Or view in your browser
            </Link>
          </div>
        )}

        {/* ── Footer actions ─────────────────────────────────── */}
        <div className="px-6 py-4 bg-slate-50/60 flex flex-wrap gap-2">
          <button onClick={onReset} className="btn-outline btn-sm flex-1 min-w-[140px]">
            <Search className="h-3.5 w-3.5" /> Look up another
          </button>

          {hasDetails && (
            <button
              type="button"
              onClick={() => setShowPaymentOptions(true)}
              className="btn-outline btn-sm flex-1 min-w-[140px]"
            >
              <Landmark className="h-3.5 w-3.5" /> Payment options
            </button>
          )}

          <a
            href={WHATSAPP_LINK(`Hi, I'd like to discuss booking ${booking.booking_code}`)}
            target="_blank"
            rel="noreferrer"
            className="btn-primary btn-sm flex-1 min-w-[140px] !bg-emerald-600 hover:!bg-emerald-500"
          >
            <MessageCircle className="h-3.5 w-3.5" /> Contact us
          </a>
        </div>
      </div>

      {/* ── Payment options modal ───────────────────────────── */}
      {showPaymentOptions && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPaymentOptions(false);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-4">
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-slate-900">Payment options</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Send your payment to any of these accounts
                </div>
              </div>
              <button
                onClick={() => setShowPaymentOptions(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-5 space-y-3">
              <PaymentDetailsBlock details={paymentDetails} />
            </div>

            <div className="border-t border-slate-100 p-3 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setShowPaymentOptions(false)}
                className="btn-primary w-full !py-2.5 !text-[13px]"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   PAYMENT DETAILS BLOCK
   ══════════════════════════════════════════════════════════════ */

function PaymentDetailsBlock({
  details,
  compact = false,
}: {
  details: PaymentDetails;
  compact?: boolean;
}) {
  if (!hasAnyDetails(details)) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Wallet className="h-4 w-4 text-slate-500" />
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Pay using any of these accounts
        </div>
      </div>

      {details.bank_account_number && (
        <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-[12px]">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1.5 flex items-center gap-1.5">
            <Landmark className="h-3 w-3" /> Bank Transfer
          </div>
          {details.bank_name && <PayRow label="Bank" value={details.bank_name} />}
          {details.bank_account_name && (
            <PayRow label="Account Name" value={details.bank_account_name} />
          )}
          <PayRow label="Account Number" value={details.bank_account_number} copyable />
        </div>
      )}

      {details.airtel_money_number && (
        <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-[12px]">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1.5 flex items-center gap-1.5">
            <Smartphone className="h-3 w-3" /> Airtel Money
          </div>
          {details.airtel_money_name && (
            <PayRow label="Name" value={details.airtel_money_name} />
          )}
          <PayRow label="Number" value={details.airtel_money_number} copyable />
        </div>
      )}

      {details.mpamba_number && (
        <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-[12px]">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1.5 flex items-center gap-1.5">
            <Smartphone className="h-3 w-3" /> TNM Mpamba
          </div>
          {details.mpamba_name && (
            <PayRow label="Name" value={details.mpamba_name} />
          )}
          <PayRow label="Number" value={details.mpamba_number} copyable />
        </div>
      )}

      {!compact && (
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Send the payment to any of the accounts above, then upload your
          receipt below. An admin will verify and confirm your booking.
        </p>
      )}
    </div>
  );
}

function PayRow({
  label,
  value,
  copyable,
}: {
  label: string;
  value: string;
  copyable?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  };

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-500">{label}</span>
      <span className="flex items-center gap-1">
        <span className="font-mono font-semibold text-slate-800">{value}</span>
        {copyable && (
          <button
            type="button"
            onClick={copy}
            className="rounded p-0.5 hover:bg-slate-100"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3 text-slate-400" />
            )}
          </button>
        )}
      </span>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────── */

function PayNowBlock({ booking, currency }: { booking: BookingStatus; currency: string }) {
  const [paying, setPaying] = useState(false);
  const [error, setError]   = useState('');

  const handle = async () => {
    setPaying(true); setError('');
    try {
      const { checkout_url } = await initiateBookingPayment(booking.id);
      setTimeout(() => { window.location.href = checkout_url; }, 300);
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'Could not start payment.');
      setPaying(false);
    }
  };

  const held = countdownLabel(booking.reserved_until, booking.hours_left);

  return (
    <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-emerald-50/40 to-white">
      <div className="flex items-start gap-3 mb-4">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
          <CreditCard className="h-5 w-5" />
        </div>
        <div>
          <div className="text-[15px] font-bold text-slate-900">Complete your payment</div>
          <p className="text-[12px] text-slate-600 mt-0.5">
            {booking.payment_amount != null && (
              <>Pay <strong className="text-slate-900">{money(booking.payment_amount)} {currency}</strong> to confirm. </>
            )}
            Room held for{' '}
            <strong className="text-amber-700 tabular-nums">{held || '—'}</strong>.
          </p>
        </div>
      </div>
      {error && (
        <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 mb-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
        </div>
      )}
      <button
        onClick={handle}
        disabled={paying}
        className={cn('btn-primary w-full !py-3.5 !text-[14px]', paying && 'opacity-70')}
      >
        {paying ? (
          <><Loader2 className="h-4 w-4 animate-spin" /> Redirecting…</>
        ) : (
          <><CreditCard className="h-4 w-4" /> Pay Now</>
        )}
      </button>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-500">
        <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3 text-emerald-600" /> Secure</span>
        <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3 text-emerald-600" /> PayChangu</span>
        <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3 text-emerald-600" /> Instant</span>
      </div>
    </div>
  );
}

function PayMoreBlock({
  token, currency, rate, semesterBalance, isSemesterPaid, hasCoverage,
}: {
  token: string;
  currency: string;
  rate: number | null;
  semesterBalance: number | null;
  isSemesterPaid: boolean;
  hasCoverage: boolean;
}) {
  const initial =
    semesterBalance != null && semesterBalance > 0
      ? Math.round(semesterBalance)
      : rate != null && rate > 0
        ? Math.round(rate)
        : 10000;

  const [amount, setAmount]   = useState<number | ''>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (typeof amount !== 'number' || amount < 1000) {
      setError('Minimum top-up is 1,000.');
      return;
    }
    setLoading(true);
    try {
      const { checkout_url } = await payMoreOnBooking(token, amount);
      setTimeout(() => { window.location.href = checkout_url; }, 300);
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'Could not start payment.');
      setLoading(false);
    }
  };

  return (
    <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-amber-50/60 to-white">
      <div className="flex items-start gap-3 mb-4">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
          <Plus className="h-5 w-5" />
        </div>
        <div>
          <div className="text-[15px] font-bold text-slate-900">
            {isSemesterPaid ? 'Add extra payment' : 'Settle remaining balance'}
          </div>
          <p className="text-[12px] text-slate-600 mt-0.5">
            {!hasCoverage
              ? 'Enter an amount to top up your booking.'
              : semesterBalance != null && semesterBalance > 0
                ? <>You still owe <strong className="text-amber-700">{money(semesterBalance)} {currency}</strong> for the full semester. Pay any amount to top up.</>
                : 'Fully paid — you can still add more to prepay future months.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="label">Amount ({currency})</label>
          <input
            type="number" inputMode="numeric" min={1000} step={1000} required
            className="input tabular-nums"
            value={amount}
            onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
            disabled={loading}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {semesterBalance != null && semesterBalance > 0 && (
              <button
                type="button"
                onClick={() => setAmount(Math.round(semesterBalance))}
                className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              >
                Settle: {money(semesterBalance)}
              </button>
            )}
            {rate != null && rate > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setAmount(Math.round(rate))}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-sky-300"
                >
                  1 month: {money(rate)}
                </button>
                <button
                  type="button"
                  onClick={() => setAmount(Math.round(rate * 2))}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-sky-300"
                >
                  2 months: {money(rate * 2)}
                </button>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className={cn(
            'btn-primary w-full !py-3 !text-[13.5px] !bg-amber-600 hover:!bg-amber-500',
            loading && 'opacity-70',
          )}
        >
          {loading ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> Redirecting…</>
          ) : (
            <><CreditCard className="h-4 w-4" /> Pay {typeof amount === 'number' ? money(amount) : '—'} {currency}</>
          )}
        </button>
      </form>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────── */

function ManualReceiptBlock({
  booking, token, isPaid, currency, paymentDetails, onRefresh,
}: {
  booking: BookingStatus;
  token: string;
  isPaid: boolean;
  currency: string;
  paymentDetails: PaymentDetails;
  onRefresh: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile]       = useState<File | null>(null);
  const [note, setNote]       = useState('');
  const [amount, setAmount]   = useState<number | ''>('');
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState('');
  const [success, setSuccess] = useState('');

  const topUps = (booking.top_up_requests ?? []);
  const pendingTopUps = topUps.filter((t) => t.status === 'pending');

  const uploadInitial = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (!file) { setError('Please choose a file.'); return; }
    setBusy(true);
    try {
      await uploadReceipt(token, file, note, undefined);
      setSuccess('Receipt uploaded. An admin will confirm your booking shortly.');
      setFile(null); setNote('');
      if (fileRef.current) fileRef.current.value = '';
      onRefresh();
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const uploadTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (!file) { setError('Please choose a file.'); return; }
    if (typeof amount !== 'number' || amount < 1000) {
      setError('Minimum top-up is 1,000.');
      return;
    }
    setBusy(true);
    try {
      await uploadReceipt(token, file, note, amount);
      setSuccess('Top-up receipt submitted. An admin will verify it shortly.');
      setFile(null); setNote(''); setAmount('');
      if (fileRef.current) fileRef.current.value = '';
      onRefresh();
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!isPaid && !booking.payment_proof_uploaded) {
    return (
      <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-amber-50/60 to-white space-y-4">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
            <Upload className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="text-[15px] font-bold text-slate-900">Upload your payment receipt</div>
            <p className="text-[12px] text-slate-600 mt-0.5">
              Send your payment to one of the accounts below, then upload a
              photo or PDF of the receipt — an admin will confirm your booking.
            </p>
          </div>
        </div>

        <PaymentDetailsBlock details={paymentDetails} />

        <form onSubmit={uploadInitial} className="space-y-3">
          <div>
            <label className="label">Receipt file (JPG, PNG, PDF, WEBP · max 5 MB)</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-[12px] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-[12px] file:font-bold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
              disabled={busy}
            />
            {file && (
              <div className="mt-1.5 text-[11px] text-slate-500">
                {file.name} · {Math.round(file.size / 1024)} KB
              </div>
            )}
          </div>

          <div>
            <label className="label">Note (optional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Paid via TNM Mpamba, ref 12345"
              className="input"
              disabled={busy}
            />
          </div>

          {error && (
            <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
            </div>
          )}
          {success && (
            <div className="flex gap-2 items-start rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /><div>{success}</div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={cn('btn-primary w-full !py-3 !text-[13.5px] !bg-amber-600 hover:!bg-amber-500', busy && 'opacity-70')}
          >
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading…</>
                  : <><Upload className="h-4 w-4" /> Upload receipt</>}
          </button>
        </form>
      </div>
    );
  }

  if (!isPaid && booking.payment_proof_uploaded) {
    return (
      <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-sky-50/60 to-white">
        <div className="flex items-start gap-3 mb-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700">
            <FileCheck2 className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="text-[15px] font-bold text-slate-900">Receipt submitted — awaiting confirmation</div>
            <p className="text-[12px] text-slate-600 mt-0.5">
              An admin is reviewing your payment. You'll receive an email once confirmed.
              This page updates automatically.
            </p>
          </div>
        </div>

        <form onSubmit={uploadInitial} className="space-y-3 mt-3 pt-3 border-t border-sky-100">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Need to replace the receipt?
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-[12px] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[12px] file:font-bold file:bg-white file:text-slate-700 file:ring-1 file:ring-slate-200 hover:file:bg-slate-50"
            disabled={busy}
          />
          {file && (
            <div className="text-[11px] text-slate-500">
              {file.name} · {Math.round(file.size / 1024)} KB
            </div>
          )}
          {error && (
            <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
            </div>
          )}
          {success && (
            <div className="flex gap-2 items-start rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /><div>{success}</div>
            </div>
          )}
          <button
            type="submit"
            disabled={busy || !file}
            className={cn('btn-outline w-full !py-2.5 !text-[12.5px]', (!file || busy) && 'opacity-60')}
          >
            {busy ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading…</>
                  : <><RefreshCw className="h-3.5 w-3.5" /> Replace receipt</>}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-amber-50/60 to-white space-y-4">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
          <Plus className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <div className="text-[15px] font-bold text-slate-900">Add another payment</div>
          <p className="text-[12px] text-slate-600 mt-0.5">
            Send the amount to one of the accounts below, then upload the receipt.
            An admin will verify and update your balance.
          </p>
        </div>
      </div>

      <PaymentDetailsBlock details={paymentDetails} />

      {pendingTopUps.length > 0 && (
        <div className="rounded-xl bg-white border border-amber-200 p-3">
          <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider mb-2">
            Pending top-ups ({pendingTopUps.length})
          </div>
          <ul className="space-y-1.5">
            {pendingTopUps.map((t) => (
              <li key={t.id} className="flex items-center justify-between text-[12px]">
                <span className="text-slate-700 font-semibold tabular-nums">
                  {money(t.amount)} {currency}
                </span>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                  <Clock className="h-2.5 w-2.5" /> Awaiting admin
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={uploadTopUp} className="space-y-3">
        <div>
          <label className="label">Amount ({currency})</label>
          <input
            type="number" inputMode="numeric" min={1000} step={1000} required
            className="input tabular-nums"
            value={amount}
            onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
            disabled={busy}
            placeholder="e.g. 150000"
          />
        </div>
        <div>
          <label className="label">Receipt file</label>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-[12px] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-[12px] file:font-bold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
            disabled={busy}
          />
          {file && (
            <div className="mt-1.5 text-[11px] text-slate-500">
              {file.name} · {Math.round(file.size / 1024)} KB
            </div>
          )}
        </div>
        <div>
          <label className="label">Note (optional)</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Second installment"
            className="input"
            disabled={busy}
          />
        </div>

        {error && (
          <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
          </div>
        )}
        {success && (
          <div className="flex gap-2 items-start rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /><div>{success}</div>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className={cn('btn-primary w-full !py-3 !text-[13.5px] !bg-amber-600 hover:!bg-amber-500', busy && 'opacity-70')}
        >
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading…</>
                : <><Upload className="h-4 w-4" /> Submit top-up receipt</>}
        </button>
      </form>
    </div>
  );
}

async function uploadReceipt(
  token: string,
  file: File,
  note: string,
  amount?: number,
): Promise<void> {
  const fd = new FormData();
  fd.append('file', file);
  if (note.trim()) fd.append('note', note.trim());
  if (typeof amount === 'number') fd.append('amount', String(amount));

  const res = await fetch(
    `${API_BASE}/hostel-bookings/${encodeURIComponent(token)}/payment-proof`,
    { method: 'POST', body: fd },
  );

  if (!res.ok) {
    let msg = 'Upload failed.';
    try {
      const j = await res.json();
      msg = j.error || j.message || msg;
    } catch { /* ignore */ }
    const e: any = new Error(msg);
    e.response = { data: { error: msg } };
    throw e;
  }
}

/* ──────────────────────────────────────────────────────────── */

function statusMeta(booking: BookingStatus) {
  if (booking.checked_out) {
    return {
      label: 'Checked out',
      desc: booking.checkout_date
        ? `Your stay ended on ${fmtDate(booking.checkout_date)}. Thanks for staying with us!`
        : 'Your stay has ended. Thanks for staying with us!',
      icon: LogOut,
      bg: 'bg-slate-100',
      text: 'text-slate-700',
      ring: 'ring-slate-200',
      iconColor: 'text-slate-500',
    };
  }

  if (booking.status === 'paid' || booking.payment_status === 'paid') {
    return {
      label: 'Confirmed — payment received',
      desc: 'Your room is fully confirmed. See you on move-in day!',
      icon: CheckCircle2,
      bg: 'bg-emerald-50', text: 'text-emerald-700',
      ring: 'ring-emerald-100', iconColor: 'text-emerald-600',
    };
  }
  if (booking.status === 'expired' || booking.is_expired) {
    return {
      label: 'Reservation expired',
      desc: 'The hold passed without payment. The room was released.',
      icon: XCircle,
      bg: 'bg-rose-50', text: 'text-rose-700',
      ring: 'ring-rose-100', iconColor: 'text-rose-600',
    };
  }
  if (booking.status === 'cancelled') {
    return {
      label: 'Cancelled',
      desc: 'This booking has been cancelled.',
      icon: XCircle,
      bg: 'bg-slate-100', text: 'text-slate-700',
      ring: 'ring-slate-200', iconColor: 'text-slate-500',
    };
  }

  const left = countdownLabel(booking.reserved_until, booking.hours_left);
  return {
    label: 'Reserved — awaiting payment',
    desc: left ? `Room held for ${left.toLowerCase()}.` : 'Complete payment to confirm your booking.',
    icon: Clock,
    bg: 'bg-amber-50', text: 'text-amber-700',
    ring: 'ring-amber-100', iconColor: 'text-amber-600',
  };
}

function DetailRow({
  icon: Icon, label, value,
}: { icon: React.ElementType; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-6 py-4">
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