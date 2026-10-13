'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/dates';
import { toast } from 'sonner';
import { Loader2, Printer, ArrowLeft, CheckCircle2 } from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   SENDER DETAILS
   ══════════════════════════════════════════════════════════════════════ */
const SENDER = {
  name:    'Little Dove Investments',
  address: 'C/o P.O. Box 506, Zomba',
  phone1:  '+265 888 594 140',
  phone2:  '+265 888 370 081',
  email:   'doveseatery@gmail.com',
};

const BANK = {
  bank_name:      'FDH Bank',
  account_name:   'Little Dove Investments',
  account_number: '1210000463677',
  branch:         'Zomba',
};

const PAYMENT_LABELS: Record<string, string> = {
  cash:         'Cash',
  mobile_money: 'Mobile Money',
  bank:         'Bank Transfer',
  voucher:      'Voucher',
};

/* ══════════════════════════════════════════════════════════════════════
   CLIENT COMPONENT
   ══════════════════════════════════════════════════════════════════════ */
export default function InvoiceView() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [invoice, setInvoice] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    api.get(`/invoices/${id}`)
      .then((r) => setInvoice(r.data))
      .catch(() => toast.error('Failed to load invoice'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-100">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
          <span className="text-xs text-slate-500">Loading invoice…</span>
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-100">
        <div className="text-center">
          <div className="text-sm font-semibold text-slate-700">Invoice not found</div>
          <button onClick={() => router.back()} className="btn-outline mt-4">
            <ArrowLeft className="h-4 w-4" /> Go back
          </button>
        </div>
      </div>
    );
  }

  const items    = invoice.items ?? [];
  const payments = invoice.payments ?? [];
  const bank     = invoice.bank_details ?? BANK;

  const balance = Number(invoice.balance || 0);
  const paid    = Number(invoice.amount_paid || 0);
  const total   = Number(invoice.total || 0);
  const isPaid  = invoice.status === 'paid' || balance <= 0;

  const statusStyles: Record<string, { pill: string; label: string }> = {
    paid:      { pill: 'bg-emerald-500 text-white',  label: 'Paid' },
    issued:    { pill: 'bg-sky-500 text-white',      label: 'Issued' },
    cancelled: { pill: 'bg-red-500 text-white',      label: 'Cancelled' },
    draft:     { pill: 'bg-slate-400 text-white',    label: 'Draft' },
  };
  const status = statusStyles[invoice.status] ?? statusStyles.issued;

  const money = (n: number) =>
    Number(n || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <>
      <style jsx global>{`
        @media print {
          html, body {
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          /* Hide interactive chrome */
          .no-print { display: none !important; }

          /* Force the desktop table to render in print */
          .items-desktop {
            display: block !important;
            page-break-inside: auto;
          }

          /* Hide the mobile card list in print */
          .items-mobile { display: none !important; }

          /* Keep table rows tidy across page breaks */
          .items-desktop table {
            width: 100% !important;
            border-collapse: collapse !important;
          }
          .items-desktop thead { display: table-header-group; }
          .items-desktop tfoot { display: table-footer-group; }
          .items-desktop tr    { page-break-inside: avoid; }

          /* Paper-sheet styling */
          .invoice-paper {
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            margin: 0 !important;
            padding: 12mm !important;
            max-width: 100% !important;
          }

          .invoice-number {
            font-size: 28px !important;
            white-space: nowrap !important;
          }

          @page {
            size: A4;
            margin: 0;
          }
        }
      `}</style>

      {/* ── Toolbar ── */}
      <div className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-4 lg:px-6 h-14 flex items-center justify-between">
        <button onClick={() => router.back()} className="btn-outline btn-sm">
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="text-[11px] text-slate-500 hidden sm:block">
            Invoice <span className="font-bold text-slate-800">#{invoice.invoice_number}</span>
          </div>
          <button onClick={() => window.print()} className="btn-accent btn-sm">
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print / Save PDF</span>
            <span className="sm:hidden">Print</span>
          </button>
        </div>
      </div>

      {/* ── Page background ── */}
      <div className="min-h-screen bg-slate-100 py-4 sm:py-6 lg:py-8 px-2 sm:px-4">
        <div className="invoice-paper max-w-3xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden">

          {/* Accent bar */}
          <div className="h-1.5 bg-gradient-to-r from-sky-500 via-sky-400 to-emerald-500" />

          <div className="p-5 sm:p-8 lg:p-14">

            {/* ═══════════════════════════════════════════════════════
               HEADER
               ═══════════════════════════════════════════════════════ */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5 sm:gap-6 mb-8 sm:mb-10">

              <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                <div className="relative h-12 w-12 sm:h-16 sm:w-16 shrink-0">
                  <Image
                    src="/logo.png"
                    alt="Little Dove"
                    fill
                    sizes="(max-width: 640px) 48px, 64px"
                    priority
                    className="object-contain"
                  />
                </div>

                <div className="min-w-0">
                  <div className="text-[15px] sm:text-[17px] font-bold text-slate-900 leading-tight">
                    {SENDER.name}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 sm:mt-1.5 leading-relaxed">
                    <div>{SENDER.address}</div>
                    <div className="mt-0.5">
                      <span className="text-slate-500">Phone:</span>{' '}
                      <span className="text-sky-700 font-medium">{SENDER.phone1}</span>
                    </div>
                    <div className="mt-0.5">
                      <span className="text-slate-500">Email:</span>{' '}
                      <span className="text-emerald-700 font-medium break-all">{SENDER.email}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="shrink-0 w-full sm:w-auto">
                <div className="rounded-2xl border-2 border-sky-500 bg-gradient-to-br from-sky-50 via-white to-emerald-50 px-4 sm:px-5 py-3 sm:py-4 sm:min-w-[200px] shadow-sm">
                  <div className="flex items-center justify-between sm:justify-start gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                      <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-sky-700">
                        Invoice
                      </div>
                    </div>
                    <span className={`sm:hidden inline-flex items-center rounded-full ${status.pill} px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider no-print`}>
                      {status.label}
                    </span>
                  </div>

                  <div className="invoice-number text-[24px] sm:text-[30px] lg:text-[34px] font-extrabold text-slate-900 leading-none tracking-tight break-all">
                    #{invoice.invoice_number}
                  </div>

                  <div className="hidden sm:block mt-2.5 no-print">
                    <span className={`inline-flex items-center gap-1 rounded-full ${status.pill} px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider`}>
                      {status.label}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════
               BILL TO + INVOICE DATE
               ═══════════════════════════════════════════════════════ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-8 sm:mb-10">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center gap-1.5 mb-2">
                  <div className="h-1 w-1 rounded-full bg-sky-500" />
                  <div className="text-[9px] font-bold uppercase tracking-wider text-sky-700">
                    Bill To
                  </div>
                </div>
                <div className="text-[14px] sm:text-[15px] font-bold text-slate-900 leading-snug">
                  {invoice.bill_to}
                </div>
                {invoice.attention && (
                  <div className="text-[11px] text-slate-600 mt-1">
                    <span className="text-slate-400">Attn:</span>{' '}
                    <span className="font-medium text-slate-700">{invoice.attention}</span>
                  </div>
                )}
                {invoice.address && (
                  <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    {invoice.address}
                  </div>
                )}
                {invoice.phone && (
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    <span className="text-slate-500">Tel:</span>{' '}
                    <span className="font-medium text-slate-700">{invoice.phone}</span>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center gap-1.5 mb-2">
                  <div className="h-1 w-1 rounded-full bg-emerald-500" />
                  <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                    Invoice Date
                  </div>
                </div>
                <div className="text-[14px] sm:text-[15px] font-bold text-slate-900">
                  {fmtDate(invoice.invoice_date)}
                </div>
                {!isPaid && balance > 0 && invoice.status !== 'cancelled' && (
                  <div className="no-print mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    Balance due
                  </div>
                )}
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════
               ITEMS
               ─────────────────────────────────────────────────────
               Desktop: shown on screen ≥ md AND on print (single table)
               Mobile:  shown only on small screens, hidden in print
               ═══════════════════════════════════════════════════════ */}

            {/* Desktop table — also the print table */}
            <div className="items-desktop hidden md:block rounded-xl overflow-hidden border border-slate-200 mb-6">
              <table className="w-full">
                <thead>
                  <tr className="bg-gradient-to-r from-sky-500 to-emerald-500 text-white">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider px-4 py-3">
                      Description
                    </th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider px-4 py-3 whitespace-nowrap">
                      Qty / Unit
                    </th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider px-4 py-3 whitespace-nowrap">
                      Unit Price
                    </th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider px-4 py-3 whitespace-nowrap">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it: any, idx: number) => {
                    const isMonths = it.unit_type === 'months';
                    return (
                      <tr key={it.id} className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
                        <td className="px-4 py-3 border-b border-slate-100 align-top">
                          <div className="text-[13px] text-slate-800 font-medium leading-snug">
                            {it.description}
                          </div>
                          {it.additional_description && (
                            <div className="text-[11px] text-slate-500 italic mt-1 leading-snug">
                              {it.additional_description}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[13px] text-slate-700 text-right whitespace-nowrap border-b border-slate-100 align-top">
                          {it.quantity_months}{' '}
                          <span className="text-slate-500">
                            {isMonths
                              ? `month${it.quantity_months === 1 ? '' : 's'}`
                              : `unit${it.quantity_months === 1 ? '' : 's'}`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[13px] text-slate-700 text-right whitespace-nowrap border-b border-slate-100 align-top">
                          {money(it.unit_price)}
                          {isMonths && <span className="text-slate-400 text-[10px]"> /mo</span>}
                        </td>
                        <td className="px-4 py-3 text-[13px] font-semibold text-slate-900 text-right whitespace-nowrap border-b border-slate-100 align-top">
                          {money(it.total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards — hidden in print via CSS */}
            <div className="items-mobile md:hidden mb-6 space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-1 w-1 rounded-full bg-sky-500" />
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                  Items
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-sky-200 to-emerald-200" />
                <div className="text-[10px] font-bold text-slate-500">
                  {items.length} item{items.length === 1 ? '' : 's'}
                </div>
              </div>

              {items.map((it: any) => {
                const isMonths = it.unit_type === 'months';
                return (
                  <div key={it.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="bg-gradient-to-r from-sky-50 to-emerald-50 px-3.5 py-2.5 border-b border-slate-100">
                      <div className="text-[13px] font-semibold text-slate-900 leading-snug">
                        {it.description}
                      </div>
                      {it.additional_description && (
                        <div className="text-[11px] text-slate-500 italic mt-1 leading-snug">
                          {it.additional_description}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-slate-100">
                      <div className="px-3 py-2.5 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                          Qty
                        </div>
                        <div className="text-[12px] font-bold text-slate-800 mt-0.5">
                          {it.quantity_months}
                          <span className="text-[10px] text-slate-500 font-normal ml-0.5">
                            {isMonths ? 'mo' : 'u'}
                          </span>
                        </div>
                      </div>
                      <div className="px-3 py-2.5 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                          Unit
                        </div>
                        <div className="text-[12px] font-bold text-slate-800 mt-0.5 tabular-nums">
                          {money(it.unit_price)}
                        </div>
                      </div>
                      <div className="px-3 py-2.5 text-center bg-emerald-50/40">
                        <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                          Total
                        </div>
                        <div className="text-[12px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                          {money(it.total)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ═══════════════════════════════════════════════════════
               PAYMENT SUMMARY — screen only
               ═══════════════════════════════════════════════════════ */}
            <div className="no-print mb-6 sm:mb-8">
              {isPaid ? (
                <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                          Fully Paid
                        </div>
                        <div className="text-[10px] text-emerald-700 mt-0.5">
                          This invoice has been settled
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                        Total
                      </div>
                      <div className="text-[18px] sm:text-[22px] font-extrabold text-emerald-700 whitespace-nowrap tabular-nums">
                        {money(total)}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-white p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                          Balance Due
                        </div>
                        <div className="text-[10px] text-amber-700 mt-0.5">
                          Please settle to complete
                        </div>
                      </div>
                      <div className="text-[20px] sm:text-[26px] font-extrabold text-amber-700 whitespace-nowrap tabular-nums">
                        {money(balance)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                        Invoice Total
                      </div>
                      <div className="text-[14px] font-bold text-slate-900 mt-1 whitespace-nowrap tabular-nums">
                        {money(total)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-center">
                      <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                        Already Paid
                      </div>
                      <div className="text-[14px] font-bold text-emerald-700 mt-1 whitespace-nowrap tabular-nums">
                        {money(paid)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Print-only Total tile */}
            <div className="hidden print:block mb-8">
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <div className="text-[12px] font-bold uppercase tracking-wider text-slate-700">
                    Total
                  </div>
                  <div className="text-[18px] font-extrabold text-slate-900 whitespace-nowrap">
                    {money(total)}
                  </div>
                </div>
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════
               PAYMENTS RECEIVED — screen only
               ═══════════════════════════════════════════════════════ */}
            {payments.length > 0 && (
              <div className="no-print mb-6 sm:mb-8 rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-50 via-white to-white border-b border-slate-100">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Payments Received
                  </div>
                  <div className="flex-1 h-px bg-gradient-to-r from-emerald-200 to-sky-100" />
                  <div className="text-[10px] font-bold text-emerald-700">
                    {payments.length}
                  </div>
                </div>

                <div className="hidden sm:block">
                  <table className="w-full text-[12px]">
                    <thead>
                      <tr className="bg-slate-50/60">
                        <th className="text-left px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Date</th>
                        <th className="text-left px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Method</th>
                        <th className="text-left px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 hidden md:table-cell">Reference</th>
                        <th className="text-right px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p: any) => (
                        <tr key={p.id} className="border-t border-slate-100">
                          <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{fmtDate(p.payment_date)}</td>
                          <td className="px-4 py-2.5 text-slate-700">{PAYMENT_LABELS[p.payment_method] || p.payment_method}</td>
                          <td className="px-4 py-2.5 text-slate-500 hidden md:table-cell font-mono text-[11px]">{p.reference || '—'}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap tabular-nums">{money(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="sm:hidden divide-y divide-slate-100">
                  {payments.map((p: any) => (
                    <div key={p.id} className="px-3 py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-slate-800">
                          {PAYMENT_LABELS[p.payment_method] || p.payment_method}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {fmtDate(p.payment_date)}
                          {p.reference && ` · ${p.reference}`}
                        </div>
                      </div>
                      <div className="text-[13px] font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                        {money(p.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ═══════════════════════════════════════════════════════
               NOTES
               ═══════════════════════════════════════════════════════ */}
            {invoice.notes && (
              <div className="mb-6 sm:mb-8 rounded-xl border border-sky-100 bg-sky-50/60 p-3.5">
                <div className="flex items-start gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
                  <div className="text-[12px] text-sky-900 italic leading-relaxed">
                    {invoice.notes}
                  </div>
                </div>
              </div>
            )}

            {/* ═══════════════════════════════════════════════════════
               THANK YOU
               ═══════════════════════════════════════════════════════ */}
            <div className="text-center mb-8 sm:mb-10">
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 px-4 sm:px-5 py-2 text-white shadow-md shadow-sky-500/20">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span className="text-[12px] sm:text-[13px] font-bold tracking-wide">
                  Thank you for your business!
                </span>
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════
               BANK DETAILS
               ═══════════════════════════════════════════════════════ */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100">
                <div className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                  Payment Details
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-sky-200 via-sky-100 to-emerald-200" />
                <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                <div className="p-4 space-y-2.5">
                  <BankRow label="Bank" value={bank.bank_name ?? BANK.bank_name} />
                  <BankRow label="Branch" value={bank.branch ?? BANK.branch} />
                </div>
                <div className="p-4 space-y-2.5">
                  <BankRow label="Account Name" value={bank.account_name ?? BANK.account_name} />
                  <BankRow
                    label="Account No."
                    value={bank.account_number ?? BANK.account_number}
                    mono
                    highlight
                  />
                </div>
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════
               FOOTER
               ═══════════════════════════════════════════════════════ */}
            <div className="mt-6 sm:mt-8 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="text-[10px] text-slate-400 text-center sm:text-left">
                Generated by{' '}
                <span className="font-semibold text-sky-600">Little Dove</span>
                <span className="text-slate-300 mx-1">·</span>
                <span className="font-semibold text-emerald-600">Multi-Service System</span>
              </div>
              <div className="text-[10px] text-slate-400 text-center sm:text-right">
                Invoice <span className="font-semibold text-slate-600">#{invoice.invoice_number}</span>
              </div>
            </div>

          </div>
        </div>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   SUB-COMPONENT — Bank detail row
   ══════════════════════════════════════════════════════════════════════ */
function BankRow({
  label,
  value,
  mono = false,
  highlight = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[10px] sm:text-[11px] text-slate-500 uppercase tracking-wider font-semibold shrink-0">
        {label}
      </span>
      <span
        className={`text-[12px] font-bold text-right truncate ${
          mono ? 'font-mono' : ''
        } ${highlight ? 'text-emerald-700' : 'text-slate-900'}`}
      >
        {value}
      </span>
    </div>
  );
}