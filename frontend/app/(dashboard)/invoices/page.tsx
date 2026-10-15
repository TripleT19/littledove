'use client';

import {
  useEffect, useState, useCallback, useMemo, useRef, useLayoutEffect,
} from 'react';
import Link from 'next/link';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { getUser, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Search, Plus, Trash2, FileText,
  MoreVertical, Filter, X, HelpCircle, CheckCircle2, XCircle,
  Clock, Printer, Receipt, Ban, Calendar, Hash, Wallet,
  DollarSign, Building2, Phone, MapPin, User as UserIcon,
  CreditCard, CircleDot, Copy, Sparkles, ChevronRight,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
type UnitType = 'months' | 'quantity';

interface InvoiceItem {
  id?: number;
  description: string;
  additional_description?: string | null;
  unit_type: UnitType;
  quantity_months: number;
  unit_price: number;
  total?: number;
}

interface InvoicePayment {
  id: number;
  amount: number;
  payment_method: string;
  reference: string | null;
  payment_date: string;
  notes: string | null;
  recorder: { id: number; full_name: string } | null;
}

interface Invoice {
  id: number;
  invoice_number: string;
  bill_to: string;
  attention: string | null;
  address: string | null;
  phone: string | null;
  invoice_date: string;
  total: number;
  amount_paid: number;
  balance: number;
  status: 'issued' | 'paid' | 'cancelled';
  notes: string | null;
  created_at: string;
  creator: { id: number; full_name: string } | null;
  items: InvoiceItem[];
  payments: InvoicePayment[];
}

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary';
  onConfirm: () => Promise<void> | void;
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash', mobile_money: 'Mobile Money', bank: 'Bank Transfer', voucher: 'Voucher',
};

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function InvoicesPage() {
  const [me, setMe] = useState<User | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nextNumber, setNextNumber] = useState<string>('—');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Invoice['status']>('all');
  const [showFilters, setShowFilters] = useState(false);

  const [creating, setCreating] = useState<any | null>(null);
  const [duplicatedFrom, setDuplicatedFrom] = useState<Invoice | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, nextRes] = await Promise.all([
        api.get('/invoices').catch(() => ({ data: [] })),
        api.get('/invoices/next-number').catch(() => ({ data: { invoice_number: '—' } })),
      ]);

      const raw = Array.isArray(invRes.data) ? invRes.data : (invRes.data?.data ?? []);
      setInvoices(raw.map((i: any) => ({
        ...i,
        id: Number(i.id),
        total: Number(i.total),
        amount_paid: Number(i.amount_paid),
        balance: Number(i.balance),
        items: (i.items ?? []).map((it: any) => ({
          ...it,
          unit_type: it.unit_type ?? 'months',
          quantity_months: Number(it.quantity_months),
          unit_price: Number(it.unit_price),
          total: Number(it.total),
        })),
        payments: (i.payments ?? []).map((p: any) => ({
          ...p,
          amount: Number(p.amount),
        })),
      })));

      setNextNumber(nextRes.data?.invoice_number ?? '—');
    } catch {
      toast.error('Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const money = fmtMoney;
  const num = fmtNum;

  const filtered = useMemo(() => {
    let result = [...invoices];
    if (statusFilter !== 'all') result = result.filter((i) => i.status === statusFilter);
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (i) =>
          i.invoice_number.toLowerCase().includes(q) ||
          i.bill_to.toLowerCase().includes(q) ||
          (i.attention || '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [invoices, statusFilter, search]);

  const stats = useMemo(() => {
    const paid = invoices.filter((i) => i.status === 'paid');
    const issued = invoices.filter((i) => i.status === 'issued');
    const totalValue = invoices.filter((i) => i.status !== 'cancelled')
      .reduce((s, i) => s + Number(i.total), 0);
    const paidValue = invoices.reduce((s, i) => s + Number(i.amount_paid || 0), 0);
    const outstanding = invoices.filter((i) => i.status === 'issued')
      .reduce((s, i) => s + Number(i.balance || 0), 0);
    return { count: invoices.length, paid: paid.length, issued: issued.length, totalValue, paidValue, outstanding };
  }, [invoices]);

  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try { await confirm.onConfirm(); setConfirm(null); } finally { setConfirmBusy(false); }
  };

  /* ══════════════════════════════════════════════════════════════════
     CREATE / DUPLICATE
     ══════════════════════════════════════════════════════════════════ */
  const emptyLine = (): InvoiceItem => ({
    description: '',
    additional_description: '',
    unit_type: 'months',
    quantity_months: 1,
    unit_price: 0,
  });

  const emptyInitialPayment = () => ({
    amount: 0,
    payment_method: 'cash',
    reference: '',
    payment_date: new Date().toISOString().slice(0, 10),
    notes: 'Initial payment',
  });

  const openCreateModal = (source?: Invoice) => {
    setDuplicatedFrom(source ?? null);

    const items = source?.items?.length
      ? source.items.map((it) => ({
          description: it.description,
          additional_description: it.additional_description ?? '',
          unit_type: it.unit_type,
          quantity_months: it.quantity_months,
          unit_price: it.unit_price,
        }))
      : [emptyLine()];

    setCreating({
      bill_to: source?.bill_to ?? 'UNILIA LAWS Campus',
      attention: source?.attention ?? '',
      address: source?.address ?? '',
      phone: source?.phone ?? '',
      invoice_date: new Date().toISOString().slice(0, 10),
      notes: source?.notes ?? '',
      items,
      record_initial_payment: false,
      initial_payment: emptyInitialPayment(),
    });
  };

  const closeCreateModal = () => {
    setCreating(null);
    setDuplicatedFrom(null);
  };

  const updateLine = (i: number, patch: Partial<InvoiceItem>) => {
    setCreating((c: any) => ({
      ...c,
      items: c.items.map((it: any, idx: number) => (idx === i ? { ...it, ...patch } : it)),
    }));
  };

  const addLine = () => setCreating((c: any) => ({ ...c, items: [...c.items, emptyLine()] }));
  const removeLine = (i: number) => setCreating((c: any) => ({
    ...c, items: c.items.filter((_: any, idx: number) => idx !== i),
  }));

  const switchUnitType = (i: number, unitType: UnitType) =>
    updateLine(i, { unit_type: unitType, quantity_months: 1 });

  const lineTotals = useMemo(() => {
    if (!creating) return { subtotal: 0 };
    const subtotal = (creating.items ?? []).reduce(
      (sum: number, it: any) =>
        sum + (Number(it.quantity_months) || 0) * (Number(it.unit_price) || 0),
      0
    );
    return { subtotal };
  }, [creating]);

  const saveNew = async () => {
    if (!creating) return;
    if (!creating.bill_to?.trim()) return toast.error('"Bill To" is required');
    if (!creating.items?.length) return toast.error('Add at least one line item');

    for (const [i, line] of creating.items.entries()) {
      if (!line.description?.trim()) return toast.error(`Line ${i + 1}: description is required`);
      if (!line.quantity_months || line.quantity_months <= 0)
        return toast.error(`Line ${i + 1}: quantity/months must be at least 1`);
      if (line.unit_price == null || line.unit_price <= 0)
        return toast.error(`Line ${i + 1}: unit price is required`);
    }

    if (creating.record_initial_payment) {
      const amt = Number(creating.initial_payment.amount);
      if (!amt || amt <= 0) return toast.error('Initial payment amount is required');
      if (amt > lineTotals.subtotal) return toast.error('Initial payment exceeds the invoice total');
    }

    setSaving(true);
    try {
      const payload: any = {
        bill_to: creating.bill_to.trim(),
        attention: creating.attention?.trim() || null,
        address: creating.address?.trim() || null,
        phone: creating.phone?.trim() || null,
        invoice_date: creating.invoice_date,
        notes: creating.notes?.trim() || null,
        items: creating.items.map((it: any) => ({
          description: it.description.trim(),
          additional_description: it.additional_description?.trim() || null,
          unit_type: it.unit_type,
          quantity_months: Number(it.quantity_months),
          unit_price: Number(it.unit_price),
        })),
      };

      if (creating.record_initial_payment) {
        payload.initial_payment = {
          amount: Number(creating.initial_payment.amount),
          payment_method: creating.initial_payment.payment_method,
          reference: creating.initial_payment.reference?.trim() || null,
          payment_date: creating.initial_payment.payment_date,
          notes: creating.initial_payment.notes?.trim() || null,
        };
      }

      const { data } = await api.post('/invoices', payload);
      toast.success(`Invoice #${data.invoice_number} created`);
      closeCreateModal();
      await load();
      // ✅ CHANGED — query-param route
      window.open(`/invoices/view?id=${data.id}`, '_blank');
    } catch (e) {
      toast.error(getErr(e, 'Failed to create invoice'));
    } finally {
      setSaving(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     RECORD PAYMENT
     ══════════════════════════════════════════════════════════════════ */
  const openPaymentModal = (inv: Invoice) => {
    setPaying({
      ...inv,
      _pay_amount: Number(inv.balance) || 0,
      _pay_method: 'cash',
      _pay_reference: '',
      _pay_date: new Date().toISOString().slice(0, 10),
      _pay_notes: '',
    } as any);
  };

  const submitPayment = async () => {
    if (!paying) return;
    const amt = Number((paying as any)._pay_amount);
    if (!amt || amt <= 0) return toast.error('Amount is required');
    if (amt > Number(paying.balance) + 0.01) return toast.error('Payment exceeds the balance');

    setSaving(true);
    try {
      await api.post(`/invoices/${paying.id}/payments`, {
        amount: amt,
        payment_method: (paying as any)._pay_method,
        reference: (paying as any)._pay_reference || null,
        payment_date: (paying as any)._pay_date,
        notes: (paying as any)._pay_notes || null,
      });
      toast.success('Payment recorded');
      setPaying(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to record payment'));
    } finally {
      setSaving(false);
    }
  };

  const requestDeletePayment = (inv: Invoice, payment: InvoicePayment) =>
    setConfirm({
      title: 'Delete this payment?',
      message: `Remove the payment of ${money(payment.amount)} dated ${fmtDate(payment.payment_date)}?`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/invoices/${inv.id}/payments/${payment.id}`);
          toast.success('Payment deleted');
          setPaying(null);
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     DELETE / STATUS
     ══════════════════════════════════════════════════════════════════ */
  const requestDelete = (i: Invoice) =>
    setConfirm({
      title: `Delete invoice #${i.invoice_number}?`,
      message: 'This permanently removes the invoice and all its payments.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try { await api.delete(`/invoices/${i.id}`); toast.success('Invoice deleted'); await load(); }
        catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestCancel = (i: Invoice) =>
    setConfirm({
      title: `Cancel invoice #${i.invoice_number}?`,
      message: 'The invoice will be marked as cancelled. Payments already recorded remain.',
      confirmLabel: 'Cancel invoice',
      variant: 'danger',
      onConfirm: async () => {
        try { await api.patch(`/invoices/${i.id}/status`, { status: 'cancelled' }); toast.success('Cancelled'); await load(); }
        catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestReopen = (i: Invoice) =>
    setConfirm({
      title: `Reopen invoice #${i.invoice_number}?`,
      message: 'The invoice will be marked as issued again.',
      confirmLabel: 'Reopen',
      variant: 'primary',
      onConfirm: async () => {
        try { await api.patch(`/invoices/${i.id}/status`, { status: 'issued' }); toast.success('Reopened'); await load(); }
        catch (e) { toast.error(getErr(e)); }
      },
    });

  const statusMeta = (s: string) => {
    switch (s) {
      case 'paid':      return { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-100', icon: CheckCircle2, label: 'Paid' };
      case 'cancelled': return { cls: 'bg-red-50 text-red-700 ring-red-100',             icon: XCircle,      label: 'Cancelled' };
      case 'issued':    return { cls: 'bg-sky-50 text-sky-700 ring-sky-100',             icon: Clock,        label: 'Issued' };
      default:          return { cls: 'bg-slate-100 text-slate-600 ring-slate-200',      icon: FileText,     label: s };
    }
  };

  /* Build the actions menu content once, reused by table + mobile card */
  const renderActions = (inv: Invoice) => (close: () => void) => (
    <>
      {/* ✅ CHANGED — query-param route */}
      <Link href={`/invoices/view?id=${inv.id}`} target="_blank" onClick={close}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
        <Printer className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left">Open & Print</span>
      </Link>

      <MenuItem
        icon={Copy}
        label="Duplicate invoice"
        onClick={() => { close(); openCreateModal(inv); }}
      />

      {inv.status !== 'cancelled' && Number(inv.balance) > 0 && (
        <MenuItem icon={DollarSign} label="Record payment" tone="success"
          onClick={() => { close(); openPaymentModal(inv); }} />
      )}

      {inv.status === 'issued' && (
        <MenuItem icon={Ban} label="Cancel invoice" tone="danger"
          onClick={() => { close(); requestCancel(inv); }} />
      )}

      {inv.status === 'cancelled' && (
        <MenuItem icon={Clock} label="Reopen"
          onClick={() => { close(); requestReopen(inv); }} />
      )}

      <MenuSeparator />
      <MenuItem icon={Trash2} label="Delete" tone="danger"
        onClick={() => { close(); requestDelete(inv); }} />
    </>
  );

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Invoices"
        subtitle="Create invoices · duplicate for recurring billing · track payments"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button className="btn-accent" onClick={() => openCreateModal()}>
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Invoice</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        }
      />

      {/* Stat strip — 2 columns on phone, 4 on xl */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 mb-4">
        <StatCard label="Next #" value={nextNumber} icon={Receipt} tone="sky" sub="Auto-generated" compact />
        <StatCard label="Total Billed" value={money(stats.totalValue)} icon={FileText} tone="emerald" sub={`${stats.count} invoices`} compact />
        <StatCard label="Collected" value={money(stats.paidValue)} icon={Wallet} tone="emerald" sub={`${stats.paid} paid`} compact />
        <StatCard label="Outstanding" value={money(stats.outstanding)} icon={CircleDot} tone="amber" sub={`${stats.issued} issued`} compact />
      </div>

      {/* Toolbar */}
      <div className="card mb-4 !p-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              className="input pl-10 pr-10"
              placeholder="Search invoice #, client…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100">
                <X className="h-3.5 w-3.5 text-slate-500" />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}
          >
            <Filter className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
            {statusFilter !== 'all' && <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />}
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <label className="label">Status</label>
            <select className="input" value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}>
              <option value="all">All</option>
              <option value="issued">Issued</option>
              <option value="paid">Paid</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         DESKTOP TABLE
         ══════════════════════════════════════════════════════════════ */}
      <div className="hidden md:block card overflow-hidden !p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100">
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Invoice #</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Bill To</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Date</th>
                <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Total</th>
                <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Paid</th>
                <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Balance</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                <th className="w-12"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => {
                const meta = statusMeta(inv.status);
                const StatusIcon = meta.icon;
                return (
                  <tr key={inv.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 transition">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                          <Receipt className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-[13px] font-bold text-slate-800">#{inv.invoice_number}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-slate-700">
                      <div className="truncate max-w-[200px]">{inv.bill_to}</div>
                      {inv.attention && (
                        <div className="text-[10px] text-slate-400 truncate">Attn: {inv.attention}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-slate-600 whitespace-nowrap">{fmtDate(inv.invoice_date)}</td>
                    <td className="px-3 py-2.5 text-right text-[12px] font-semibold text-slate-800 whitespace-nowrap">
                      {money(inv.total)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[12px] text-emerald-700 font-semibold whitespace-nowrap">
                      {money(inv.amount_paid)}
                    </td>
                    <td className={`px-3 py-2.5 text-right text-[12px] font-semibold whitespace-nowrap ${
                      Number(inv.balance) > 0 ? 'text-amber-700' : 'text-slate-400'
                    }`}>
                      {money(inv.balance)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${meta.cls}`}>
                        <StatusIcon className="h-2.5 w-2.5" />
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <KebabMenu estimatedHeight={280}>
                        {renderActions(inv)}
                      </KebabMenu>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && !loading && (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-slate-400">
                    <Receipt className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    {invoices.length ? 'No invoices match the filters.' : 'No invoices yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
         MOBILE CARDS
         ══════════════════════════════════════════════════════════════ */}
      <div className="md:hidden space-y-3">
        {filtered.map((inv) => {
          const meta = statusMeta(inv.status);
          const StatusIcon = meta.icon;
          const hasBalance = Number(inv.balance) > 0;

          return (
            <div key={inv.id} className="card !p-0 overflow-hidden">
              {/* Header — click to open/print */}
              {/* ✅ CHANGED — query-param route */}
              <Link
                href={`/invoices/view?id=${inv.id}`}
                target="_blank"
                className="block p-3.5 active:bg-slate-50 transition"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-extrabold text-slate-900 truncate">
                        #{inv.invoice_number}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {fmtDate(inv.invoice_date)}
                      </div>
                    </div>
                  </div>
                  <span className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ${meta.cls}`}>
                    <StatusIcon className="h-2.5 w-2.5" />
                    {meta.label}
                  </span>
                </div>

                <div className="text-[12px] text-slate-700 truncate pl-[44px]">
                  {inv.bill_to}
                </div>
                {inv.attention && (
                  <div className="text-[10px] text-slate-500 truncate pl-[44px] mt-0.5">
                    Attn: {inv.attention}
                  </div>
                )}
              </Link>

              {/* Amounts grid */}
              <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100">
                <div className="px-2.5 py-2.5 text-center">
                  <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Total</div>
                  <div className="text-[12px] font-bold text-slate-900 mt-0.5 tabular-nums">
                    {money(inv.total)}
                  </div>
                </div>
                <div className="px-2.5 py-2.5 text-center">
                  <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">Paid</div>
                  <div className="text-[12px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                    {money(inv.amount_paid)}
                  </div>
                </div>
                <div className={`px-2.5 py-2.5 text-center ${hasBalance ? 'bg-amber-50/50' : ''}`}>
                  <div className={`text-[9px] uppercase tracking-wider font-bold ${
                    hasBalance ? 'text-amber-700' : 'text-slate-500'
                  }`}>Balance</div>
                  <div className={`text-[12px] font-bold mt-0.5 tabular-nums ${
                    hasBalance ? 'text-amber-700' : 'text-slate-400'
                  }`}>
                    {money(inv.balance)}
                  </div>
                </div>
              </div>

              {/* Actions row */}
              <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                {/* ✅ CHANGED — query-param route */}
                <Link
                  href={`/invoices/view?id=${inv.id}`}
                  target="_blank"
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Open
                </Link>

                {inv.status !== 'cancelled' && hasBalance && (
                  <button
                    onClick={() => openPaymentModal(inv)}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-600 active:bg-emerald-700 transition"
                  >
                    <DollarSign className="h-3.5 w-3.5" />
                    Pay
                  </button>
                )}

                <KebabMenu estimatedHeight={300}>
                  {renderActions(inv)}
                </KebabMenu>
              </div>
            </div>
          );
        })}

        {!filtered.length && !loading && (
          <div className="card py-14 text-center text-slate-400">
            <Receipt className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <div className="text-[12px] font-semibold text-slate-600">
              {invoices.length ? 'No invoices match the filters.' : 'No invoices yet.'}
            </div>
            {!invoices.length && (
              <button onClick={() => openCreateModal()} className="btn-primary mt-4 inline-flex">
                <Plus className="h-4 w-4" /> Create first invoice
              </button>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         CREATE / DUPLICATE MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!creating}
        onClose={closeCreateModal}
        title={
          duplicatedFrom
            ? `Duplicate · #${nextNumber}`
            : `New Invoice · #${nextNumber}`
        }
        maxWidth="max-w-3xl"
      >
        {creating && (
          <div className="space-y-4 sm:space-y-5">

            {/* Duplicate banner */}
            {duplicatedFrom && (
              <div className="rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-100 p-3 sm:p-3.5 flex items-start gap-3">
                <div className="grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-100 shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-bold text-slate-900">
                    Duplicated from #{duplicatedFrom.invoice_number}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    Invoice number and date are fresh. Payments are <strong>not</strong> carried over.
                  </div>
                </div>
              </div>
            )}

            {/* Bill To */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 sm:p-4 space-y-3 sm:space-y-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-sky-600" />
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Bill To
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="sm:col-span-2">
                  <label className="label">Client / Institution <span className="text-red-500">*</span></label>
                  <input className="input" placeholder="UNILIA LAWS Campus"
                    value={creating.bill_to}
                    onChange={(e) => setCreating({ ...creating, bill_to: e.target.value })} />
                </div>
                <div>
                  <label className="label">Attention</label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input className="input pl-9" placeholder="e.g. Finance Office"
                      value={creating.attention}
                      onChange={(e) => setCreating({ ...creating, attention: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="label">Phone</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input className="input pl-9" placeholder="+265 …"
                      value={creating.phone}
                      onChange={(e) => setCreating({ ...creating, phone: e.target.value })} />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Address</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input className="input pl-9" placeholder="Street, City, Country"
                      value={creating.address}
                      onChange={(e) => setCreating({ ...creating, address: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="label">Invoice Date <span className="text-red-500">*</span></label>
                  <input type="date" className="input"
                    value={creating.invoice_date}
                    onChange={(e) => setCreating({ ...creating, invoice_date: e.target.value })} />
                </div>
              </div>
            </div>

            {/* Line items */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Line Items
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 hidden sm:block">
                    Only description, quantity and price are required.
                  </div>
                </div>
                <button onClick={addLine} className="btn-outline btn-sm shrink-0">
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>

              <div className="space-y-3">
                {creating.items.map((line: any, i: number) => {
                  const lineTotal = (Number(line.quantity_months) || 0) * (Number(line.unit_price) || 0);
                  return (
                    <div key={i} className="rounded-xl border-2 border-slate-100 bg-slate-50/40 p-3 space-y-3">
                      <div>
                        <label className="label !text-[10px]">Description <span className="text-red-500">*</span></label>
                        <input className="input !py-2" placeholder="e.g. Pearson Dzimbiri"
                          value={line.description}
                          onChange={(e) => updateLine(i, { description: e.target.value })} />
                      </div>

                      <div>
                        <label className="label !text-[10px]">Additional Description</label>
                        <textarea className="input !py-2" rows={2}
                          placeholder="Extra details…"
                          value={line.additional_description ?? ''}
                          onChange={(e) => updateLine(i, { additional_description: e.target.value })} />
                      </div>

                      {/* Billing Unit — full width on mobile */}
                      <div>
                        <label className="label !text-[10px]">Billing Unit</label>
                        <div className="grid grid-cols-2 gap-1 rounded-lg bg-white border-2 border-slate-200 p-0.5">
                          <button type="button"
                            onClick={() => switchUnitType(i, 'months')}
                            className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                              line.unit_type === 'months' ? 'bg-sky-500 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
                            }`}>
                            <Calendar className="h-3 w-3" /> Months
                          </button>
                          <button type="button"
                            onClick={() => switchUnitType(i, 'quantity')}
                            className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                              line.unit_type === 'quantity' ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
                            }`}>
                            <Hash className="h-3 w-3" /> Quantity
                          </button>
                        </div>
                      </div>

                      {/* Quantity + Price — 2 columns on mobile, wider on desktop */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="label !text-[10px]">
                            {line.unit_type === 'months' ? 'Months' : 'Quantity'} <span className="text-red-500">*</span>
                          </label>
                          <input type="number" min={1} className="input !py-2"
                            value={line.quantity_months}
                            onChange={(e) => updateLine(i, { quantity_months: Number(e.target.value) || 1 })} />
                        </div>
                        <div>
                          <label className="label !text-[10px]">
                            Unit Price <span className="text-red-500">*</span>
                          </label>
                          <input type="number" min={0} className="input !py-2"
                            value={line.unit_price}
                            onChange={(e) => updateLine(i, { unit_price: Number(e.target.value) || 0 })} />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                        <div className="text-[11px] text-slate-500">
                          Line total: <span className="font-bold text-slate-800 tabular-nums">{money(lineTotal)}</span>
                        </div>
                        {creating.items.length > 1 && (
                          <button onClick={() => removeLine(i)}
                            className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 transition">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="label">Notes (optional)</label>
              <textarea className="input" rows={2}
                placeholder="Any extra note to appear on the invoice…"
                value={creating.notes}
                onChange={(e) => setCreating({ ...creating, notes: e.target.value })} />
            </div>

            {/* Initial payment */}
            <div className="rounded-xl border-2 border-emerald-100 bg-emerald-50/40 p-3 sm:p-4 space-y-3">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox"
                  checked={creating.record_initial_payment}
                  onChange={(e) => setCreating({
                    ...creating,
                    record_initial_payment: e.target.checked,
                    initial_payment: {
                      ...creating.initial_payment,
                      amount: e.target.checked ? lineTotals.subtotal : 0,
                    },
                  })}
                  className="h-4 w-4 rounded border-slate-300 shrink-0" />
                <span className="text-[12px] font-bold text-emerald-800 flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5" /> Record an initial payment
                </span>
              </label>

              {creating.record_initial_payment && (
                <div className="grid sm:grid-cols-2 gap-3 sm:gap-4 pt-2">
                  <div>
                    <label className="label">Amount Paid (MWK)</label>
                    <input type="number" min={0} className="input"
                      value={creating.initial_payment.amount}
                      onChange={(e) => setCreating({
                        ...creating,
                        initial_payment: { ...creating.initial_payment, amount: Number(e.target.value) || 0 },
                      })} />
                  </div>
                  <div>
                    <label className="label">Payment Method</label>
                    <select className="input"
                      value={creating.initial_payment.payment_method}
                      onChange={(e) => setCreating({
                        ...creating,
                        initial_payment: { ...creating.initial_payment, payment_method: e.target.value },
                      })}>
                      <option value="cash">Cash</option>
                      <option value="mobile_money">Mobile Money</option>
                      <option value="bank">Bank Transfer</option>
                      <option value="voucher">Voucher</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Payment Date</label>
                    <input type="date" className="input"
                      value={creating.initial_payment.payment_date}
                      onChange={(e) => setCreating({
                        ...creating,
                        initial_payment: { ...creating.initial_payment, payment_date: e.target.value },
                      })} />
                  </div>
                  <div>
                    <label className="label">Reference</label>
                    <input className="input" placeholder="e.g. MP240912ABC123"
                      value={creating.initial_payment.reference}
                      onChange={(e) => setCreating({
                        ...creating,
                        initial_payment: { ...creating.initial_payment, reference: e.target.value },
                      })} />
                  </div>
                </div>
              )}
            </div>

            {/* Totals preview */}
            <div className="rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 p-3 sm:p-4 border border-sky-100">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  Invoice Total
                </div>
                <div className="text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums">
                  {money(lineTotals.subtotal)}
                </div>
              </div>
              {creating.record_initial_payment && creating.initial_payment.amount > 0 && (
                <div className="mt-3 pt-3 border-t border-sky-100 grid grid-cols-2 gap-4 text-[12px]">
                  <div>
                    <div className="text-slate-500 text-[10px] uppercase tracking-wider">Paid</div>
                    <div className="font-bold text-emerald-700 tabular-nums">{money(creating.initial_payment.amount)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500 text-[10px] uppercase tracking-wider">Balance</div>
                    <div className="font-bold text-amber-700 tabular-nums">
                      {money(Math.max(0, lineTotals.subtotal - (Number(creating.initial_payment.amount) || 0)))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 pt-4 border-t border-slate-100">
              <button onClick={closeCreateModal} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveNew} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Receipt className="h-4 w-4" />}
                {duplicatedFrom ? 'Create Duplicate' : 'Create Invoice'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         RECORD PAYMENT MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title={paying ? `Payment · #${paying.invoice_number}` : ''}
        maxWidth="max-w-lg"
      >
        {paying && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 sm:p-4 ring-1 ring-slate-100 grid grid-cols-3 gap-2 sm:gap-3 text-center">
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Total</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-slate-900 mt-1 tabular-nums">{money(paying.total)}</div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-emerald-600 font-semibold">Paid</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-emerald-700 mt-1 tabular-nums">{money(paying.amount_paid)}</div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-amber-600 font-semibold">Balance</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-amber-700 mt-1 tabular-nums">{money(paying.balance)}</div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Amount <span className="text-red-500">*</span></label>
                <input type="number" min={0} className="input"
                  value={(paying as any)._pay_amount}
                  onChange={(e) => setPaying({ ...paying, _pay_amount: Number(e.target.value) || 0 } as any)} />
                <p className="mt-1 text-[11px] text-slate-500">Max: {money(paying.balance)}</p>
              </div>
              <div>
                <label className="label">Payment Method</label>
                <select className="input"
                  value={(paying as any)._pay_method}
                  onChange={(e) => setPaying({ ...paying, _pay_method: e.target.value } as any)}>
                  <option value="cash">Cash</option>
                  <option value="mobile_money">Mobile Money</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="voucher">Voucher</option>
                </select>
              </div>
              <div>
                <label className="label">Payment Date <span className="text-red-500">*</span></label>
                <input type="date" className="input"
                  value={(paying as any)._pay_date}
                  onChange={(e) => setPaying({ ...paying, _pay_date: e.target.value } as any)} />
              </div>
              <div>
                <label className="label">Reference (optional)</label>
                <input className="input" placeholder="e.g. MP240912ABC123"
                  value={(paying as any)._pay_reference}
                  onChange={(e) => setPaying({ ...paying, _pay_reference: e.target.value } as any)} />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Notes (optional)</label>
                <input className="input" placeholder="Any remark about this payment"
                  value={(paying as any)._pay_notes}
                  onChange={(e) => setPaying({ ...paying, _pay_notes: e.target.value } as any)} />
              </div>
            </div>

            {paying.payments.length > 0 && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Payment History
                </div>
                <div className="rounded-xl border border-slate-100 divide-y divide-slate-100 max-h-48 overflow-y-auto">
                  {paying.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-slate-800 tabular-nums">{money(p.amount)}</div>
                        <div className="text-[10px] text-slate-500">
                          {fmtDate(p.payment_date)} · {PAYMENT_LABELS[p.payment_method]}
                          {p.reference ? ` · ${p.reference}` : ''}
                        </div>
                      </div>
                      <button onClick={() => requestDeletePayment(paying, p)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 transition shrink-0">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 pt-4 border-t border-slate-100">
              <button onClick={() => setPaying(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={submitPayment} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                Record Payment
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm modal */}
      <Modal
        open={!!confirm}
        onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.title ?? ''}
        maxWidth="max-w-md"
      >
        {confirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                confirm.variant === 'danger' ? 'bg-red-50 text-red-600 ring-red-100'
                : confirm.variant === 'success' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                : 'bg-sky-50 text-sky-600 ring-sky-100'
              }`}>
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1">{confirm.message}</p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 pt-4 border-t border-slate-100">
              <button onClick={() => setConfirm(null)} disabled={confirmBusy} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={runConfirm} disabled={confirmBusy}
                className={`w-full sm:w-auto ${
                  confirm.variant === 'danger' ? 'btn-danger'
                  : confirm.variant === 'success' ? 'btn-success'
                  : 'btn-primary'
                }`}>
                {confirmBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : confirm.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ══════════════════════════════════════════════════════════════════════ */

const TONES: Record<string, any> = {
  sky:     { bg: 'bg-sky-50',     text: 'text-sky-600',     ring: 'ring-sky-100',     gradient: 'from-sky-500 to-sky-400' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', ring: 'ring-emerald-100', gradient: 'from-emerald-500 to-emerald-400' },
  amber:   { bg: 'bg-amber-50',   text: 'text-amber-600',   ring: 'ring-amber-100',   gradient: 'from-amber-500 to-amber-400' },
};

function StatCard({
  label, value, icon: Icon, tone = 'sky', sub, compact = false,
}: {
  label: string; value: string | number; icon: React.ElementType;
  tone?: keyof typeof TONES; sub?: string; compact?: boolean;
}) {
  const t = TONES[tone];
  return (
    <div className={`card card-hover relative overflow-hidden ${compact ? '!p-3 sm:!p-4' : '!p-4'}`}>
      <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-start justify-between relative gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">{label}</div>
          <div className={`mt-1 ${compact ? 'text-base sm:text-2xl' : 'text-2xl'} font-bold text-slate-900 tabular-nums break-words leading-tight`}>
            {value}
          </div>
          {sub && <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 truncate">{sub}</div>}
        </div>
        <div className={`grid ${compact ? 'h-8 w-8 sm:h-10 sm:w-10' : 'h-10 w-10'} shrink-0 place-items-center rounded-xl ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className={compact ? 'h-4 w-4 sm:h-5 sm:w-5' : 'h-5 w-5'} />
        </div>
      </div>
    </div>
  );
}

function KebabMenu({
  children, estimatedHeight = 220,
}: {
  children: (close: () => void) => React.ReactNode;
  estimatedHeight?: number;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<any>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const computePosition = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const margin = 12;
    const gap = 6;
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const flipUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const right = Math.max(margin, vw - rect.right);

    if (flipUp) setCoords({ bottom: vh - rect.top + gap, right, maxHeight: Math.max(140, Math.min(spaceAbove, estimatedHeight)) });
    else       setCoords({ top: rect.bottom + gap,  right, maxHeight: Math.max(140, Math.min(spaceBelow, estimatedHeight)) });
  }, [estimatedHeight]);

  const toggle = () => {
    if (open) { setOpen(false); return; }
    computePosition();
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const h = () => computePosition();
    window.addEventListener('scroll', h, true);
    window.addEventListener('resize', h);
    return () => { window.removeEventListener('scroll', h, true); window.removeEventListener('resize', h); };
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;
    const c = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          btnRef.current && !btnRef.current.contains(e.target as Node)) close();
    };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', c);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', c); document.removeEventListener('keydown', k); };
  }, [open, close]);

  return (
    <>
      <button ref={btnRef} onClick={toggle}
        className={`grid place-items-center h-8 w-8 rounded-lg transition shrink-0 ${
          open ? 'bg-sky-100 text-sky-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
        }`} aria-label="Actions">
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && coords && (
        <div ref={menuRef}
          className="fixed z-[100] w-56 overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200 py-1.5 animate-fade-up scrollbar-thin"
          style={{ top: coords.top, bottom: coords.bottom, right: coords.right, maxHeight: coords.maxHeight }}>
          {children(close)}
        </div>
      )}
    </>
  );
}

function MenuItem({ icon: Icon, label, onClick, tone = 'default' }: {
  icon: React.ElementType; label: string;
  onClick: () => void; tone?: 'default' | 'danger' | 'success';
}) {
  const tones = {
    default: 'text-slate-700 hover:bg-slate-50',
    danger:  'text-red-600 hover:bg-red-50',
    success: 'text-emerald-600 hover:bg-emerald-50',
  };
  return (
    <button onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium transition ${tones[tone]}`}>
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 text-left">{label}</span>
    </button>
  );
}

function MenuSeparator() { return <div className="my-1 h-px bg-slate-100" />; }