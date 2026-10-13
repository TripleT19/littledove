'use client';

import {
  useEffect, useState, useCallback, useMemo, useRef, useLayoutEffect,
} from 'react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { ResponsiveTabs } from '@/components/ResponsiveTabs';
import { getUser, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Search, Plus, Trash2, Users,
  Coffee, UtensilsCrossed, Wallet, TrendingUp,
  Filter, X, CheckCircle2, XCircle, Clock, HelpCircle,
  AlertTriangle, BadgeCheck, Receipt, Ban, MoreVertical,
  RotateCcw, Save, DollarSign, Settings, Store,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
interface PlanMeta {
  key: 'breakfast' | 'half_meal' | 'full_meal';
  label: string;
  description: string;
  meals_per_day: number;
  monthly_rate: number | null;
  available: boolean;
}

interface CafeWithPlans {
  id: number;
  name: string;
  campus: string | null;
  plans: PlanMeta[];
}

interface Subscription {
  id: number;
  plan_name: string;
  meal_type: string;
  months: number;
  monthly_rate: number;
  start_date: string;
  end_date: string;
  amount_paid: number;
  payment_method: string;
  payment_reference: string | null;
  notes: string | null;
  status: 'active' | 'cancelled' | 'expired';
  days_remaining: number;
  created_at: string;
  user: { id: number; full_name: string; email: string | null; username: string | null } | null;
  outlet: { id: number; name: string; campus: string | null } | null;
  recorder: { id: number; full_name: string } | null;
}

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary';
  onConfirm: () => Promise<void> | void;
}

type Tab = 'subscriptions' | 'pricing';
type StatusFilter = 'all' | 'active' | 'expired' | 'cancelled';

const PAYMENT_LABELS: Record<string, string> = {
  cash:         'Cash',
  mobile_money: 'Mobile Money',
  bank:         'Bank Transfer',
  voucher:      'Voucher',
};

const PLAN_CATALOG: Omit<PlanMeta, 'monthly_rate' | 'available'>[] = [
  { key: 'breakfast', label: 'Breakfast (once a day)',  description: 'Morning meal only — served once daily.', meals_per_day: 1 },
  { key: 'half_meal', label: 'Half Meal (once a day)',  description: 'One main meal per day — lunch or supper.', meals_per_day: 1 },
  { key: 'full_meal', label: 'Full Meal (twice a day)', description: 'Two meals per day — lunch and supper.', meals_per_day: 2 },
];

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function SubscriptionsPage() {
  const [me, setMe] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>('subscriptions');

  const [subs, setSubs] = useState<Subscription[]>([]);
  const [cafes, setCafes] = useState<CafeWithPlans[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  /* Filters */
  const [search, setSearch] = useState('');
  const [outletFilter, setOutletFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showFilters, setShowFilters] = useState(false);

  /* Modals */
  const [creating, setCreating] = useState<any | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  /* Pricing editor */
  const [editingPrices, setEditingPrices] = useState<CafeWithPlans | null>(null);
  const [priceSaving, setPriceSaving] = useState(false);
  const [pickingCafe, setPickingCafe] = useState(false);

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
      const [subsRes, outletsRes, pricesRes] = await Promise.all([
        api.get('/subscriptions').catch(() => ({ data: [] })),
        api.get('/outlets').catch(() => ({ data: [] })),
        api.get('/subscription-prices').catch(() => ({ data: { cafes: [] } })),
      ]);

      const rawSubs = Array.isArray(subsRes.data)
        ? subsRes.data
        : (subsRes.data?.data ?? []);
      setSubs(rawSubs.map((s: any) => ({
        ...s,
        id: Number(s.id),
        amount_paid: Number(s.amount_paid),
        monthly_rate: Number(s.monthly_rate),
        months: Number(s.months),
      })));

      const rawOutlets = Array.isArray(outletsRes.data)
        ? outletsRes.data
        : (outletsRes.data?.data ?? []);
      const cafeOutlets = rawOutlets.filter((o: any) => o.type === 'cafe');

      const rawPriceCafes = pricesRes.data?.cafes
        ?? pricesRes.data?.data?.cafes
        ?? [];
      const pricesByOutlet: Record<number, Record<string, { monthly_rate: number | null; available: boolean }>> = {};
      rawPriceCafes.forEach((c: any) => {
        const oid = Number(c.outlet_id ?? c.id);
        if (!oid) return;
        pricesByOutlet[oid] = {};
        (c.plans ?? []).forEach((p: any) => {
          pricesByOutlet[oid][p.meal_type] = {
            monthly_rate: p.monthly_rate != null ? Number(p.monthly_rate) : null,
            available: !!p.configured && p.monthly_rate != null,
          };
        });
      });

      const mergedCafes: CafeWithPlans[] = cafeOutlets.map((o: any) => {
        const oid = Number(o.id);
        const prices = pricesByOutlet[oid] ?? {};

        return {
          id: oid,
          name: o.name,
          campus: o.campus ?? null,
          plans: PLAN_CATALOG.map((meta) => {
            const priceRow = prices[meta.key];
            return {
              ...meta,
              monthly_rate: priceRow?.monthly_rate ?? null,
              available: priceRow?.available ?? false,
            };
          }),
        };
      });

      setCafes(mergedCafes);
    } catch {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadStudents = useCallback(async () => {
    try {
      const { data } = await api.get('/users');
      const raw = Array.isArray(data) ? data : (data?.data ?? []);
      setStudents(raw.filter((u: any) => u.role === 'customer'));
    } catch {
      setStudents([]);
    }
  }, []);

  /* ══════════════════════════════════════════════════════════════════
     HELPERS
     ══════════════════════════════════════════════════════════════════ */
  const money = fmtMoney;
  const num = fmtNum;

  const isStaff = ['admin', 'coo', 'manager'].includes(me?.role ?? '');
  const isStudent = me?.role === 'customer';

  const hasPricing = useMemo(
    () => cafes.some((c) => c.plans.some((p) => p.available)),
    [cafes]
  );

  const filtered = useMemo(() => {
    let result = [...subs];

    if (outletFilter !== 'all') {
      result = result.filter((s) => Number(s.outlet?.id) === Number(outletFilter));
    }
    if (statusFilter !== 'all') {
      result = result.filter((s) => s.status === statusFilter);
    }

    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (s) =>
          (s.user?.full_name || '').toLowerCase().includes(q) ||
          (s.user?.email || '').toLowerCase().includes(q) ||
          (s.user?.username || '').toLowerCase().includes(q) ||
          (s.outlet?.name || '').toLowerCase().includes(q)
      );
    }

    return result.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [subs, outletFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const active = subs.filter((s) => s.status === 'active');
    const expiring = active.filter((s) => s.days_remaining <= 7);
    const revenue = subs.reduce((sum, s) => sum + Number(s.amount_paid), 0);
    const monthly = active.reduce((sum, s) => sum + Number(s.monthly_rate), 0);
    return { total: subs.length, active: active.length, expiring: expiring.length, revenue, monthly };
  }, [subs]);

  const hasActiveFilter = search || outletFilter !== 'all' || statusFilter !== 'all';

  const clearAllFilters = () => {
    setSearch('');
    setOutletFilter('all');
    setStatusFilter('all');
  };

  /* ══════════════════════════════════════════════════════════════════
     CONFIRM
     ══════════════════════════════════════════════════════════════════ */
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      await confirm.onConfirm();
      setConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     PRICING ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const openPriceEditor = (cafe: CafeWithPlans) => {
    setPickingCafe(false);
    setEditingPrices(JSON.parse(JSON.stringify(cafe)));
  };

  const savePrices = async () => {
    if (!editingPrices) return;
    setPriceSaving(true);
    try {
      await api.post('/subscription-prices', {
        outlet_id: editingPrices.id,
        plans: editingPrices.plans.map((p) => ({
          meal_type: p.key,
          monthly_rate: Number(p.monthly_rate) || 0,
          is_active: p.available,
        })),
      });
      toast.success('Pricing saved');
      setEditingPrices(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save pricing'));
    } finally {
      setPriceSaving(false);
    }
  };

  const updatePlanPrice = (idx: number, patch: Partial<PlanMeta>) => {
    setEditingPrices((c) => {
      if (!c) return c;
      return {
        ...c,
        plans: c.plans.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
      };
    });
  };

  /* ══════════════════════════════════════════════════════════════════
     SUBSCRIPTION ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const saveNew = async () => {
    if (!creating) return;
    if (!creating.user_id) return toast.error('Pick a subscriber');
    if (!creating.outlet_id) return toast.error('Pick a café');
    if (!creating.meal_type) return toast.error('Pick a meal plan');
    if (!creating.months || creating.months < 1) return toast.error('Months must be at least 1');

    const monthlyRate = Number(creating.monthly_rate) || 0;
    if (monthlyRate <= 0) {
      return toast.error('This plan has no price set. Configure pricing for this café first.');
    }

    setSaving(true);
    try {
      await api.post('/subscriptions', {
        user_id:           Number(creating.user_id),
        outlet_id:         Number(creating.outlet_id),
        meal_type:         creating.meal_type,
        months:            Number(creating.months),
        start_date:        creating.start_date,
        monthly_rate:      monthlyRate,
        amount_paid:       Number(creating.amount_paid),
        payment_method:    creating.payment_method,
        payment_reference: creating.payment_reference || null,
        notes:             creating.notes || null,
      });

      toast.success('Subscription created');
      setCreating(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to create subscription'));
    } finally {
      setSaving(false);
    }
  };

  const requestCancel = (s: Subscription) =>
    setConfirm({
      title: `Cancel ${s.user?.full_name}'s subscription?`,
      message: 'The subscriber will lose access to meals at the café.',
      confirmLabel: 'Cancel subscription',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.patch(`/subscriptions/${s.id}/status`, { status: 'cancelled' });
          toast.success('Subscription cancelled');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestReactivate = (s: Subscription) =>
    setConfirm({
      title: `Reactivate ${s.user?.full_name}'s subscription?`,
      message: 'This restores the plan and grants meal access again.',
      confirmLabel: 'Reactivate',
      variant: 'success',
      onConfirm: async () => {
        try {
          await api.patch(`/subscriptions/${s.id}/status`, { status: 'active' });
          toast.success('Subscription reactivated');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestDelete = (s: Subscription) =>
    setConfirm({
      title: 'Delete this subscription record?',
      message: 'This permanently removes the record from the system.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/subscriptions/${s.id}`);
          toast.success('Record deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const openCreateModal = () => {
    if (!hasPricing) {
      toast.error('Set up pricing for at least one café before creating subscriptions.');
      setTab('pricing');
      return;
    }
    loadStudents();

    const cafeWithPlans = cafes.find((c) => c.plans.some((p) => p.available));
    const firstPlan = cafeWithPlans?.plans.find((p) => p.available);
    if (!cafeWithPlans || !firstPlan) {
      toast.error('No café has pricing configured yet.');
      return;
    }

    setCreating({
      user_id: '',
      outlet_id: cafeWithPlans.id,
      meal_type: firstPlan.key,
      months: 1,
      start_date: new Date().toISOString().slice(0, 10),
      monthly_rate: firstPlan.monthly_rate ?? 0,
      amount_paid: firstPlan.monthly_rate ?? 0,
      payment_method: 'cash',
      payment_reference: '',
      notes: '',
    });
  };

  /* Auto-recompute rate + total when café / plan / months change */
  useEffect(() => {
    if (!creating) return;
    const cafe = cafes.find((c) => c.id === Number(creating.outlet_id));
    if (!cafe) return;
    const plan = cafe.plans.find((p) => p.key === creating.meal_type);
    if (!plan) return;

    const newRate = plan.monthly_rate ?? 0;
    const total = newRate * (Number(creating.months) || 1);

    setCreating((c: any) => ({
      ...c,
      monthly_rate: newRate,
      amount_paid: total,
    }));
  }, [creating?.outlet_id, creating?.meal_type, creating?.months]); // eslint-disable-line

  const statusMeta = (s: string) => {
    switch (s) {
      case 'active':    return { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', icon: CheckCircle2, label: 'Active' };
      case 'cancelled': return { cls: 'bg-red-50 text-red-700 ring-red-200',             icon: XCircle,      label: 'Cancelled' };
      case 'expired':   return { cls: 'bg-slate-100 text-slate-600 ring-slate-200',      icon: Clock,        label: 'Expired' };
      default:          return { cls: 'bg-slate-100 text-slate-600 ring-slate-200',      icon: HelpCircle,   label: s };
    }
  };

  /* Build kebab menu content once */
  const renderSubActions = (s: Subscription) => (close: () => void) => (
    <>
      {s.status === 'active' && (
        <MenuItem icon={Ban} label="Cancel subscription" tone="danger"
          onClick={() => { close(); requestCancel(s); }} />
      )}
      {s.status === 'cancelled' && (
        <MenuItem icon={RotateCcw} label="Reactivate" tone="success"
          onClick={() => { close(); requestReactivate(s); }} />
      )}
      <MenuSeparator />
      <MenuItem icon={Trash2} label="Delete record" tone="danger"
        onClick={() => { close(); requestDelete(s); }} />
    </>
  );

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Meal Subscriptions"
        subtitle={
          isStudent
            ? 'Your meal plan records and payment history'
            : 'Manage student meal plans, cafés, and pricing'
        }
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {isStaff && tab === 'subscriptions' && (
              <button className="btn-accent" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Subscription</span>
                <span className="sm:hidden">New</span>
              </button>
            )}
            {isStaff && tab === 'pricing' && (
              <button
                className="btn-accent"
                onClick={() => {
                  if (!cafes.length) {
                    toast.error('No cafés configured yet. Add a café outlet first.');
                    return;
                  }
                  setPickingCafe(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add Pricing</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
          </div>
        }
      />

      {/* Stat strip — 2 cols on mobile */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 mb-4">
        <StatCard label="Active Subscribers" value={num(stats.active)} icon={Users} tone="sky"
          sub={`${stats.total} total records`} compact />
        <StatCard label="Monthly Value" value={money(stats.monthly)} icon={Wallet} tone="emerald"
          sub="Recurring revenue" compact />
        <StatCard label="Total Collected" value={money(stats.revenue)} icon={TrendingUp} tone="emerald"
          sub="All-time payments" compact />
        <StatCard label={stats.expiring > 0 ? 'Expiring Soon' : 'Healthy'} value={num(stats.expiring)} icon={AlertTriangle}
          tone={stats.expiring > 0 ? 'amber' : 'emerald'}
          sub={stats.expiring > 0 ? 'Within 7 days' : 'No plans expiring'} compact />
      </div>

      {/* Tabs — responsive */}
      {isStaff && (
        <div className="mb-4">
          <ResponsiveTabs
            tabs={[
              { key: 'subscriptions' as Tab, label: 'Subscriptions', icon: UtensilsCrossed },
              { key: 'pricing'       as Tab, label: 'Pricing',       icon: DollarSign },
            ]}
            active={tab}
            onChange={setTab}
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         PRICING TAB
         ══════════════════════════════════════════════════════════════ */}
      {isStaff && tab === 'pricing' && (
        <>
          <div className="card mb-4 !p-3 sm:!p-4 bg-gradient-to-br from-emerald-50/70 to-sky-50/40 border-emerald-200/60">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="grid h-10 w-10 sm:h-11 sm:w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white shadow-md shadow-emerald-500/25">
                  <DollarSign className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] sm:text-sm font-bold text-slate-900">
                    Meal Plan Pricing
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
                    Set the monthly rate for each plan at each café.
                  </div>
                </div>
              </div>

              <button
                className="btn-accent shrink-0"
                onClick={() => {
                  if (!cafes.length) {
                    toast.error('No cafés configured yet. Add a café outlet first.');
                    return;
                  }
                  setPickingCafe(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add Pricing</span>
                <span className="sm:hidden">Add</span>
              </button>
            </div>
          </div>

          {loading && !cafes.length ? (
            <div className="card py-14 text-center">
              <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500 mb-2" />
              <div className="text-sm text-slate-500">Loading cafés…</div>
            </div>
          ) : !cafes.length ? (
            <div className="card py-14 text-center text-slate-400">
              <Store className="h-8 w-8 mx-auto mb-2 text-slate-300" />
              <div className="text-sm font-semibold text-slate-600">No cafés configured yet</div>
              <div className="text-xs mt-1">
                Add a café outlet first to enable pricing.
              </div>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {cafes.map((cafe) => (
                <CafePricingCard
                  key={cafe.id}
                  cafe={cafe}
                  money={money}
                  onEdit={() => openPriceEditor(cafe)}
                />
              ))}
            </div>
          )}

          <div className="card mt-4 border-l-4 border-sky-400 bg-sky-50/60">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-600 ring-1 ring-sky-200">
                <Settings className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[13px] sm:text-sm font-bold text-sky-900">
                  Set pricing before creating subscriptions
                </div>
                <div className="text-[11px] sm:text-xs text-sky-800/80 mt-0.5 leading-relaxed">
                  Configure the monthly rate for each meal plan at each café.
                  Once pricing is set, staff can create subscriptions and the
                  rate will be picked up automatically.
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         SUBSCRIPTIONS TAB
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'subscriptions' && (
        <>
          <div className="card mb-4 !p-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  className="input pl-10 pr-10"
                  placeholder={isStudent ? 'Search by café or plan…' : 'Search subscriber, café…'}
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
                {(outletFilter !== 'all' || statusFilter !== 'all') && (
                  <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />
                )}
              </button>
            </div>

            {showFilters && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                {!isStudent && (
                  <div>
                    <label className="label">Café</label>
                    <select className="input" value={outletFilter}
                      onChange={(e) => setOutletFilter(e.target.value === 'all' ? 'all' : +e.target.value)}>
                      <option value="all">All cafés</option>
                      {cafes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="label">Status</label>
                  <select className="input" value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
                    <option value="all">All</option>
                    <option value="active">Active</option>
                    <option value="expired">Expired</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
            )}

            {hasActiveFilter && (
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>Showing <strong>{filtered.length}</strong> of {subs.length}</span>
                <button onClick={clearAllFilters}
                  className="text-sky-600 hover:text-sky-700 font-semibold">
                  Clear all filters
                </button>
              </div>
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Subscriber</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Café</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Plan</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Period</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Paid</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                    {isStaff && <th className="w-12"></th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => {
                    const meta = statusMeta(s.status);
                    const StatusIcon = meta.icon;
                    const isExpiring = s.status === 'active' && s.days_remaining <= 7;

                    return (
                      <tr key={s.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 transition">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-9 w-9 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[13px]">
                              {s.user?.full_name?.charAt(0).toUpperCase() || '?'}
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-slate-800 truncate">
                                {s.user?.full_name || '—'}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {s.user?.email || s.user?.username || '—'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-100">
                              <Coffee className="h-3.5 w-3.5" />
                            </div>
                            <span className="text-[12px] text-slate-700 truncate">
                              {s.outlet?.name || '—'}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="text-[12px] font-semibold text-slate-800">{s.plan_name}</div>
                          <div className="text-[10px] text-slate-500">
                            {money(s.monthly_rate)}/month · {s.months} month{s.months === 1 ? '' : 's'}
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="text-[11px] text-slate-700 whitespace-nowrap">
                            {fmtDate(s.start_date)} → {fmtDate(s.end_date)}
                          </div>
                          {s.status === 'active' && (
                            <div className={`text-[10px] font-semibold mt-0.5 ${
                              isExpiring ? 'text-amber-600' : 'text-emerald-600'
                            }`}>
                              {s.days_remaining > 0
                                ? `${s.days_remaining} day${s.days_remaining === 1 ? '' : 's'} remaining`
                                : 'Expires today'}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-right">
                          <div className="text-[12px] font-bold text-slate-800 tabular-nums">{money(s.amount_paid)}</div>
                          <div className="text-[10px] text-slate-500">
                            {PAYMENT_LABELS[s.payment_method] || s.payment_method}
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${meta.cls}`}>
                            <StatusIcon className="h-2.5 w-2.5" />
                            {meta.label}
                          </span>
                        </td>

                        {isStaff && (
                          <td className="px-2 py-2.5 text-right">
                            <KebabMenu>
                              {renderSubActions(s)}
                            </KebabMenu>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {!filtered.length && !loading && (
                    <tr>
                      <td colSpan={isStaff ? 7 : 6} className="py-14 text-center text-slate-400">
                        <UtensilsCrossed className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        {subs.length
                          ? 'No subscriptions match the filters.'
                          : isStudent
                            ? 'You have no meal subscriptions yet.'
                            : 'No subscriptions yet — click "New Subscription" to record one.'}
                      </td>
                    </tr>
                  )}
                  {loading && !subs.length && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center">
                        <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((s) => {
              const meta = statusMeta(s.status);
              const StatusIcon = meta.icon;
              const isExpiring = s.status === 'active' && s.days_remaining <= 7;

              return (
                <div key={s.id} className="card !p-0 overflow-hidden">
                  {/* Header */}
                  <div className="flex items-start gap-3 p-3.5">
                    <div className="h-11 w-11 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[15px]">
                      {s.user?.full_name?.charAt(0).toUpperCase() || '?'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold text-slate-900 truncate">
                        {s.user?.full_name || '—'}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {s.user?.email || s.user?.username || '—'}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 flex items-center gap-1.5">
                        <Coffee className="h-3 w-3 text-amber-500 shrink-0" />
                        <span className="truncate">{s.outlet?.name || '—'}</span>
                      </div>
                    </div>
                    <span className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ${meta.cls}`}>
                      <StatusIcon className="h-2.5 w-2.5" />
                      {meta.label}
                    </span>
                  </div>

                  {/* Plan details */}
                  <div className="px-3.5 pb-3">
                    <div className="text-[12px] font-semibold text-slate-800">
                      {s.plan_name}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                      {money(s.monthly_rate)}/mo · {s.months} month{s.months === 1 ? '' : 's'} · {fmtDate(s.start_date)} → {fmtDate(s.end_date)}
                    </div>
                    {s.status === 'active' && (
                      <div className={`text-[10px] font-semibold mt-1 ${
                        isExpiring ? 'text-amber-600' : 'text-emerald-600'
                      }`}>
                        {s.days_remaining > 0
                          ? `${s.days_remaining} day${s.days_remaining === 1 ? '' : 's'} remaining`
                          : 'Expires today'}
                      </div>
                    )}
                  </div>

                  {/* Paid strip */}
                  <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
                    <div className="px-3 py-2.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                        Payment Method
                      </div>
                      <div className="text-[12px] font-semibold text-slate-700 mt-0.5">
                        {PAYMENT_LABELS[s.payment_method] || s.payment_method}
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-right">
                      <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                        Amount Paid
                      </div>
                      <div className="text-[14px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                        {money(s.amount_paid)}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  {isStaff && (
                    <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                      {s.status === 'active' && (
                        <button
                          onClick={() => requestCancel(s)}
                          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 active:bg-red-100 transition"
                        >
                          <Ban className="h-3.5 w-3.5" /> Cancel
                        </button>
                      )}
                      {s.status === 'cancelled' && (
                        <button
                          onClick={() => requestReactivate(s)}
                          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-600 active:bg-emerald-700 transition"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reactivate
                        </button>
                      )}
                      <button
                        onClick={() => requestDelete(s)}
                        className="flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 active:bg-red-100 transition shrink-0"
                        title="Delete record"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {!filtered.length && !loading && (
              <div className="card py-14 text-center text-slate-400">
                <UtensilsCrossed className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[12px] font-semibold text-slate-600">
                  {subs.length
                    ? 'No subscriptions match the filters.'
                    : isStudent
                      ? 'You have no meal subscriptions yet.'
                      : 'No subscriptions yet.'}
                </div>
                {isStaff && !subs.length && (
                  <button onClick={openCreateModal} className="btn-primary mt-4 inline-flex">
                    <Plus className="h-4 w-4" /> Add first subscription
                  </button>
                )}
              </div>
            )}

            {loading && !subs.length && (
              <div className="card py-14 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
                <div className="text-[12px] text-slate-500 mt-2">Loading…</div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         CAFÉ PICKER MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={pickingCafe}
        onClose={() => setPickingCafe(false)}
        title="Add Pricing"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-sky-50 p-3 text-[12px] text-sky-800 ring-1 ring-sky-100 flex items-start gap-2">
            <Store className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              Pick a café to configure its meal plan pricing.
            </span>
          </div>

          {!cafes.length ? (
            <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-100">
              No cafés have been created yet. Add a café outlet first.
            </div>
          ) : (
            <div className="space-y-2">
              {cafes.map((cafe) => {
                const configured = cafe.plans.filter((p) => p.available).length;
                const allDone = configured === cafe.plans.length && cafe.plans.length > 0;
                return (
                  <button
                    key={cafe.id}
                    onClick={() => openPriceEditor(cafe)}
                    className="w-full flex items-center gap-3 rounded-xl border-2 border-slate-200 bg-white p-3 text-left transition hover:border-sky-400 hover:bg-sky-50/40 active:bg-sky-50"
                  >
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
                      <Coffee className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {cafe.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {cafe.campus || 'Campus not set'}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                        allDone
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
                          : configured > 0
                            ? 'bg-amber-50 text-amber-700 ring-amber-100'
                            : 'bg-red-50 text-red-700 ring-red-100'
                      }`}
                    >
                      {allDone
                        ? 'Complete'
                        : configured > 0
                          ? `${configured}/${cafe.plans.length}`
                          : 'Not set'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button onClick={() => setPickingCafe(false)} className="btn-outline w-full sm:w-auto">
              Cancel
            </button>
          </div>
        </div>
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         PRICE EDITOR MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingPrices}
        onClose={() => setEditingPrices(null)}
        title={`Pricing — ${editingPrices?.name || ''}`}
        maxWidth="max-w-lg"
      >
        {editingPrices && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
              <div className="flex items-center gap-2 text-[11px] text-slate-600">
                <Store className="h-3.5 w-3.5 text-slate-400" />
                <span>{editingPrices.campus || 'Campus not set'}</span>
              </div>
            </div>

            <div className="space-y-3">
              {editingPrices.plans.map((p, i) => (
                <div key={p.key} className={`rounded-xl border-2 p-3 transition ${
                  p.available ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-white'
                }`}>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-slate-900">{p.label}</div>
                      <div className="text-[10px] text-slate-500">{p.description}</div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={p.available}
                        onChange={(e) => updatePlanPrice(i, { available: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      <span className="text-[11px] font-semibold text-slate-700">Enabled</span>
                    </label>
                  </div>

                  <div>
                    <label className="label">Monthly Rate (MWK)</label>
                    <input
                      type="number"
                      min={0}
                      inputMode="decimal"
                      disabled={!p.available}
                      className="input disabled:bg-slate-50 disabled:text-slate-400 tabular-nums"
                      placeholder="e.g. 60000"
                      value={p.monthly_rate ?? ''}
                      onChange={(e) => updatePlanPrice(i, {
                        monthly_rate: e.target.value ? Number(e.target.value) : null,
                      })}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingPrices(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={savePrices} disabled={priceSaving} className="btn-primary w-full sm:w-auto">
                {priceSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Pricing
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CREATE SUBSCRIPTION MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!creating}
        onClose={() => setCreating(null)}
        title="New Meal Subscription"
        maxWidth="max-w-2xl"
      >
        {creating && (() => {
          const cafe = cafes.find((c) => c.id === Number(creating.outlet_id));
          const availablePlans = cafe?.plans.filter((p) => p.available) ?? [];
          const selectedPlan = availablePlans.find((p) => p.key === creating.meal_type);
          const expectedTotal = (Number(creating.monthly_rate) || 0) * (Number(creating.months) || 1);

          return (
            <div className="space-y-4 sm:space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="label">Subscriber</label>
                  <select className="input" value={creating.user_id}
                    onChange={(e) => setCreating({ ...creating, user_id: e.target.value })}>
                    <option value="">— Select a student —</option>
                    {students.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}{u.username ? ` · @${u.username}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Café</label>
                  <select className="input" value={creating.outlet_id}
                    onChange={(e) => {
                      const newCafeId = Number(e.target.value);
                      const newCafe = cafes.find((c) => c.id === newCafeId);
                      const firstAvailable = newCafe?.plans.find((p) => p.available);
                      setCreating({
                        ...creating,
                        outlet_id: newCafeId,
                        meal_type: firstAvailable?.key ?? '',
                        monthly_rate: firstAvailable?.monthly_rate ?? 0,
                      });
                    }}>
                    <option value="">— Select a café —</option>
                    {cafes.map((c) => (
                      <option key={c.id} value={c.id} disabled={!c.plans.some((p) => p.available)}>
                        {c.name}{!c.plans.some((p) => p.available) ? ' (no pricing)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {availablePlans.length === 0 ? (
                <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-100 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div>
                    <strong>No pricing configured for this café.</strong>
                    <div className="text-xs mt-1">
                      Go to the{' '}
                      <button
                        onClick={() => { setCreating(null); setTab('pricing'); }}
                        className="underline font-semibold"
                      >
                        Pricing tab
                      </button>{' '}
                      and set the monthly rates first.
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="label">Meal Plan</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {availablePlans.map((p) => {
                        const selected = creating.meal_type === p.key;
                        const Icon = p.key === 'breakfast' ? Coffee : UtensilsCrossed;
                        return (
                          <button key={p.key} type="button"
                            onClick={() => setCreating({ ...creating, meal_type: p.key })}
                            className={`relative rounded-xl border-2 p-3 text-left transition ${
                              selected
                                ? 'border-sky-400 bg-sky-50 shadow-md shadow-sky-500/10'
                                : 'border-slate-200 bg-white hover:border-sky-300'
                            }`}>
                            <div className="flex items-start justify-between mb-2">
                              <div className={`grid h-8 w-8 place-items-center rounded-lg ${
                                selected ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-500'
                              }`}>
                                <Icon className="h-4 w-4" />
                              </div>
                              {selected && <CheckCircle2 className="h-4 w-4 text-sky-500" />}
                            </div>
                            <div className="text-[12px] font-bold text-slate-900">{p.label}</div>
                            <div className="text-[10px] text-slate-500 mt-0.5 mb-2 leading-snug">
                              {p.description}
                            </div>
                            <div className="text-[13px] font-bold text-emerald-700 tabular-nums">
                              {money(p.monthly_rate ?? 0)}
                              <span className="text-[10px] font-medium text-slate-500 ml-1">/ month</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div>
                      <label className="label">Duration</label>
                      <select className="input" value={creating.months}
                        onChange={(e) => setCreating({ ...creating, months: +e.target.value })}>
                        {[1, 2, 3, 4, 5, 6].map((m) => (
                          <option key={m} value={m}>{m} month{m === 1 ? '' : 's'}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">Start Date</label>
                      <input type="date" className="input" value={creating.start_date}
                        onChange={(e) => setCreating({ ...creating, start_date: e.target.value })} />
                    </div>
                    <div>
                      <label className="label">End Date</label>
                      <div className="input bg-slate-50 text-slate-600 cursor-not-allowed flex items-center text-[12px]">
                        {(() => {
                          try {
                            const d = new Date(creating.start_date);
                            d.setDate(d.getDate() + (Number(creating.months) || 1) * 30 - 1);
                            return fmtDate(d);
                          } catch { return '—'; }
                        })()}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-50/50 p-3 sm:p-4 ring-1 ring-emerald-100">
                    <div className="flex items-center gap-2 mb-3">
                      <Receipt className="h-4 w-4 text-emerald-600" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                        Payment Details
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <label className="label">Payment Method</label>
                        <select className="input" value={creating.payment_method}
                          onChange={(e) => setCreating({ ...creating, payment_method: e.target.value })}>
                          <option value="cash">Cash</option>
                          <option value="mobile_money">Mobile Money</option>
                          <option value="bank">Bank Transfer</option>
                          <option value="voucher">Voucher</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Reference (optional)</label>
                        <input className="input" placeholder="e.g. MP240912ABC123"
                          value={creating.payment_reference}
                          onChange={(e) => setCreating({ ...creating, payment_reference: e.target.value })} />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-4">
                      <div>
                        <label className="label">Amount Paid (MWK)</label>
                        <input type="number" min={0} inputMode="decimal" className="input tabular-nums"
                          value={creating.amount_paid}
                          onChange={(e) => setCreating({ ...creating, amount_paid: e.target.value })} />
                      </div>
                      <div>
                        <label className="label">Expected Total</label>
                        <div className="input bg-white text-slate-800 font-bold flex items-center tabular-nums">
                          {money(expectedTotal)}
                        </div>
                      </div>
                    </div>
                    {Number(creating.amount_paid) < expectedTotal && (
                      <div className="mt-3 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-800 ring-1 ring-amber-100 flex items-start gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>Partial payment — expected total is {money(expectedTotal)}.</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="label">Notes (optional)</label>
                    <textarea className="input" rows={2}
                      placeholder="Any additional information…"
                      value={creating.notes}
                      onChange={(e) => setCreating({ ...creating, notes: e.target.value })} />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
                    <button onClick={() => setCreating(null)} className="btn-outline w-full sm:w-auto">
                      Cancel
                    </button>
                    <button
                      onClick={saveNew}
                      disabled={saving || !creating.user_id || !creating.outlet_id || !selectedPlan}
                      className="btn-primary w-full sm:w-auto"
                    >
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                      Save Subscription
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CONFIRM MODAL
         ══════════════════════════════════════════════════════════════ */}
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
                confirm.variant === 'danger'
                  ? 'bg-red-50 text-red-600 ring-red-100'
                  : confirm.variant === 'success'
                    ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                    : 'bg-sky-50 text-sky-600 ring-sky-100'
              }`}>
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1">{confirm.message}</p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setConfirm(null)} disabled={confirmBusy} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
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

function CafePricingCard({ cafe, money, onEdit }: {
  cafe: CafeWithPlans; money: (n: number) => string; onEdit: () => void;
}) {
  const configuredCount = cafe.plans.filter((p) => p.available).length;
  const allDone = configuredCount === cafe.plans.length && cafe.plans.length > 0;

  return (
    <div className="card relative overflow-hidden">
      <div className={`absolute top-0 left-0 right-0 h-1 ${
        allDone
          ? 'bg-gradient-to-r from-emerald-500 to-sky-500'
          : configuredCount > 0
            ? 'bg-amber-400'
            : 'bg-red-400'
      }`} />

      <div className="flex items-start justify-between mb-4 pt-1 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
            <Coffee className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-bold text-slate-900 truncate">{cafe.name}</div>
            {cafe.campus && (
              <div className="text-[11px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                <Store className="h-3 w-3 text-slate-400" />
                {cafe.campus}
              </div>
            )}
          </div>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ring-1 shrink-0 ${
          allDone
            ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
            : configuredCount > 0
              ? 'bg-amber-50 text-amber-700 ring-amber-100'
              : 'bg-red-50 text-red-700 ring-red-100'
        }`}>
          {allDone ? 'Complete' : configuredCount > 0 ? `${configuredCount}/${cafe.plans.length} set` : 'Not set'}
        </span>
      </div>

      <div className="space-y-1 mb-4">
        {cafe.plans.map((p) => (
          <div
            key={p.key}
            className={`flex items-center justify-between gap-3 py-2 px-2 rounded-lg transition ${
              p.available ? 'bg-emerald-50/40' : 'bg-slate-50/60'
            }`}
          >
            <div className="min-w-0 flex items-center gap-2">
              <div className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                p.available ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'
              }`}>
                {p.key === 'breakfast' ? <Coffee className="h-3.5 w-3.5" /> : <UtensilsCrossed className="h-3.5 w-3.5" />}
              </div>
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-slate-800 truncate">{p.label}</div>
                <div className="text-[10px] text-slate-500">
                  {p.meals_per_day} meal{p.meals_per_day === 1 ? '' : 's'} / day
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              {p.available && p.monthly_rate != null ? (
                <span className="text-[13px] font-bold text-emerald-700 tabular-nums">
                  {money(p.monthly_rate)}
                </span>
              ) : (
                <span className="text-[10px] text-slate-400 italic">Not set</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <button
        onClick={onEdit}
        className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-sky-400 bg-sky-50/60 px-4 py-2.5 text-sm font-semibold text-sky-700 hover:bg-sky-100 hover:border-sky-500 transition"
      >
        <Settings className="h-4 w-4" />
        {configuredCount === 0 ? 'Set Pricing' : 'Edit Pricing'}
      </button>
    </div>
  );
}

/* ── Kebab menu ── */
function KebabMenu({
  children, estimatedHeight = 160,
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

    if (flipUp) {
      setCoords({ bottom: vh - rect.top + gap, right, maxHeight: Math.max(140, Math.min(spaceAbove, estimatedHeight)) });
    } else {
      setCoords({ top: rect.bottom + gap, right, maxHeight: Math.max(140, Math.min(spaceBelow, estimatedHeight)) });
    }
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
    return () => {
      window.removeEventListener('scroll', h, true);
      window.removeEventListener('resize', h);
    };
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
    return () => {
      document.removeEventListener('mousedown', c);
      document.removeEventListener('keydown', k);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={btnRef}
        onClick={toggle}
        className={`grid place-items-center h-8 w-8 rounded-lg transition shrink-0 ${
          open ? 'bg-sky-100 text-sky-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
        }`}
        aria-label="Actions"
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && coords && (
        <div
          ref={menuRef}
          className="fixed z-[100] w-56 overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200 py-1.5 animate-fade-up scrollbar-thin"
          style={{
            top: coords.top,
            bottom: coords.bottom,
            right: coords.right,
            maxHeight: coords.maxHeight,
          }}
        >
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

function MenuSeparator() {
  return <div className="my-1 h-px bg-slate-100" />;
}