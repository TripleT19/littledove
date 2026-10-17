'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Loader2, FileDown, ArrowLeft, AlertCircle, RefreshCw,
  Wallet, Mail, Phone, MessageCircle, CheckCircle2, Receipt as ReceiptIcon,
  CalendarDays, CreditCard, Building2,
} from 'lucide-react';
import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { getReceipt } from '@/lib/api';
import { fmtDate } from '@/lib/utils';
import type { ReceiptData } from '@/lib/types';

/* ══════════════════════════════════════════════════════════════
   API BASE — for the direct PDF download URL
   ══════════════════════════════════════════════════════════════ */
const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/public'
).replace(/\/$/, '');

const moneyFmt = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const money = (n: number | null | undefined) => moneyFmt.format(Number(n ?? 0));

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

function Inner() {
  const sp    = useSearchParams();
  const token = sp.get('token') ?? '';

  const [data, setData]               = useState<ReceiptData | null>(null);
  const [loading, setLoading]         = useState(true);
  const [err, setErr]                 = useState('');
  const [downloading, setDownloading] = useState(false);

  const load = async () => {
    setLoading(true);
    setErr('');
    setData(null);

    if (!token) {
      setErr('Missing booking token.');
      setLoading(false);
      return;
    }

    try {
      setData(await getReceipt(token));
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 404) setErr('Receipt not found — link may have expired.');
      else if (status === 409) setErr('This booking has not been paid yet.');
      else setErr(e?.response?.data?.error ?? e?.message ?? 'Could not load the receipt.');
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
  const hasBalance = !!cov && !cov.is_semester_paid && cov.semester_balance > 0;

  return (
    <Section>
      <Container>
        {/* ── Toolbar — Back + Download only ──────────────── */}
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

        {/* ── Receipt card ──────────────────────────────────── */}
        <article
          id="receipt"
          className="max-w-2xl mx-auto rounded-3xl overflow-hidden
                     bg-white shadow-[0_20px_60px_-15px_rgba(15,23,42,0.18)]
                     border border-slate-200/60"
        >
          {/* ══ HEADER — sky → cyan → emerald ═════════ */}
          <header className="relative bg-gradient-to-br from-sky-500 via-cyan-500 to-emerald-500 text-white px-8 pt-8 pb-7 overflow-hidden">
            <div className="absolute inset-0 opacity-[0.18] bg-[radial-gradient(circle_at_top_right,#ffffff,transparent_55%)]" />

            <div className="relative flex items-start justify-between gap-6 flex-wrap">
              <div>
                <div className="text-[10px] uppercase tracking-[0.28em] font-bold text-white/85">
                  {data.site.name}
                </div>
                <h1 className="text-[30px] leading-tight font-extrabold mt-2 tracking-tight">
                  Payment Receipt
                </h1>

                <div className="mt-4 flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/25 backdrop-blur border border-white/50 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.18em] text-white">
                    <CheckCircle2 className="h-3 w-3" /> Paid
                  </span>
                  {data.receipt_number && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur border border-white/35 px-3 py-1 text-[10.5px] font-mono font-bold text-white">
                      <ReceiptIcon className="h-3 w-3" />
                      {data.receipt_number}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right">
                <div className="text-[10px] uppercase tracking-[0.22em] font-bold text-white/85">
                  Total paid
                </div>
                <div className="mt-1 text-[38px] leading-none font-extrabold tabular-nums tracking-tight">
                  {money(data.amount)}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-white/85 tracking-widest uppercase">
                  {data.currency}
                </div>
              </div>
            </div>
          </header>

          {/* ══ BODY ══════════════════════════════════════ */}
          <div className="px-8 py-7 space-y-6 bg-white">

            {/* Meta grid */}
            <div className="grid sm:grid-cols-2 gap-3">
              <MetaBox
                label="Booking code"
                value={data.booking_code}
                mono
                icon={ReceiptIcon}
              />
              <MetaBox
                label="Receipt date"
                value={data.paid_at ? fmtDate(data.paid_at) : '—'}
                icon={CalendarDays}
              />
              <MetaBox
                label="Payment method"
                value={
                  data.operator
                    ? `${data.method} · ${data.operator}`
                    : data.method
                }
                icon={CreditCard}
              />
              {data.transaction_id && (
                <MetaBox
                  label="Transaction ID"
                  value={data.transaction_id}
                  mono
                  icon={ReceiptIcon}
                />
              )}
            </div>

            <Divider />

            {/* Billed to / Accommodation */}
            <div className="grid sm:grid-cols-2 gap-6">
              <Block title="Billed to">
                <div className="font-bold text-slate-900">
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
                  <div className="font-bold text-slate-900">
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

            {/* Coverage summary */}
            {cov && (
              <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-5">
                <div className="text-[10px] uppercase tracking-[0.22em] font-bold text-slate-400 mb-3">
                  Coverage
                </div>

                <div className="space-y-2.5">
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

                <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between">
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
                <div className="rounded-2xl border border-slate-200/70 divide-y divide-slate-100 overflow-hidden">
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

            {/* Balance */}
            {hasBalance && cov && (
              <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-5">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-amber-600 ring-1 ring-amber-200">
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

            {/* Contact strip */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] text-slate-600">
              {data.site.email && (
                <a
                  href={`mailto:${data.site.email}`}
                  className="inline-flex items-center gap-1.5 hover:text-sky-700"
                >
                  <Mail className="h-3.5 w-3.5" /> {data.site.email}
                </a>
              )}
              {data.site.phone && (
                <a
                  href={`tel:${data.site.phone.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 hover:text-sky-700"
                >
                  <Phone className="h-3.5 w-3.5" /> {data.site.phone}
                </a>
              )}
              {data.site.whatsapp && (
                <a
                  href={`https://wa.me/${data.site.whatsapp.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                </a>
              )}
            </div>

            <p className="text-center text-[10.5px] text-slate-400 leading-relaxed">
              This receipt confirms your payment. Keep a copy for your records.
            </p>
          </div>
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
}: {
  label: string;
  value: string;
  mono?: boolean;
  icon?: React.ElementType;
}) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
      <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1 inline-flex items-center gap-1.5">
        {Icon && <Icon className="h-3 w-3" />}
        {label}
      </div>
      <div
        className={
          mono
            ? 'font-mono font-bold text-slate-900 text-[13px] break-all'
            : 'font-semibold text-slate-900 text-[13px]'
        }
      >
        {value}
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
      <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1.5 inline-flex items-center gap-1.5">
        {Icon && <Icon className="h-3 w-3" />}
        {title}
      </div>
      {children}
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