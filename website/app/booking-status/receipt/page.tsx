'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Loader2, FileDown, ArrowLeft, AlertCircle, RefreshCw,
  Wallet, Mail, Phone, MessageCircle, CheckCircle2, Receipt as ReceiptIcon,
  CalendarDays, CreditCard, Building2, ShieldCheck, Sparkles, Copy, Check,
  LogOut,
} from 'lucide-react';
import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { getReceipt } from '@/lib/api';
import { fmtDate } from '@/lib/utils';
import type { ReceiptData } from '@/lib/types';

/* ══════════════════════════════════════════════════════════════
   API BASE — for the direct PDF download URL and logo resolution
   ══════════════════════════════════════════════════════════════ */
const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/public'
).replace(/\/$/, '');

/**
 * Resolve the admin-configured logo URL the same way the Header does:
 *  - absolute (http/https) → used as-is
 *  - data URI → used as-is
 *  - relative path → prefixed with the site root
 *  - empty → falls back to /logo.png
 */
function resolveLogoUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '/logo.png';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:/i.test(trimmed)) return trimmed;
  const root = API_BASE.replace(/\/api\/public\/?$/, '');
  return `${root}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

const moneyFmt = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const money = (n: number | null | undefined) => moneyFmt.format(Number(n ?? 0));

/* ══════════════════════════════════════════════════════════════
   CHECKOUT DETECTION
   The receipt endpoint doesn't return checkout info, so we fetch
   the booking status separately and merge both sources.
   ══════════════════════════════════════════════════════════════ */

const CHECKED_OUT_STATUSES = new Set([
  'checked_out', 'checkedout', 'checkout', 'check_out',
  'completed', 'complete', 'closed', 'ended',
  'inactive', 'former', 'moved_out', 'vacated', 'left',
]);

function normaliseStatus(v: unknown): string {
  return String(v ?? '').toLowerCase().trim().replace(/[\s\-]+/g, '_');
}

function sourceIsCheckedOut(src: any): boolean {
  if (!src || typeof src !== 'object') return false;

  if (src.is_checked_out === true) return true;
  if (src.checked_out === true) return true;
  if (src.has_checked_out === true) return true;
  if (src.is_active === false) return true;

  if (src.checked_out_at) return true;
  if (src.checkout_date) return true;
  if (src.check_out_at) return true;
  if (src.check_out_date) return true;
  if (src.left_at) return true;
  if (src.ended_at) return true;
  if (src.moved_out_at) return true;
  if (src.vacated_at) return true;

  const st = normaliseStatus(src.status);
  if (st && CHECKED_OUT_STATUSES.has(st)) return true;

  return false;
}

function isCheckedOut(
  data: ReceiptData | null | undefined,
  meta?: any,
): boolean {
  const sources: any[] = [];

  if (data) {
    sources.push(data);
    const d = data as any;
    if (d.booking)        sources.push(d.booking);
    if (d.coverage)       sources.push(d.coverage);
    if (d.hostel_booking) sources.push(d.hostel_booking);
    if (d.tenancy)        sources.push(d.tenancy);
    if (d.booking_status) sources.push(d.booking_status);
  }

  if (meta) {
    sources.push(meta);
    if (meta.booking)        sources.push(meta.booking);
    if (meta.data)           sources.push(meta.data);
    if (meta.hostel_booking) sources.push(meta.hostel_booking);
    if (meta.tenancy)        sources.push(meta.tenancy);
    if (meta.status && typeof meta.status === 'object') sources.push(meta.status);
  }

  return sources.some(sourceIsCheckedOut);
}

function getCheckoutDate(
  data: ReceiptData | null | undefined,
  meta?: any,
): string | null {
  const sources: any[] = [];

  if (data) {
    sources.push(data);
    const d = data as any;
    if (d.booking)  sources.push(d.booking);
    if (d.coverage) sources.push(d.coverage);
  }

  if (meta) {
    sources.push(meta);
    if (meta.booking) sources.push(meta.booking);
    if (meta.data)    sources.push(meta.data);
  }

  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    const val =
      src.checked_out_at ||
      src.checkout_date ||
      src.check_out_at ||
      src.check_out_date ||
      src.left_at ||
      src.ended_at ||
      src.moved_out_at ||
      src.vacated_at;
    if (val) return String(val);
  }
  return null;
}

/**
 * Fetch booking status from any available source.
 * Tries named API helpers first (if exported), then raw endpoints.
 * Returns null on failure — caller degrades gracefully.
 */
async function fetchBookingMeta(token: string): Promise<any | null> {
  if (!token) return null;

  /* 1) Try named exports from @/lib/api */
  try {
    const api: any = await import('@/lib/api');
    const candidates = [
      api.getBookingStatus,
      api.getHostelBookingStatus,
      api.getHostelBooking,
      api.getBooking,
      api.getPublicBooking,
    ].filter((f) => typeof f === 'function');

    for (const fn of candidates) {
      try {
        const res = await fn(token);
        if (res) return res;
      } catch { /* try next */ }
    }
  } catch { /* module import failed, fall through */ }

  /* 2) Raw fetch fallbacks */
  const endpoints = [
    `${API_BASE}/hostel-bookings/${encodeURIComponent(token)}`,
    `${API_BASE}/bookings/${encodeURIComponent(token)}`,
    `${API_BASE}/hostel-bookings/${encodeURIComponent(token)}/status`,
  ];

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        if (json) return json;
      }
    } catch { /* try next */ }
  }

  return null;
}

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default function ReceiptPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading…" />}>
      <Inner />
    </Suspense>
  );
}

function FullPageLoader({ label }: { label: string }) {
  return (
    <div className="grid place-items-center py-24 gap-3">
      <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   MAIN
   ══════════════════════════════════════════════════════════════ */

function Inner() {
  const sp    = useSearchParams();
  const token = sp.get('token') ?? '';

  const [data, setData]               = useState<ReceiptData | null>(null);
  const [bookingMeta, setBookingMeta] = useState<any>(null);
  const [loading, setLoading]         = useState(true);
  const [err, setErr]                 = useState('');
  const [downloading, setDownloading] = useState(false);

  const load = async () => {
    setLoading(true);
    setErr('');
    setData(null);
    setBookingMeta(null);

    if (!token) {
      setErr('Missing booking token.');
      setLoading(false);
      return;
    }

    try {
      /**
       * Fetch receipt + booking meta in parallel.
       * If meta fails, we still render the receipt.
       */
      const [receiptRes, metaRes] = await Promise.allSettled([
        getReceipt(token),
        fetchBookingMeta(token),
      ]);

      if (receiptRes.status !== 'fulfilled') {
        const e: any = receiptRes.reason;
        const status = e?.response?.status;
        if (status === 404) setErr('Receipt not found — link may have expired.');
        else if (status === 409) setErr('This booking has not been paid yet.');
        else setErr(e?.response?.data?.error ?? e?.message ?? 'Could not load the receipt.');
        return;
      }

      setData(receiptRes.value);

      if (metaRes.status === 'fulfilled' && metaRes.value) {
        setBookingMeta(metaRes.value);
      }
    } catch (e: any) {
      setErr(e?.response?.data?.error ?? e?.message ?? 'Could not load the receipt.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [token]);

  const handleDownload = () => {
    if (!token || downloading) return;
    setDownloading(true);

    const url = `${API_BASE}/bookings/${encodeURIComponent(token)}/receipt.pdf`;
    const a   = document.createElement('a');
    a.href     = url;
    a.download = `receipt-${data?.receipt_number ?? data?.booking_code ?? 'receipt'}.pdf`;
    a.rel      = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => setDownloading(false), 1500);
  };

  if (loading) return <FullPageLoader label="Loading your receipt…" />;

  if (err) {
    return (
      <Section>
        <Container>
          <div className="card max-w-md mx-auto p-8 text-center">
            <AlertCircle className="h-9 w-9 text-rose-400 mx-auto" />
            <h2 className="mt-3 text-lg font-bold text-slate-900">
              Couldn&apos;t load the receipt
            </h2>
            <p className="mt-2 text-sm text-slate-600">{err}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button onClick={load} className="btn-outline">
                <RefreshCw className="h-4 w-4" /> Try again
              </button>
              <Link href="/booking-status" className="btn-primary">
                <ArrowLeft className="h-4 w-4" /> Booking status
              </Link>
            </div>
          </div>
        </Container>
      </Section>
    );
  }

  if (!data) return <FullPageLoader label="Nothing to display…" />;

  const cov        = data.coverage;
  const checkedOut = isCheckedOut(data, bookingMeta);
  const checkoutDate = getCheckoutDate(data, bookingMeta);

  /**
   * Balance only applies to tenants who are STILL in the hostel.
   * If checked out, we hide the balance entirely and just show details.
   */
  const hasBalance =
    !!cov && !cov.is_semester_paid && cov.semester_balance > 0 && !checkedOut;

  /* ── Site info (admin-configured) ──────────────────────── */
  const site = data.site as typeof data.site & {
    logo?: string;
    logo_url?: string;
    site_logo?: string;
    company_logo?: string;
  };

  const siteLogoRaw = (
    site.logo ||
    site.logo_url ||
    site.site_logo ||
    site.company_logo ||
    ''
  ).trim();

  const logoUrl = resolveLogoUrl(siteLogoRaw);

  const siteEmail  = (site.email   || '').trim();
  const sitePhone  = (site.phone   || '').trim();
  const siteWhats  = (site.whatsapp || '').trim();
  const siteName   = (site.name    || 'Little Dove Investments').trim();

  /* ── Top reference — receipt number with booking-code fallback ── */
  const topRef      = data.receipt_number || data.booking_code || '';
  const topRefLabel = data.receipt_number ? 'Receipt No.' : 'Booking Code';

  /* ── Semester progress for the coverage bar ────────────── */
  const semesterPct =
    cov && cov.semester_amount > 0
      ? Math.min(100, Math.round((data.amount / cov.semester_amount) * 100))
      : 0;

  /* ── Payment method label ──────────────────────────────── */
  const methodLabel = data.operator
    ? `${data.method} · ${data.operator}`
    : data.method;

  return (
    <Section>
      <Container>
        {/* ── Toolbar ─────────────────────────────────────── */}
        <div className="max-w-2xl mx-auto mb-6 flex items-center justify-between gap-3 flex-wrap">
          <Link
            href={`/booking-status?token=${encodeURIComponent(token)}`}
            className="btn-ghost"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <button
            onClick={handleDownload}
            disabled={downloading}
            className={`btn-primary ${downloading ? 'opacity-70' : ''}`}
          >
            {downloading ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Downloading…</>
            ) : (
              <><FileDown className="h-4 w-4" /> Download PDF</>
            )}
          </button>
        </div>

        {/* ── Receipt card ────────────────────────────────── */}
        <article
          id="receipt"
          className="relative max-w-2xl mx-auto rounded-3xl overflow-hidden bg-white
                     shadow-[0_25px_70px_-20px_rgba(15,23,42,0.28)]
                     ring-1 ring-slate-200/70"
        >
          {/* Top accent bar */}
          <div className="h-1.5 bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500" />

          {/* ══ RECEIPT NUMBER / STATUS STRIP — at the top ══ */}
          {topRef && (
            <div className="bg-slate-50/90 border-b border-slate-200 px-8 py-2.5 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <ReceiptIcon className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                <span className="text-[10px] uppercase tracking-[0.22em] font-bold text-slate-500">
                  {topRefLabel}
                </span>
                <span className="font-mono text-[13.5px] font-extrabold text-slate-900 tracking-wider truncate">
                  {topRef}
                </span>
              </div>

              <span
                className={
                  checkedOut
                    ? 'inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-300 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-600 shrink-0'
                    : 'inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 shrink-0'
                }
              >
                {checkedOut ? (
                  <>
                    <LogOut className="h-2.5 w-2.5" />
                    Checked Out{checkoutDate ? ` · ${fmtDate(checkoutDate)}` : ''}
                  </>
                ) : (
                  <><Sparkles className="h-2.5 w-2.5" /> Active</>
                )}
              </span>
            </div>
          )}

          {/* ══ HEADER ═════════════════════════════════════ */}
          <header className="relative bg-gradient-to-br from-sky-600 via-cyan-600 to-emerald-600 text-white px-8 pt-7 pb-8 overflow-hidden">
            {/* Radial glow */}
            <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_top_right,#ffffff,transparent_60%)]" />
            {/* Subtle diagonal texture */}
            <div className="absolute inset-0 opacity-[0.05] bg-[linear-gradient(45deg,#ffffff_25%,transparent_25%,transparent_50%,#ffffff_50%,#ffffff_75%,transparent_75%)] bg-[length:22px_22px]" />
            {/* Watermark */}
            <div className="absolute -right-8 top-1/2 -translate-y-1/2 rotate-[-12deg] text-[150px] font-extrabold text-white/[0.05] leading-none tracking-tighter pointer-events-none select-none">
              PAID
            </div>

            <div className="relative flex items-start justify-between gap-6 flex-wrap">
              {/* Left: brand block with logo */}
              <div className="flex items-start gap-4 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <img
                    src={logoUrl}
                    alt={siteName}
                    className="h-16 w-16 rounded-2xl object-contain bg-white p-2 shadow-lg ring-1 ring-white/40"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.src.endsWith('/logo.png')) img.src = '/logo.png';
                    }}
                  />
                </div>

                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-[0.3em] font-bold text-white/85 truncate">
                    {siteName}
                  </div>
                  <h1 className="text-[32px] leading-none font-extrabold mt-2 tracking-tight">
                    Payment Receipt
                  </h1>

                  <div className="mt-4 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/25 backdrop-blur border border-white/50 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.2em] text-white shadow-md">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                    </span>
                    {checkedOut && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur border border-white/35 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.2em] text-white">
                        <LogOut className="h-3 w-3" /> Checked Out
                      </span>
                    )}
                  </div>

                  {siteEmail && (
                    <div className="mt-4 inline-flex items-center gap-2 text-[11.5px] text-white/90 font-medium">
                      <Mail className="h-3.5 w-3.5" />
                      <span className="font-semibold">{siteEmail}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: amount */}
              <div className="text-right shrink-0">
                <div className="text-[10px] uppercase tracking-[0.25em] font-bold text-white/80">
                  Total Paid
                </div>
                <div className="mt-2 text-[44px] leading-none font-extrabold tabular-nums tracking-tight drop-shadow-sm">
                  {money(data.amount)}
                </div>
                <div className="mt-1.5 text-[11px] font-bold text-white/85 tracking-[0.2em] uppercase">
                  {data.currency}
                </div>
              </div>
            </div>
          </header>

          {/* ══ BODY ═══════════════════════════════════════ */}
          <div className="px-8 py-8 space-y-7 bg-white">

            {/* Meta grid */}
            <div className="grid sm:grid-cols-2 gap-3">
              <MetaBox
                label="Booking code"
                value={data.booking_code}
                mono
                icon={ReceiptIcon}
                copyable
              />
              <MetaBox
                label="Receipt date"
                value={data.paid_at ? fmtDate(data.paid_at) : '—'}
                icon={CalendarDays}
              />
              <MetaBox
                label="Payment method"
                value={methodLabel}
                icon={CreditCard}
              />
              {data.transaction_id && (
                <MetaBox
                  label="Transaction ID"
                  value={data.transaction_id}
                  mono
                  icon={ReceiptIcon}
                  copyable
                />
              )}
            </div>

            <Divider />

            {/* Billed to / Accommodation */}
            <div className="grid sm:grid-cols-2 gap-6">
              <Block title="Billed to">
                <div className="font-bold text-slate-900 text-[14px]">
                  {data.customer.name}
                </div>
                {data.customer.email && (
                  <div className="text-[12px] text-slate-600">
                    {data.customer.email}
                  </div>
                )}
                {data.customer.phone && (
                  <div className="text-[12px] text-slate-600">
                    {data.customer.phone}
                  </div>
                )}
              </Block>

              {data.hostel && (
                <Block title="Accommodation" icon={Building2}>
                  <div className="font-bold text-slate-900 text-[14px]">
                    {data.hostel.name}
                  </div>
                  {data.room && (
                    <div className="text-[12px] text-slate-600">
                      Room {data.room.number} · {data.room.type}
                    </div>
                  )}
                  {data.hostel.campus && (
                    <div className="text-[12px] text-slate-600">
                      {data.hostel.campus}
                    </div>
                  )}
                </Block>
              )}
            </div>

            <Divider />

            {/* Coverage summary with progress bar */}
            {cov && (
              <div className="rounded-2xl bg-gradient-to-br from-slate-50 to-white border border-slate-200/70 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-[10px] uppercase tracking-[0.22em] font-bold text-slate-400">
                    Coverage
                  </div>
                  {checkedOut ? (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-300 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      <LogOut className="h-2.5 w-2.5" /> Checked Out
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      <Sparkles className="h-2.5 w-2.5" /> Active
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <SummaryRow
                    label="Monthly rate"
                    value={`${money(cov.rate)} ${data.currency}`}
                  />
                  <SummaryRow
                    label={`Full semester (${cov.semester_months} months)`}
                    value={`${money(cov.semester_amount)} ${data.currency}`}
                  />
                  <SummaryRow
                    label="Months covered"
                    value={
                      cov.has_partial
                        ? `${cov.full_months} full + ${money(cov.partial_amount)} of ${cov.months_touched}`
                        : `${cov.full_months} month${cov.full_months === 1 ? '' : 's'}`
                    }
                  />
                </div>

                {/* Semester progress bar */}
                {cov.semester_amount > 0 && (
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500 mb-1.5">
                      <span className="uppercase tracking-widest">
                        Semester progress
                      </span>
                      <span className="tabular-nums text-slate-700">
                        {semesterPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={
                          checkedOut
                            ? 'h-full rounded-full bg-slate-400 transition-all'
                            : 'h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500 transition-all'
                        }
                        style={{ width: `${semesterPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-5 pt-4 border-t border-dashed border-slate-200 flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-[0.22em] font-bold text-slate-500">
                    Total paid
                  </span>
                  <span className="text-2xl font-extrabold text-emerald-700 tabular-nums">
                    {money(data.amount)}{' '}
                    <span className="text-[11px] font-semibold text-slate-400">
                      {data.currency}
                    </span>
                  </span>
                </div>
              </div>
            )}

            {/* Payment history */}
            {data.payments.length > 1 && (
              <div>
                <div className="text-[10px] uppercase tracking-[0.22em] text-slate-400 font-bold mb-2">
                  Payment history
                </div>
                <div className="rounded-2xl border border-slate-200/70 divide-y divide-slate-100 overflow-hidden bg-white">
                  {data.payments.map((p, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-slate-800 truncate">
                          {p.tx_ref ?? 'Payment'}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          {p.at
                            ? new Date(p.at).toLocaleString('en-GB')
                            : '—'}
                        </div>
                      </div>
                      <div className="text-[13px] font-extrabold tabular-nums text-slate-900">
                        {money(p.amount)}{' '}
                        <span className="text-[10px] font-semibold text-slate-400">
                          {data.currency}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Balance — only shown while the tenant is still in the hostel */}
            {hasBalance && cov && (
              <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-5">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-amber-600 ring-1 ring-amber-200 shadow-sm">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="text-[10px] uppercase tracking-[0.22em] font-bold text-amber-800">
                        Balance to complete semester
                      </div>
                      <div className="text-2xl font-extrabold text-amber-700 tabular-nums">
                        {money(cov.semester_balance)}{' '}
                        <span className="text-[11px] font-semibold text-amber-600/80">
                          {data.currency}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 text-[12px] text-amber-800/85 leading-relaxed">
                      You have covered {cov.full_months} of {cov.semester_months}{' '}
                      semester months. Add any amount from your booking status
                      page to settle the remaining balance.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Checked-out notice — shown in place of the balance card */}
            {checkedOut && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-slate-600 ring-1 ring-slate-200 shadow-sm">
                    <LogOut className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <div className="text-[10px] uppercase tracking-[0.22em] font-bold text-slate-600">
                      Tenancy closed
                    </div>
                    {checkoutDate && (
                      <div className="mt-1 text-[13.5px] font-bold text-slate-900">
                        Checked out on {fmtDate(checkoutDate)}
                      </div>
                    )}
                    <p className="mt-2 text-[12.5px] text-slate-600 leading-relaxed">
                      This tenancy has been checked out. The details above
                      reflect the payments made while you were staying. No
                      further balance is due.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Branded footer / verified card */}
            <div className="rounded-2xl bg-gradient-to-br from-slate-50 to-white border border-slate-200/70 p-5">
              <div className="flex flex-col items-center gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={logoUrl}
                    alt={siteName}
                    className="h-10 w-10 object-contain"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.src.endsWith('/logo.png')) img.src = '/logo.png';
                    }}
                  />
                  <div className="text-[13px] font-extrabold text-slate-900">
                    {siteName}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] text-slate-600">
                  {siteEmail && (
                    <a
                      href={`mailto:${siteEmail}`}
                      className="inline-flex items-center gap-1.5 hover:text-sky-700 font-semibold"
                    >
                      <Mail className="h-3.5 w-3.5" /> {siteEmail}
                    </a>
                  )}
                  {sitePhone && (
                    <a
                      href={`tel:${sitePhone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 hover:text-sky-700"
                    >
                      <Phone className="h-3.5 w-3.5" /> {sitePhone}
                    </a>
                  )}
                  {siteWhats && (
                    <a
                      href={`https://wa.me/${siteWhats.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 hover:text-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                  <ShieldCheck className="h-3 w-3" /> Verified payment
                </div>
              </div>
            </div>

            <p className="text-center text-[10.5px] text-slate-400 leading-relaxed">
              This is a computer-generated receipt and does not require a
              signature. Keep a copy for your records.
            </p>
          </div>

          {/* Bottom accent bar */}
          <div className="h-1.5 bg-gradient-to-r from-emerald-500 via-cyan-500 to-sky-500" />
        </article>
      </Container>
    </Section>
  );
}

/* ══════════════════════════════════════════════════════════════
   SMALL COMPONENTS
   ══════════════════════════════════════════════════════════════ */

function MetaBox({
  label,
  value,
  mono,
  icon: Icon,
  copyable,
}: {
  label: string;
  value: string;
  mono?: boolean;
  icon?: React.ElementType;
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
    <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 px-4 py-3">
      <div className="flex items-start gap-3">
        {Icon && (
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-sm">
            <Icon className="h-3.5 w-3.5" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="text-[9.5px] uppercase tracking-widest text-slate-400 font-bold mb-0.5">
            {label}
          </div>
          <div className="flex items-center gap-1.5">
            <div
              className={
                mono
                  ? 'font-mono font-bold text-slate-900 text-[13px] break-all'
                  : 'font-semibold text-slate-900 text-[13px]'
              }
            >
              {value}
            </div>
            {copyable && (
              <button
                type="button"
                onClick={copy}
                className="rounded p-0.5 hover:bg-slate-200/70 shrink-0"
                aria-label={`Copy ${label}`}
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3 text-slate-400" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Block({
  title,
  children,
  icon: Icon,
}: {
  title: string;
  children: React.ReactNode;
  icon?: React.ElementType;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2 inline-flex items-center gap-1.5">
        {Icon && <Icon className="h-3 w-3" />}
        {title}
      </div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[13px]">
      <span className="text-slate-600">{label}</span>
      <span className="tabular-nums font-bold text-slate-900">{value}</span>
    </div>
  );
}

function Divider() {
  return <div className="border-t border-dashed border-slate-200" />;
}