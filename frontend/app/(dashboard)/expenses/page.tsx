'use client';

import { useEffect, useState, useCallback, useMemo, useRef, useLayoutEffect } from 'react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { getUser, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Search, Plus, Trash2, Filter, X, HelpCircle,
  Wallet, DollarSign, Building2, Calendar, Pencil, Receipt,
  CheckCircle2, XCircle, Clock, MoreVertical, Eye, TrendingDown,
  Tag, Repeat, Layers, Copy, ListPlus,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
interface ExpenseOutlet { id: number; name: string; campus: string | null; }
interface ExpenseUserRef { id: number; full_name: string; }

interface Expense {
  id: number;
  expense_date: string;
  category: string;
  category_label: string;
  vendor: string | null;
  description: string;
  amount: number;
  payment_method: string;
  reference: string | null;
  receipt_number: string | null;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  notes: string | null;
  created_at: string;
  approved_at: string | null;
  is_recurring: boolean;
  recurring_parent_id: number | null;
  occurrences_count: number;
  outlet: ExpenseOutlet | null;
  recorder: ExpenseUserRef | null;
  approver: ExpenseUserRef | null;
}

interface CategoryMeta { key: string; label: string; }
interface OutletMeta   { id: number; name: string; type: string; campus: string | null; }

interface Stats {
  total: number;
  pending: number;
  this_month: number;
  by_category: { category: string; label: string; total: number }[];
  by_outlet:   { outlet_id: number; outlet_name: string | null; total: number }[];
}

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary' | 'warning';
  onConfirm: () => Promise<void> | void;
}

interface BulkRow {
  category: string;
  vendor: string;
  description: string;
  amount: number | '';
  reference: string;
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash', mobile_money: 'Mobile Money', bank: 'Bank Transfer', voucher: 'Voucher',
};

const todayISO = () => new Date().toISOString().slice(0, 10);

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function ExpensesPage() {
  const [me, setMe] = useState<User | null>(null);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [categories, setCategories] = useState<CategoryMeta[]>([]);
  const [outlets, setOutlets] = useState<OutletMeta[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  /* Filters */
  const [search, setSearch] = useState('');
  const [outletFilter, setOutletFilter] = useState<number | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [recurringOnly, setRecurringOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  /* Modals */
  const [editing, setEditing] = useState<any | null>(null);
  const [viewing, setViewing] = useState<Expense | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  /* Bulk add */
  const [bulkCreating, setBulkCreating] = useState<{
    outlet_id: number | '';
    expense_date: string;
    payment_method: string;
    is_recurring: boolean;
    rows: BulkRow[];
  } | null>(null);

  /* Log recurring occurrence */
  const [logging, setLogging] = useState<{
    base: Expense;
    amount: number | '';
    expense_date: string;
    reference: string;
    receipt_number: string;
    notes: string;
  } | null>(null);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (outletFilter !== 'all')   params.outlet_id = outletFilter;
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (statusFilter !== 'all')   params.status = statusFilter;
      if (fromDate)                 params.from = fromDate;
      if (toDate)                   params.to = toDate;
      if (search.trim())            params.search = search.trim();

      const [listRes, statsRes, metaRes] = await Promise.all([
        api.get('/expenses', { params }).catch(() => ({ data: [] })),
        api.get('/expenses/stats', { params }).catch(() => ({ data: null })),
        api.get('/expenses/meta').catch(() => ({ data: { categories: [], outlets: [] } })),
      ]);

      const rawList = Array.isArray(listRes.data) ? listRes.data : (listRes.data?.data ?? []);
      setExpenses(rawList);
      setStats(statsRes.data);
      setCategories(metaRes.data?.categories ?? []);
      setOutlets(metaRes.data?.outlets ?? []);
    } catch {
      toast.error('Failed to load expenses');
    } finally { setLoading(false); }
  }, [outletFilter, categoryFilter, statusFilter, fromDate, toDate, search]);

  useEffect(() => { load(); }, [load]);

  const money = fmtMoney;
  const num = fmtNum;

  /* ══════════════════════════════════════════════════════════════════
     FILTERED DATA
     ══════════════════════════════════════════════════════════════════ */
  const filtered = useMemo(() => {
    let result = [...expenses];

    if (recurringOnly) result = result.filter((e) => e.is_recurring);

    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter((e) =>
        e.description.toLowerCase().includes(q) ||
        (e.vendor || '').toLowerCase().includes(q) ||
        (e.reference || '').toLowerCase().includes(q) ||
        (e.receipt_number || '').toLowerCase().includes(q) ||
        (e.outlet?.name || '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [expenses, search, recurringOnly]);

  const hasActiveFilter =
    outletFilter !== 'all' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    !!fromDate ||
    !!toDate ||
    recurringOnly;

  const clearFilters = () => {
    setOutletFilter('all');
    setCategoryFilter('all');
    setStatusFilter('all');
    setFromDate('');
    setToDate('');
    setRecurringOnly(false);
  };

  /* ══════════════════════════════════════════════════════════════════
     CONFIRM
     ══════════════════════════════════════════════════════════════════ */
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try { await confirm.onConfirm(); setConfirm(null); } finally { setConfirmBusy(false); }
  };

  /* ══════════════════════════════════════════════════════════════════
     SINGLE EXPENSE ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const openNew = () => {
    setEditing({
      id: null,
      outlet_id: outlets[0]?.id ?? '',
      expense_date: todayISO(),
      category: categories[0]?.key ?? 'food',
      vendor: '',
      description: '',
      amount: '',
      payment_method: 'cash',
      reference: '',
      receipt_number: '',
      is_recurring: false,
      notes: '',
    });
  };

  const openEdit = (e: Expense) => {
    setEditing({
      id: e.id,
      outlet_id: e.outlet?.id ?? '',
      expense_date: e.expense_date,
      category: e.category,
      vendor: e.vendor ?? '',
      description: e.description,
      amount: e.amount,
      payment_method: e.payment_method,
      reference: e.reference ?? '',
      receipt_number: e.receipt_number ?? '',
      is_recurring: e.is_recurring,
      notes: e.notes ?? '',
    });
  };

  const saveExpense = async () => {
    if (!editing) return;
    if (!editing.outlet_id) return toast.error('Outlet is required');
    if (!editing.description?.trim()) return toast.error('Description is required');
    if (!editing.amount || Number(editing.amount) <= 0) return toast.error('Amount must be greater than 0');

    setSaving(true);
    try {
      const payload = {
        outlet_id: Number(editing.outlet_id),
        expense_date: editing.expense_date,
        category: editing.category,
        vendor: editing.vendor?.trim() || null,
        description: editing.description.trim(),
        amount: Number(editing.amount),
        payment_method: editing.payment_method,
        reference: editing.reference?.trim() || null,
        receipt_number: editing.receipt_number?.trim() || null,
        is_recurring: !!editing.is_recurring,
        notes: editing.notes?.trim() || null,
      };
      if (editing.id) {
        await api.patch(`/expenses/${editing.id}`, payload);
        toast.success('Expense updated');
      } else {
        await api.post('/expenses', payload);
        toast.success('Expense recorded');
      }
      setEditing(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save expense'));
    } finally { setSaving(false); }
  };

  const requestDelete = (expense: Expense) =>
    setConfirm({
      title: 'Delete this expense?',
      message: `${money(expense.amount)} — ${expense.description}. This cannot be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/expenses/${expense.id}`);
          toast.success('Expense deleted');
          if (viewing?.id === expense.id) setViewing(null);
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestApprove = (expense: Expense) =>
    setConfirm({
      title: 'Approve this expense?',
      message: `${money(expense.amount)} — ${expense.description}`,
      confirmLabel: 'Approve',
      variant: 'success',
      onConfirm: async () => {
        try {
          await api.post(`/expenses/${expense.id}/approve`);
          toast.success('Expense approved');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestReject = (expense: Expense) => {
    const reason = window.prompt('Reason for rejection (required):');
    if (!reason || reason.trim().length < 3) {
      toast.error('A reason is required');
      return;
    }
    setConfirm({
      title: 'Reject this expense?',
      message: `${money(expense.amount)} — ${expense.description}\n\nReason: ${reason}`,
      confirmLabel: 'Reject',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.post(`/expenses/${expense.id}/reject`, { reason: reason.trim() });
          toast.success('Expense rejected');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });
  };

  /* ══════════════════════════════════════════════════════════════════
     BULK ADD
     ══════════════════════════════════════════════════════════════════ */
  const openBulkAdd = () => {
    const defaultCategory = categories[0]?.key ?? 'miscellaneous';
    setBulkCreating({
      outlet_id: outlets[0]?.id ?? '',
      expense_date: todayISO(),
      payment_method: 'cash',
      is_recurring: false,
      rows: [{
        category: defaultCategory,
        vendor: '',
        description: '',
        amount: '',
        reference: '',
      }],
    });
  };

  const addBulkRow = () =>
    setBulkCreating((b) => {
      if (!b) return b;
      const lastCategory = b.rows[b.rows.length - 1]?.category || (categories[0]?.key ?? 'miscellaneous');
      return {
        ...b,
        rows: [...b.rows, {
          category: lastCategory,
          vendor: '',
          description: '',
          amount: '',
          reference: '',
        }],
      };
    });

  const removeBulkRow = (idx: number) =>
    setBulkCreating((b) =>
      b ? { ...b, rows: b.rows.filter((_, i) => i !== idx) } : b
    );

  const updateBulkRow = (idx: number, patch: Partial<BulkRow>) =>
    setBulkCreating((b) =>
      b ? { ...b, rows: b.rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)) } : b
    );

  const duplicateBulkRow = (idx: number) =>
    setBulkCreating((b) => {
      if (!b) return b;
      const src = b.rows[idx];
      const copy = { ...src };
      const rows = [...b.rows];
      rows.splice(idx + 1, 0, copy);
      return { ...b, rows };
    });

  const bulkTotal = useMemo(() => {
    if (!bulkCreating) return 0;
    return bulkCreating.rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  }, [bulkCreating]);

  const saveBulk = async () => {
    if (!bulkCreating) return;
    if (!bulkCreating.outlet_id) return toast.error('Outlet is required');

    const cleaned = bulkCreating.rows
      .map((r) => ({ ...r, description: r.description.trim(), amount: Number(r.amount) || 0 }))
      .filter((r) => r.description.length > 0 || r.amount > 0);

    if (!cleaned.length) return toast.error('Add at least one expense row');

    const missing = cleaned.find((r) => !r.description || !r.amount);
    if (missing) {
      return toast.error('Every row needs a description and a positive amount');
    }

    setSaving(true);
    try {
      const { data } = await api.post('/expenses/bulk-store', {
        outlet_id: Number(bulkCreating.outlet_id),
        expense_date: bulkCreating.expense_date,
        payment_method: bulkCreating.payment_method,
        is_recurring: bulkCreating.is_recurring,
        rows: cleaned.map((r) => ({
          category: r.category,
          vendor: r.vendor?.trim() || null,
          description: r.description,
          amount: r.amount,
          reference: r.reference?.trim() || null,
        })),
      });

      toast.success(data.message || 'Expenses recorded');
      if (data.failed?.length) {
        toast.warning(`${data.failed.length} row(s) skipped`);
      }
      setBulkCreating(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save bulk expenses'));
    } finally { setSaving(false); }
  };

  /* ══════════════════════════════════════════════════════════════════
     LOG RECURRING OCCURRENCE
     ══════════════════════════════════════════════════════════════════ */
  const openLog = (expense: Expense) => {
    const siblings = expenses.filter((x) =>
      x.id === expense.id ||
      x.id === expense.recurring_parent_id ||
      x.recurring_parent_id === expense.id ||
      (expense.recurring_parent_id && x.recurring_parent_id === expense.recurring_parent_id)
    );
    const latest = siblings
      .slice()
      .sort((a, b) => new Date(b.expense_date).getTime() - new Date(a.expense_date).getTime())[0];

    const nextDate = (() => {
      const base = latest ? new Date(latest.expense_date) : new Date();
      base.setMonth(base.getMonth() + 1);
      return base.toISOString().slice(0, 10);
    })();

    setLogging({
      base: expense,
      amount: latest ? latest.amount : expense.amount,
      expense_date: nextDate,
      reference: '',
      receipt_number: '',
      notes: '',
    });
  };

  const saveLog = async () => {
    if (!logging) return;
    if (!logging.amount || Number(logging.amount) <= 0) {
      return toast.error('Amount must be greater than 0');
    }

    setSaving(true);
    try {
      await api.post(`/expenses/${logging.base.id}/log-occurrence`, {
        amount: Number(logging.amount),
        expense_date: logging.expense_date,
        reference: logging.reference?.trim() || null,
        receipt_number: logging.receipt_number?.trim() || null,
        notes: logging.notes?.trim() || null,
      });
      toast.success('Occurrence logged');
      setLogging(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to log occurrence'));
    } finally { setSaving(false); }
  };

  /* Build the actions menu once, reused by table + mobile card */
  const renderActions = (e: Expense) => (close: () => void) => (
    <>
      <MenuItem icon={Eye} label="View details"
        onClick={() => { close(); setViewing(e); }} />
      {e.is_recurring && (
        <MenuItem icon={Repeat} label="Log next occurrence" tone="success"
          onClick={() => { close(); openLog(e); }} />
      )}
      {e.status !== 'approved' && (
        <MenuItem icon={Pencil} label="Edit"
          onClick={() => { close(); openEdit(e); }} />
      )}
      {e.status === 'pending' && (
        <>
          <MenuSeparator />
          <MenuItem icon={CheckCircle2} label="Approve" tone="success"
            onClick={() => { close(); requestApprove(e); }} />
          <MenuItem icon={XCircle} label="Reject" tone="danger"
            onClick={() => { close(); requestReject(e); }} />
        </>
      )}
      <MenuSeparator />
      <MenuItem icon={Trash2} label="Delete" tone="danger"
        onClick={() => { close(); requestDelete(e); }} />
    </>
  );

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Expenses"
        subtitle="Track all outlet spending — food, salaries, utilities & more"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button className="btn-outline" onClick={openBulkAdd} disabled={!outlets.length}>
              <ListPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Bulk Add</span>
              <span className="sm:hidden">Bulk</span>
            </button>
            <button className="btn-accent" onClick={openNew} disabled={!outlets.length}>
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Expense</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        }
      />

      {/* Stat strip — 2 columns on phone, 4 on xl */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 mb-4">
        <StatCard label="Total Expenses" value={money(stats?.total ?? 0)} icon={TrendingDown} tone="rose"
          sub="Approved (all time)" compact />
        <StatCard label="This Month" value={money(stats?.this_month ?? 0)} icon={Calendar} tone="sky"
          sub="Approved this month" compact />
        <StatCard label="Pending" value={money(stats?.pending ?? 0)} icon={Clock}
          tone={(stats?.pending ?? 0) > 0 ? 'amber' : 'emerald'}
          sub={(stats?.pending ?? 0) > 0 ? 'Needs review' : 'Nothing pending'} compact />
        <StatCard label="Recurring" value={num(expenses.filter((e) => e.is_recurring).length)} icon={Repeat}
          tone="emerald" sub="Tracked over time" compact />
      </div>

      {/* Breakdown strip */}
      {stats && (stats.by_category.length > 0 || stats.by_outlet.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2 mb-4">
          {stats.by_category.length > 0 && (
            <div className="card !p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="grid h-6 w-6 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                  <Tag className="h-3.5 w-3.5" />
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Top Categories
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-sky-200 to-transparent" />
              </div>
              <div className="space-y-2">
                {stats.by_category.map((c) => {
                  const max = Math.max(...stats.by_category.map((x) => x.total), 1);
                  const pct = (c.total / max) * 100;
                  return (
                    <div key={c.category}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold text-slate-700 truncate">{c.label}</span>
                        <span className="font-bold text-slate-800 whitespace-nowrap ml-2 tabular-nums">{money(c.total)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {stats.by_outlet.length > 0 && (
            <div className="card !p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="grid h-6 w-6 place-items-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <Building2 className="h-3.5 w-3.5" />
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  By Outlet
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-emerald-200 to-transparent" />
              </div>
              <div className="space-y-2">
                {stats.by_outlet.map((o) => {
                  const max = Math.max(...stats.by_outlet.map((x) => x.total), 1);
                  const pct = (o.total / max) * 100;
                  return (
                    <div key={o.outlet_id}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold text-slate-700 truncate">{o.outlet_name ?? '—'}</span>
                        <span className="font-bold text-slate-800 whitespace-nowrap ml-2 tabular-nums">{money(o.total)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter bar */}
      <div className="card mb-4 !p-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input className="input pl-10 pr-10"
              placeholder="Search description, vendor…"
              value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100">
                <X className="h-3.5 w-3.5 text-slate-500" />
              </button>
            )}
          </div>

          <button
            onClick={() => setRecurringOnly((v) => !v)}
            className={`btn-outline shrink-0 ${recurringOnly ? '!border-emerald-400 !text-emerald-700 !bg-emerald-50' : ''}`}
            title="Show recurring expenses only"
          >
            <Repeat className="h-4 w-4" />
            <span className="hidden sm:inline">Recurring</span>
          </button>

          <button onClick={() => setShowFilters((v) => !v)}
            className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}>
            <Filter className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
            {hasActiveFilter && <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />}
          </button>

          {hasActiveFilter && (
            <button onClick={clearFilters} className="btn-outline btn-sm shrink-0">
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </div>

        {showFilters && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-slate-100 pt-3">
            <div>
              <label className="label">Outlet</label>
              <select className="input" value={outletFilter}
                onChange={(e) => setOutletFilter(e.target.value === 'all' ? 'all' : +e.target.value)}>
                <option value="all">All outlets</option>
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}{o.campus ? ` · ${o.campus}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Category</label>
              <select className="input" value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">All categories</option>
                {categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Status</label>
              <select className="input" value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}>
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <div>
              <label className="label">Date range</label>
              <div className="flex items-center gap-2">
                <input type="date" className="input" value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)} />
                <span className="text-slate-400 text-xs">→</span>
                <input type="date" className="input" value={toDate}
                  onChange={(e) => setToDate(e.target.value)} />
              </div>
            </div>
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
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Date</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Description</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Outlet</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Category</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Amount</th>
                <th className="w-12"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr
                  key={e.id}
                  onClick={() => setViewing(e)}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 transition cursor-pointer"
                >
                  <td className="px-4 py-2.5 text-[12px] text-slate-700 whitespace-nowrap">
                    {fmtDate(e.expense_date)}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-[13px] font-semibold text-slate-800 truncate max-w-md">
                        {e.description}
                      </div>
                      {e.is_recurring && (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                          <Repeat className="h-2.5 w-2.5" /> Recurring
                        </span>
                      )}
                      {e.recurring_parent_id && (
                        <span className="shrink-0 inline-flex items-center rounded-full bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                          Occurrence
                        </span>
                      )}
                    </div>
                    {e.vendor && (
                      <div className="text-[11px] text-slate-500 truncate">To: {e.vendor}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[12px] text-slate-700">
                    {e.outlet?.name ?? '—'}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {e.category_label}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={e.status} />
                  </td>
                  <td className="px-3 py-2.5 text-right text-[13px] font-bold text-slate-800 whitespace-nowrap tabular-nums">
                    {money(e.amount)}
                  </td>
                  <td className="px-2 py-2.5 text-right" onClick={(ev) => ev.stopPropagation()}>
                    <KebabMenu estimatedHeight={300}>
                      {renderActions(e)}
                    </KebabMenu>
                  </td>
                </tr>
              ))}
              {!filtered.length && !loading && (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-400">
                    <Receipt className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    {expenses.length
                      ? 'No expenses match the filters.'
                      : 'No expenses yet — click "New Expense" or "Bulk Add" to record some.'}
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
        {filtered.map((e) => (
          <div key={e.id} className="card !p-0 overflow-hidden">
            {/* Header — tap to view */}
            <button
              onClick={() => setViewing(e)}
              className="w-full text-left p-3.5 active:bg-slate-50 transition"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold text-slate-900 leading-snug">
                    {e.description}
                  </div>
                  {e.vendor && (
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      To: {e.vendor}
                    </div>
                  )}
                </div>
                <StatusBadge status={e.status} />
              </div>

              {/* Chips */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {e.is_recurring && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                    <Repeat className="h-2.5 w-2.5" /> Recurring
                  </span>
                )}
                {e.recurring_parent_id && (
                  <span className="inline-flex items-center rounded-full bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                    Occurrence
                  </span>
                )}
                <span className="inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700">
                  {e.category_label}
                </span>
              </div>
            </button>

            {/* Amount + meta strip */}
            <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
              <div className="px-3 py-2.5">
                <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                  Date
                </div>
                <div className="text-[12px] font-semibold text-slate-700 mt-0.5">
                  {fmtDate(e.expense_date)}
                </div>
              </div>
              <div className="px-3 py-2.5 text-right">
                <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                  Amount
                </div>
                <div className="text-[14px] font-bold text-slate-900 mt-0.5 tabular-nums">
                  {money(e.amount)}
                </div>
              </div>
            </div>

            {/* Action row */}
            <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
              <button
                onClick={() => setViewing(e)}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
              >
                <Eye className="h-3.5 w-3.5" /> View
              </button>

              {e.is_recurring && (
                <button
                  onClick={() => openLog(e)}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-600 active:bg-emerald-700 transition"
                >
                  <Repeat className="h-3.5 w-3.5" /> Log
                </button>
              )}

              {e.status === 'pending' && (
                <button
                  onClick={() => requestApprove(e)}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-sky-600 active:bg-sky-700 transition"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
              )}

              <KebabMenu estimatedHeight={300}>
                {renderActions(e)}
              </KebabMenu>
            </div>
          </div>
        ))}

        {!filtered.length && !loading && (
          <div className="card py-14 text-center text-slate-400">
            <Receipt className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <div className="text-[12px] font-semibold text-slate-600">
              {expenses.length
                ? 'No expenses match the filters.'
                : 'No expenses yet.'}
            </div>
            {!expenses.length && (
              <button onClick={openNew} className="btn-primary mt-4 inline-flex">
                <Plus className="h-4 w-4" /> Record first expense
              </button>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         BULK ADD MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!bulkCreating}
        onClose={() => setBulkCreating(null)}
        title="Bulk Add Expenses"
        maxWidth="max-w-4xl"
      >
        {bulkCreating && (() => {
          const rowCount = bulkCreating.rows.length;
          return (
            <div className="space-y-4">

              {/* Shared fields */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5" />
                  Shared across all rows
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="label">Outlet <span className="text-red-500">*</span></label>
                    <select className="input" value={bulkCreating.outlet_id}
                      onChange={(e) => setBulkCreating({ ...bulkCreating, outlet_id: e.target.value ? Number(e.target.value) : '' })}>
                      <option value="">— Select —</option>
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}{o.campus ? ` · ${o.campus}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">Expense Date <span className="text-red-500">*</span></label>
                    <input type="date" className="input" value={bulkCreating.expense_date}
                      onChange={(e) => setBulkCreating({ ...bulkCreating, expense_date: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Payment Method</label>
                    <select className="input" value={bulkCreating.payment_method}
                      onChange={(e) => setBulkCreating({ ...bulkCreating, payment_method: e.target.value })}>
                      <option value="cash">Cash</option>
                      <option value="mobile_money">Mobile Money</option>
                      <option value="bank">Bank Transfer</option>
                      <option value="voucher">Voucher</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={bulkCreating.is_recurring}
                    onChange={(e) => setBulkCreating({ ...bulkCreating, is_recurring: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 shrink-0" />
                  <span className="text-[12px] font-semibold text-slate-700">
                    Mark these as <span className="text-emerald-700">recurring</span> (they can be logged again with an adjusted amount)
                  </span>
                </label>
              </div>

              {/* Rows */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-100">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Expense Rows ({rowCount})
                  </span>
                  <span className="text-[10px] text-slate-500 hidden sm:inline">
                    Fill each row with a separate expense
                  </span>
                </div>

                <div className="divide-y divide-slate-100 max-h-[440px] overflow-y-auto">
                  {bulkCreating.rows.map((row, idx) => (
                    <div key={idx} className="p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          Row {idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => duplicateBulkRow(idx)}
                            title="Duplicate this row"
                            className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => removeBulkRow(idx)}
                            disabled={rowCount === 1}
                            title={rowCount === 1 ? 'At least one row required' : 'Remove row'}
                            className="grid h-7 w-7 place-items-center rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Description + Amount first — most important */}
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        <div className="col-span-2">
                          <label className="text-[10px] font-semibold text-slate-500 mb-1 block">
                            Description <span className="text-red-500">*</span>
                          </label>
                          <input
                            className="input"
                            placeholder="What was this for?"
                            value={row.description}
                            onChange={(e) => updateBulkRow(idx, { description: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-slate-500 mb-1 block">
                            Amount <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            inputMode="decimal"
                            className="input text-right tabular-nums"
                            placeholder="0"
                            value={row.amount}
                            onChange={(e) => updateBulkRow(idx, { amount: e.target.value === '' ? '' : Number(e.target.value) })}
                          />
                        </div>
                      </div>

                      {/* Category + Vendor */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-semibold text-slate-500 mb-1 block">Category</label>
                          <select
                            className="input"
                            value={row.category}
                            onChange={(e) => updateBulkRow(idx, { category: e.target.value })}
                          >
                            {categories.map((c) => (
                              <option key={c.key} value={c.key}>{c.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-slate-500 mb-1 block">Vendor</label>
                          <input
                            className="input"
                            placeholder="Paid to…"
                            value={row.vendor}
                            onChange={(e) => updateBulkRow(idx, { vendor: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                  <button
                    onClick={addBulkRow}
                    className="w-full flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-sky-300 px-3 py-2 text-[12px] font-semibold text-sky-700 hover:bg-sky-50 transition"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add another row
                  </button>
                </div>
              </div>

              {/* Total */}
              <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-100 px-4 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Total ({rowCount} row{rowCount === 1 ? '' : 's'})
                </div>
                <div className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  {money(bulkTotal)}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
                <button onClick={() => setBulkCreating(null)} className="btn-outline w-full sm:w-auto">
                  Cancel
                </button>
                <button onClick={saveBulk} disabled={saving} className="btn-primary w-full sm:w-auto">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListPlus className="h-4 w-4" />}
                  Save {rowCount} Expense{rowCount === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         LOG RECURRING OCCURRENCE MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!logging}
        onClose={() => setLogging(null)}
        title={logging ? `Log Occurrence · ${logging.base.description}` : ''}
        maxWidth="max-w-lg"
      >
        {logging && (() => {
          const same = expenses.filter((x) =>
            x.id === logging.base.id ||
            x.id === logging.base.recurring_parent_id ||
            x.recurring_parent_id === logging.base.id ||
            (logging.base.recurring_parent_id && x.recurring_parent_id === logging.base.recurring_parent_id)
          );
          const loggedCount = same.length;
          const baseAmt = Number(logging.base.amount);
          const newAmt = Number(logging.amount) || 0;
          const delta = newAmt - baseAmt;

          return (
            <div className="space-y-4">

              <div className="rounded-xl bg-gradient-to-br from-emerald-50 via-white to-sky-50 border border-emerald-100 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Repeat className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div className="text-[13px] font-bold text-slate-800 truncate">
                        {logging.base.description}
                      </div>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600 flex items-center gap-3 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3 w-3 text-slate-400" />
                        {logging.base.outlet?.name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3 w-3 text-slate-400" />
                        {logging.base.category_label}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    {loggedCount} logged
                  </span>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="label">New Amount <span className="text-red-500">*</span></label>
                  <input type="number" min={0} className="input tabular-nums"
                    value={logging.amount}
                    onChange={(e) => setLogging({ ...logging, amount: e.target.value === '' ? '' : Number(e.target.value) })} />
                  <div className="mt-1.5 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500">
                      Base: <strong className="text-slate-700">{money(baseAmt)}</strong>
                    </span>
                    {delta !== 0 && (
                      <span className={`font-bold ${delta > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {delta > 0 ? '↑' : '↓'} {money(Math.abs(delta))}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <label className="label">Expense Date <span className="text-red-500">*</span></label>
                  <input type="date" className="input"
                    value={logging.expense_date}
                    onChange={(e) => setLogging({ ...logging, expense_date: e.target.value })} />
                  <div className="mt-1.5 text-[10px] text-slate-500">
                    Defaults to next month from the last occurrence.
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="label">Reference (optional)</label>
                  <input className="input" placeholder="e.g. TXN-12345"
                    value={logging.reference}
                    onChange={(e) => setLogging({ ...logging, reference: e.target.value })} />
                </div>
                <div>
                  <label className="label">Receipt # (optional)</label>
                  <input className="input" placeholder="e.g. RC-00042"
                    value={logging.receipt_number}
                    onChange={(e) => setLogging({ ...logging, receipt_number: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="label">Notes (optional)</label>
                <input className="input" placeholder="Any remarks…"
                  value={logging.notes}
                  onChange={(e) => setLogging({ ...logging, notes: e.target.value })} />
              </div>

              <div className="rounded-xl bg-sky-50 border border-sky-100 p-3 flex items-start gap-2.5">
                <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
                  <Wallet className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed pt-0.5">
                  Creates a new expense entry linked to the same recurring series. Adjust the amount
                  if the cost has changed this month.
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
                <button onClick={() => setLogging(null)} className="btn-outline w-full sm:w-auto">
                  Cancel
                </button>
                <button onClick={saveLog} disabled={saving} className="btn-primary w-full sm:w-auto">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Repeat className="h-4 w-4" />}
                  Log Occurrence
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CREATE / EDIT MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal open={!!editing} onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Expense' : 'Record Expense'} maxWidth="max-w-2xl">
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Outlet <span className="text-red-500">*</span></label>
                <select className="input" value={editing.outlet_id}
                  onChange={(e) => setEditing({ ...editing, outlet_id: e.target.value })}>
                  <option value="">— Select an outlet —</option>
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}{o.campus ? ` · ${o.campus}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Expense Date <span className="text-red-500">*</span></label>
                <input type="date" className="input"
                  value={editing.expense_date}
                  onChange={(e) => setEditing({ ...editing, expense_date: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Category <span className="text-red-500">*</span></label>
                <select className="input" value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                  {categories.map((c) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Vendor / Paid To</label>
                <input className="input" placeholder="e.g. Zomba Fresh Produce"
                  value={editing.vendor}
                  onChange={(e) => setEditing({ ...editing, vendor: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="label">Description <span className="text-red-500">*</span></label>
              <input className="input" placeholder="What was this expense for?"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Amount <span className="text-red-500">*</span></label>
                <input type="number" min={0} inputMode="decimal" className="input tabular-nums"
                  value={editing.amount}
                  onChange={(e) => setEditing({ ...editing, amount: e.target.value })} />
              </div>
              <div>
                <label className="label">Payment Method</label>
                <select className="input" value={editing.payment_method}
                  onChange={(e) => setEditing({ ...editing, payment_method: e.target.value })}>
                  <option value="cash">Cash</option>
                  <option value="mobile_money">Mobile Money</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="voucher">Voucher</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Reference (optional)</label>
                <input className="input" placeholder="e.g. TXN-12345"
                  value={editing.reference}
                  onChange={(e) => setEditing({ ...editing, reference: e.target.value })} />
              </div>
              <div>
                <label className="label">Receipt Number (optional)</label>
                <input className="input" placeholder="e.g. RC-00042"
                  value={editing.receipt_number}
                  onChange={(e) => setEditing({ ...editing, receipt_number: e.target.value })} />
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border-2 border-dashed border-emerald-200 bg-emerald-50/50 p-3 cursor-pointer hover:bg-emerald-50 transition">
              <input type="checkbox" checked={!!editing.is_recurring}
                onChange={(e) => setEditing({ ...editing, is_recurring: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 shrink-0" />
              <div>
                <div className="text-[12px] font-bold text-slate-800 flex items-center gap-1.5">
                  <Repeat className="h-3.5 w-3.5 text-emerald-600" />
                  Recurring monthly expense
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Mark this if it repeats — e.g. rent, salaries, subscriptions. You'll be able to
                  log future occurrences with adjusted amounts in one click.
                </div>
              </div>
            </label>

            <div>
              <label className="label">Notes (optional)</label>
              <input className="input" placeholder="Any remarks…"
                value={editing.notes}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditing(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={saveExpense} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editing.id ? 'Save Changes' : 'Record Expense'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         DETAIL MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal open={!!viewing} onClose={() => setViewing(null)}
        title={viewing ? `Expense · ${money(viewing.amount)}` : ''} maxWidth="max-w-2xl">
        {viewing && (
          <div className="space-y-5">
            <div className="rounded-xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 border border-sky-100 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] sm:text-[15px] font-bold text-slate-900">
                    {viewing.description}
                  </div>
                  <div className="text-[11px] sm:text-[12px] text-slate-600 mt-1 flex items-center gap-2 sm:gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3 w-3 text-slate-400" /> {viewing.outlet?.name ?? '—'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-400" /> {fmtDate(viewing.expense_date)}
                    </span>
                    {viewing.is_recurring && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        <Repeat className="h-3 w-3" /> Recurring
                      </span>
                    )}
                  </div>
                </div>
                <StatusBadge status={viewing.status} large />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  Amount
                </div>
                <div className="text-[13px] sm:text-[15px] font-bold text-slate-900 mt-1 tabular-nums">
                  {money(viewing.amount)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  Method
                </div>
                <div className="text-[12px] sm:text-[13px] font-bold text-slate-900 mt-1 truncate">
                  {PAYMENT_LABELS[viewing.payment_method] ?? viewing.payment_method}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  Category
                </div>
                <div className="text-[12px] sm:text-[13px] font-bold text-slate-900 mt-1 truncate">
                  {viewing.category_label}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
              <DetailRow label="Vendor / Paid To" value={viewing.vendor || '—'} />
              <DetailRow label="Reference" value={viewing.reference || '—'} mono />
              <DetailRow label="Receipt #" value={viewing.receipt_number || '—'} mono />
              <DetailRow label="Recorded By" value={viewing.recorder?.full_name || '—'} />
              <DetailRow label="Recorded At" value={fmtDate(viewing.created_at?.slice(0, 10))} />
              {viewing.is_recurring && (
                <DetailRow
                  label="Recurring"
                  value={
                    viewing.recurring_parent_id
                      ? `Occurrence in a series`
                      : `${viewing.occurrences_count} occurrence${viewing.occurrences_count === 1 ? '' : 's'} logged`
                  }
                />
              )}
              {viewing.status === 'approved' && viewing.approver && (
                <DetailRow
                  label="Approved By"
                  value={`${viewing.approver.full_name} · ${viewing.approved_at ? fmtDate(viewing.approved_at.slice(0, 10)) : ''}`}
                />
              )}
              {viewing.status === 'rejected' && (
                <DetailRow
                  label="Rejection Reason"
                  value={viewing.rejection_reason || '—'}
                  tone="danger"
                />
              )}
              {viewing.notes && <DetailRow label="Notes" value={viewing.notes} />}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 pt-4 border-t border-slate-100">
              <div className="flex gap-2 flex-wrap">
                {viewing.is_recurring && (
                  <button
                    onClick={() => { openLog(viewing); setViewing(null); }}
                    className="btn-success flex-1 sm:flex-initial"
                  >
                    <Repeat className="h-4 w-4" /> Log Occurrence
                  </button>
                )}
                {viewing.status === 'pending' && (
                  <>
                    <button
                      onClick={() => requestApprove(viewing)}
                      className="btn-success flex-1 sm:flex-initial"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </button>
                    <button
                      onClick={() => requestReject(viewing)}
                      className="btn-danger flex-1 sm:flex-initial"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                  </>
                )}
              </div>
              <div className="flex gap-2 sm:justify-end">
                <button onClick={() => setViewing(null)} className="btn-outline flex-1 sm:flex-initial">
                  Close
                </button>
                {viewing.status !== 'approved' && (
                  <button
                    onClick={() => { openEdit(viewing); setViewing(null); }}
                    className="btn-primary flex-1 sm:flex-initial"
                  >
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CONFIRM MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal open={!!confirm} onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.title ?? ''} maxWidth="max-w-md">
        {confirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                confirm.variant === 'danger'  ? 'bg-red-50 text-red-600 ring-red-100'
                : confirm.variant === 'success' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                : confirm.variant === 'warning' ? 'bg-amber-50 text-amber-600 ring-amber-100'
                : 'bg-sky-50 text-sky-600 ring-sky-100'
              }`}>
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1 whitespace-pre-line">{confirm.message}</p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setConfirm(null)} disabled={confirmBusy} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={runConfirm} disabled={confirmBusy}
                className={`w-full sm:w-auto ${
                  confirm.variant === 'danger' ? 'btn-danger'
                  : confirm.variant === 'success' ? 'btn-success'
                  : confirm.variant === 'warning' ? 'btn-warning'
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
  rose:    { bg: 'bg-rose-50',    text: 'text-rose-600',    ring: 'ring-rose-100',    gradient: 'from-rose-500 to-rose-400' },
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
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">
            {label}
          </div>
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

function StatusBadge({ status, large = false }: { status: string; large?: boolean }) {
  const map: Record<string, { cls: string; label: string; icon: React.ElementType }> = {
    pending:  { cls: 'bg-amber-50 text-amber-700 ring-amber-200',     label: 'Pending',  icon: Clock },
    approved: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', label: 'Approved', icon: CheckCircle2 },
    rejected: { cls: 'bg-red-50 text-red-700 ring-red-200',           label: 'Rejected', icon: XCircle },
  };
  const cfg = map[status] ?? map.pending;
  const Icon = cfg.icon;
  const size = large ? 'px-3 py-1 text-[11px]' : 'px-2 py-0.5 text-[10px]';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full ring-1 font-bold uppercase tracking-wider shrink-0 ${size} ${cfg.cls}`}>
      <Icon className={large ? 'h-3 w-3' : 'h-2.5 w-2.5'} /> {cfg.label}
    </span>
  );
}

function DetailRow({ label, value, tone, mono = false }: {
  label: string; value: string; tone?: 'danger'; mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5">
      <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 shrink-0">
        {label}
      </span>
      <span className={`text-[12px] text-right truncate ${
        tone === 'danger' ? 'text-red-600 font-semibold'
        : mono ? 'font-mono text-slate-700'
        : 'text-slate-800'
      }`}>
        {value}
      </span>
    </div>
  );
}

function KebabMenu({ children, estimatedHeight = 300 }: {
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