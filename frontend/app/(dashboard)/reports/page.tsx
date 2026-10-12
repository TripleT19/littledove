'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  BarChart3, TrendingUp, TrendingDown, Wallet, Receipt, ClipboardList,
  Package, BedDouble, UtensilsCrossed, Loader2, RefreshCw, Calendar,
  Building2, X, Printer, ArrowUpRight, ArrowDownRight,
  CheckCircle2, Clock, XCircle, AlertTriangle, DollarSign, Activity,
  ShoppingBag, Eye, ChevronRight, Car, Wrench, ShieldAlert, Gauge,
  MapPin,
} from 'lucide-react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate, titleCase } from '@/lib/dates';
import { getUser, User } from '@/lib/auth';
import { toast } from 'sonner';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
type AnyObj = Record<string, any>;
type TabKey = 'overview' | 'revenue' | 'expenses' | 'operations' | 'fleet' | 'hostels' | 'invoices';

const asArray = (d: any): AnyObj[] => (Array.isArray(d) ? d : (d?.data ?? []));

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: 'overview',   label: 'Overview',   icon: BarChart3 },
  { key: 'revenue',    label: 'Revenue',    icon: TrendingUp },
  { key: 'expenses',   label: 'Expenses',   icon: Wallet },
  { key: 'operations', label: 'Operations', icon: Activity },
  { key: 'fleet',      label: 'Fleet',      icon: Car },
  { key: 'hostels',    label: 'Hostels',    icon: BedDouble },
  { key: 'invoices',   label: 'Invoices',   icon: Receipt },
];

const CATEGORY_COLORS = [
  'from-sky-500 to-sky-400',
  'from-emerald-500 to-emerald-400',
  'from-amber-500 to-amber-400',
  'from-rose-500 to-rose-400',
  'from-purple-500 to-purple-400',
  'from-cyan-500 to-cyan-400',
  'from-pink-500 to-pink-400',
  'from-indigo-500 to-indigo-400',
];

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash', mobile_money: 'Mobile Money', bank: 'Bank Transfer', voucher: 'Voucher',
};

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function ReportsPage() {
  const [me, setMe] = useState<User | null>(null);

  /* Filters */
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate]     = useState<string>('');
  const [outletId, setOutletId] = useState<number | 'all'>('all');
  const [outlets, setOutlets]   = useState<AnyObj[]>([]);

  /* Tabs */
  const [tab, setTab] = useState<TabKey>('overview');

  /* Data buckets */
  const [sheets, setSheets]             = useState<AnyObj[]>([]);
  const [subs, setSubs]                 = useState<AnyObj[]>([]);
  const [invoices, setInvoices]         = useState<AnyObj[]>([]);
  const [expenses, setExpenses]         = useState<AnyObj[]>([]);
  const [expenseStats, setExpenseStats] = useState<AnyObj | null>(null);
  const [hostels, setHostels]           = useState<AnyObj[]>([]);
  const [occupants, setOccupants]       = useState<AnyObj[]>([]);
  const [inventory, setInventory]       = useState<AnyObj[]>([]);
  const [invActivity, setInvActivity]   = useState<AnyObj[]>([]);
  const [orders, setOrders]             = useState<AnyObj[]>([]);
  const [vehicles, setVehicles]         = useState<AnyObj[]>([]);
  const [carBookings, setCarBookings]   = useState<AnyObj[]>([]);
  const [carMaintenance, setCarMaintenance] = useState<AnyObj[]>([]);
  const [carIssues, setCarIssues]       = useState<AnyObj[]>([]);
  const [carLogs, setCarLogs]           = useState<AnyObj[]>([]);
  const [carStats, setCarStats]         = useState<AnyObj | null>(null);

  const [loading, setLoading]       = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);

    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    setFromDate(`${y}-${m}-01`);
    setToDate(`${y}-${m}-${d}`);
  }, []);

  useEffect(() => {
    api.get('/outlets')
      .then((r) => setOutlets(asArray(r.data)))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!me) return;
    if (!['admin', 'coo', 'manager'].includes(me.role)) return;

    setLoading(true);
    try {
      const rangeParams: any = {};
      if (fromDate) rangeParams.from = fromDate;
      if (toDate)   rangeParams.to   = toDate;
      if (outletId !== 'all') rangeParams.outlet_id = outletId;

      const [
        sheetsR, subsR, invoicesR, expensesR, expenseStatsR,
        hostelsR, occupantsR, inventoryR, activityR, ordersR,
        vehiclesR, carBookingsR, carMaintR, carIssuesR, carLogsR, carStatsR,
      ] = await Promise.all([
        api.get('/daily-sheets', { params: outletId !== 'all' ? { outlet_id: outletId } : {} }).catch(() => ({ data: [] })),
        api.get('/subscriptions', { params: outletId !== 'all' ? { outlet_id: outletId } : {} }).catch(() => ({ data: [] })),
        api.get('/invoices', { params: rangeParams }).catch(() => ({ data: [] })),
        api.get('/expenses', { params: { ...rangeParams, status: 'approved' } }).catch(() => ({ data: [] })),
        api.get('/expenses/stats', { params: rangeParams }).catch(() => ({ data: null })),
        api.get('/hostel-management').catch(() => ({ data: [] })),
        api.get('/hostel-management/occupants').catch(() => ({ data: [] })),
        api.get('/inventory').catch(() => ({ data: [] })),
        api.get('/inventory/activity', { params: rangeParams }).catch(() => ({ data: [] })),
        api.get('/orders', { params: rangeParams }).catch(() => ({ data: [] })),
        api.get('/vehicles').catch(() => ({ data: [] })),
        api.get('/car-bookings', { params: rangeParams }).catch(() => ({ data: [] })),
        api.get('/vehicle-maintenance', { params: rangeParams }).catch(() => ({ data: [] })),
        api.get('/vehicle-issues', { params: rangeParams }).catch(() => ({ data: [] })),
        api.get('/vehicle-logs', { params: rangeParams }).catch(() => ({ data: [] })),
        api.get('/car-hire/stats').catch(() => ({ data: null })),
      ]);

      setSheets(asArray(sheetsR.data));
      setSubs(asArray(subsR.data));
      setInvoices(asArray(invoicesR.data));
      setExpenses(asArray(expensesR.data));
      setExpenseStats(expenseStatsR.data);
      setHostels(asArray(hostelsR.data));
      setOccupants(asArray(occupantsR.data));
      setInventory(asArray(inventoryR.data));
      setInvActivity(asArray(activityR.data));
      setOrders(asArray(ordersR.data));
      setVehicles(asArray(vehiclesR.data));
      setCarBookings(asArray(carBookingsR.data));
      setCarMaintenance(asArray(carMaintR.data));
      setCarIssues(asArray(carIssuesR.data));
      setCarLogs(asArray(carLogsR.data));
      setCarStats(carStatsR.data);
    } catch (e) {
      toast.error(getErr(e, 'Failed to load reports'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [me, fromDate, toDate, outletId]);

  useEffect(() => {
    if (me && ['admin', 'coo', 'manager'].includes(me.role)) load();
  }, [me, load]);

  const refresh = () => { setRefreshing(true); load(); };

  /* ══════════════════════════════════════════════════════════════════
     DATE PRESETS
     ══════════════════════════════════════════════════════════════════ */
  const applyPreset = (preset: string) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();

    const iso = (dt: Date) => {
      const yy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      return `${yy}-${mm}-${dd}`;
    };

    if (preset === 'today') { setFromDate(iso(now)); setToDate(iso(now)); }
    else if (preset === 'week') {
      const d = new Date(now); d.setDate(d.getDate() - 6);
      setFromDate(iso(d)); setToDate(iso(now));
    }
    else if (preset === 'month') { setFromDate(iso(new Date(y, m, 1))); setToDate(iso(now)); }
    else if (preset === '30d') {
      const d = new Date(now); d.setDate(d.getDate() - 29);
      setFromDate(iso(d)); setToDate(iso(now));
    }
    else if (preset === 'quarter') {
      const qStart = new Date(y, Math.floor(m / 3) * 3, 1);
      setFromDate(iso(qStart)); setToDate(iso(now));
    }
    else if (preset === 'year') { setFromDate(iso(new Date(y, 0, 1))); setToDate(iso(now)); }
    else if (preset === 'all') { setFromDate(''); setToDate(''); }
  };

  /* ══════════════════════════════════════════════════════════════════
     IN-RANGE CLIENT-SIDE FILTER
     ══════════════════════════════════════════════════════════════════ */
  const inRange = useCallback((iso: string | null | undefined) => {
    if (!iso) return false;
    const d = iso.slice(0, 10);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  }, [fromDate, toDate]);

  const sheetsInRange = useMemo(() => sheets.filter((s) => inRange(s.sheet_date)), [sheets, inRange]);
  const subsInRange   = useMemo(() => subs.filter((s) => inRange(s.start_date)), [subs, inRange]);

  const carBookingsInRange = useMemo(() =>
    carBookings.filter((b) => inRange((b.created_at || b.start_datetime || '').slice(0, 10))),
  [carBookings, inRange]);

  const carMaintInRange = useMemo(() =>
    carMaintenance.filter((m) => inRange(m.scheduled_date)),
  [carMaintenance, inRange]);

  const carIssuesInRange = useMemo(() =>
    carIssues.filter((i) => inRange((i.created_at || '').slice(0, 10))),
  [carIssues, inRange]);

  /* ══════════════════════════════════════════════════════════════════
     AGGREGATES
     ══════════════════════════════════════════════════════════════════ */
  const agg = useMemo(() => {
    /* ── DAILY SHEETS ─────────────────────────── */
    const approvedSheets = sheetsInRange.filter((s) => s.status === 'approved');
    const pendingSheets  = sheetsInRange.filter((s) => s.status === 'submitted');
    const rejectedSheets = sheetsInRange.filter((s) => s.status === 'rejected');
    const openSheets     = sheetsInRange.filter((s) => s.status === 'open');

    const sheetRevenue = approvedSheets.reduce((s, x) => s + Number(x.total_revenue ?? 0), 0);
    const sheetTaken   = approvedSheets.reduce((s, x) => s + Number(x.total_taken_value ?? 0), 0);
    const sheetCost    = approvedSheets.reduce((s, x) => s + Number(x.total_cost ?? 0), 0);
    const sheetBalance = approvedSheets.reduce((s, x) => s + Number(x.total_balance_value ?? 0), 0);

    /* ── SUBSCRIPTIONS ───────────────────────── */
    const activeSubs  = subsInRange.filter((s) => s.status === 'active');
    const subsRevenue = subsInRange.reduce((s, x) => s + Number(x.amount_paid ?? 0), 0);
    const subsByMeal  = subsInRange.reduce((acc: Record<string, { count: number; revenue: number }>, s) => {
      const key = s.meal_type || 'unknown';
      if (!acc[key]) acc[key] = { count: 0, revenue: 0 };
      acc[key].count += 1;
      acc[key].revenue += Number(s.amount_paid ?? 0);
      return acc;
    }, {});

    /* ── INVOICES ────────────────────────────── */
    const invTotal   = invoices.reduce((s, i) => s + Number(i.total ?? 0), 0);
    const invPaid    = invoices.reduce((s, i) => s + Number(i.amount_paid ?? 0), 0);
    const invBal     = invoices.reduce((s, i) => s + Number(i.balance ?? 0), 0);
    const invOverdue = invoices
      .filter((i) => i.status !== 'paid' && i.status !== 'cancelled')
      .reduce((s, i) => s + Number(i.balance ?? 0), 0);
    const invByStatus = invoices.reduce((acc: Record<string, number>, i) => {
      acc[i.status] = (acc[i.status] ?? 0) + 1;
      return acc;
    }, {});

    /* ── EXPENSES ────────────────────────────── */
    const expTotal   = expenses.reduce((s, e) => s + Number(e.amount ?? 0), 0);
    const expPending = Number(expenseStats?.pending ?? 0);
    const expByCategory = expenses.reduce((acc: Record<string, number>, e) => {
      const k = e.category || 'miscellaneous';
      acc[k] = (acc[k] ?? 0) + Number(e.amount ?? 0);
      return acc;
    }, {});
    const expByOutlet = expenses.reduce((acc: Record<string, number>, e) => {
      const k = String(e.outlet?.id ?? 'unknown');
      acc[k] = (acc[k] ?? 0) + Number(e.amount ?? 0);
      return acc;
    }, {});

    /* ── HOSTELS ─────────────────────────────── */
    const totalBeds        = hostels.reduce((s, h) => s + Number(h.total_beds ?? 0), 0);
    const occupiedBeds     = hostels.reduce((s, h) => s + Number(h.occupied_beds ?? 0), 0);
    const hostelCollected  = occupants.reduce((s, o) => s + Number(o.paid_this_month ?? 0), 0);
    const hostelOutstanding = occupants.reduce((s, o) => s + Number(o.balance_this_month ?? 0), 0);
    const hostelPrepaid    = occupants.reduce((s, o) => s + Number(o.prepaid_total ?? 0), 0);

    /* ── INVENTORY ───────────────────────────── */
    const lowStock   = inventory.filter((i) => Number(i.quantity) <= Number(i.reorder_level));
    const stockValue = inventory.reduce((s, i) => s + Number(i.quantity) * Number(i.unit_cost ?? 0), 0);

    /* ── ORDERS ──────────────────────────────── */
    const ordersCompleted = orders.filter((o) => ['completed', 'delivered'].includes(o.status));
    const orderRevenue    = ordersCompleted.reduce((s, o) => s + Number(o.total ?? 0), 0);

    /* ── CAR HIRE ────────────────────────────── */
    const carCompleted = carBookingsInRange.filter((b) => b.status === 'completed');
    const carOngoing   = carBookingsInRange.filter((b) => b.status === 'ongoing');
    const carPending   = carBookingsInRange.filter((b) => b.status === 'pending');
    const carConfirmed = carBookingsInRange.filter((b) => b.status === 'confirmed');
    const carCancelled = carBookingsInRange.filter((b) => b.status === 'cancelled');

    const carRevenue = [...carCompleted, ...carOngoing].reduce(
      (s, b) => s + Number(b.total ?? 0), 0
    );

    const carFleetTotal      = carStats?.vehicles?.total ?? vehicles.length;
    const carFleetAvailable  = carStats?.vehicles?.available ?? 0;
    const carFleetOnTrip     = carStats?.vehicles?.on_trip ?? 0;
    const carFleetMaint      = carStats?.vehicles?.maintenance ?? 0;
    const carFleetOOS        = carStats?.vehicles?.out_of_service ?? 0;
    const fleetUtilization   = carFleetTotal
      ? Math.round(((carFleetTotal - carFleetAvailable) / carFleetTotal) * 100)
      : 0;

    const carBookingsWithDriver = carBookingsInRange.filter((b) => b.with_driver).length;
    const carBookingsSelfDrive  = carBookingsInRange.length - carBookingsWithDriver;

    /* Vehicle utilisation ranking */
    const vehicleUtil = vehicles.map((v) => {
      const bks = carBookingsInRange.filter((b) => b.vehicle?.id === v.id);
      const revenue = bks
        .filter((b) => ['completed', 'ongoing'].includes(b.status))
        .reduce((s, b) => s + Number(b.total ?? 0), 0);
      return {
        id: v.id,
        plate_no: v.plate_no,
        make: v.make,
        model: v.model,
        bookings: bks.length,
        revenue,
      };
    }).sort((a, b) => b.revenue - a.revenue).slice(0, 8);

    /* Maintenance cost */
    const carMaintCompleted = carMaintInRange.filter((m) => m.status === 'completed');
    const carMaintCost      = carMaintCompleted.reduce((s, m) => s + Number(m.cost ?? 0), 0);
    const carMaintScheduled = carMaintInRange.filter((m) => m.status === 'scheduled').length;
    const carMaintOverdue   = carMaintInRange.filter((m) =>
      m.status === 'scheduled' && m.scheduled_date && new Date(m.scheduled_date) < new Date()
    ).length;

    /* Issues */
    const carIssuesOpen     = carIssuesInRange.filter((i) => ['open', 'in_review'].includes(i.status));
    const carIssuesResolved = carIssuesInRange.filter((i) => i.status === 'resolved');
    const carIssuesCritical = carIssuesOpen.filter((i) => i.severity === 'critical').length;
    const carRepairCost     = carIssuesResolved.reduce((s, i) => s + Number(i.repair_cost ?? 0), 0);
    const carBySeverity     = carIssuesInRange.reduce((acc: Record<string, number>, i) => {
      acc[i.severity] = (acc[i.severity] ?? 0) + 1;
      return acc;
    }, {});

    /* Compliance */
    const compliance = carStats?.compliance ?? {};
    const complianceAlerts =
      Number(compliance.insurance_expiring ?? 0) +
      Number(compliance.insurance_expired ?? 0) +
      Number(compliance.fitness_expiring ?? 0) +
      Number(compliance.fitness_expired ?? 0) +
      Number(compliance.service_overdue ?? 0);

    /* ── NET POSITION ────────────────────────── */
    const grossRevenue = sheetRevenue + subsRevenue + orderRevenue + hostelCollected + carRevenue;
    const netPosition  = grossRevenue - expTotal;

    return {
      sheetRevenue, sheetTaken, sheetCost, sheetBalance,
      approvedSheets, pendingSheets, rejectedSheets, openSheets,
      totalSheets: sheetsInRange.length,

      activeSubs, subsRevenue, subsByMeal, totalSubs: subsInRange.length,

      invTotal, invPaid, invBal, invOverdue, invByStatus, invCount: invoices.length,

      expTotal, expPending, expByCategory, expByOutlet, expCount: expenses.length,

      totalBeds, occupiedBeds,
      occupancyRate: totalBeds ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
      hostelCollected, hostelOutstanding, hostelPrepaid,
      hostelCount: hostels.length, occupantCount: occupants.length,

      lowStock, stockValue, inventoryCount: inventory.length,

      orderRevenue, orderCount: orders.length, ordersCompleted: ordersCompleted.length,

      /* car hire */
      carCompleted, carOngoing, carPending, carConfirmed, carCancelled,
      carRevenue, carBookingsCount: carBookingsInRange.length,
      carFleetTotal, carFleetAvailable, carFleetOnTrip, carFleetMaint, carFleetOOS,
      fleetUtilization,
      carBookingsWithDriver, carBookingsSelfDrive,
      vehicleUtil,
      carMaintCost, carMaintScheduled, carMaintOverdue, carMaintCompleted: carMaintCompleted.length,
      carIssuesOpen: carIssuesOpen.length,
      carIssuesResolved: carIssuesResolved.length,
      carIssuesCritical,
      carRepairCost,
      carBySeverity,
      compliance, complianceAlerts,

      grossRevenue, netPosition,

      topOutletsByRevenue: Object.entries(
        approvedSheets.reduce((acc: Record<string, { name: string; revenue: number; cost: number }>, s) => {
          const key = String(s.outlet?.id ?? 'unknown');
          if (!acc[key]) acc[key] = { name: s.outlet?.name ?? '—', revenue: 0, cost: 0 };
          acc[key].revenue += Number(s.total_revenue ?? 0);
          acc[key].cost += Number(s.total_cost ?? 0);
          return acc;
        }, {})
      )
        .map(([id, d]) => ({ id, ...d }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5),

      categoryList: Object.entries(expByCategory)
        .map(([key, total]) => ({ key, label: titleCase(key), total: total as number }))
        .sort((a, b) => b.total - a.total),

      paymentMix: expenses.reduce((acc: Record<string, number>, e) => {
        const k = e.payment_method || 'cash';
        acc[k] = (acc[k] ?? 0) + Number(e.amount ?? 0);
        return acc;
      }, {}),
    };
  }, [
    sheetsInRange, subsInRange, invoices, expenses, expenseStats, hostels,
    occupants, inventory, orders, carBookingsInRange, carMaintInRange,
    carIssuesInRange, vehicles, carStats,
  ]);

  /* ══════════════════════════════════════════════════════════════════
     ROLE GUARD
     ══════════════════════════════════════════════════════════════════ */
  if (me && !['admin', 'coo', 'manager'].includes(me.role)) {
    return (
      <div className="card py-16 text-center">
        <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto mb-3" />
        <div className="text-sm font-bold text-slate-800">Reports are restricted</div>
        <p className="text-[12px] text-slate-500 mt-1 max-w-sm mx-auto">
          This section is only available to managers, the COO, and admins.
        </p>
        <Link href="/dashboard" className="btn-primary mt-4 inline-flex">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════
     LOADING
     ══════════════════════════════════════════════════════════════════ */
  if (!me || loading) {
    return (
      <div className="grid place-items-center py-24">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
          <span className="text-sm text-slate-500">Compiling reports…</span>
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up space-y-6">

      {/* HEADER */}
      <div className="card !p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-lg font-extrabold text-slate-900">Reports & Analytics</div>
              <div className="text-[11px] text-slate-500">
                Performance across revenue, expenses, operations, hostels and fleet
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={refresh} disabled={refreshing} className="btn-outline">
              {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </button>
            <button onClick={() => window.print()} className="btn-outline" title="Print this report">
              <Printer className="h-4 w-4" />
              Print
            </button>
          </div>
        </div>
      </div>

      {/* FILTERS */}
      <div className="card !p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">From</label>
            <input type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div>
            <label className="label">To</label>
            <input type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="lg:col-span-2">
            <label className="label">Outlet</label>
            <select
              className="input"
              value={outletId}
              onChange={(e) => setOutletId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            >
              <option value="all">All outlets</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}{o.campus ? ` · ${o.campus}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
          {[
            { key: 'today',   label: 'Today' },
            { key: 'week',    label: 'Last 7 days' },
            { key: 'month',   label: 'This month' },
            { key: '30d',     label: 'Last 30 days' },
            { key: 'quarter', label: 'This quarter' },
            { key: 'year',    label: 'This year' },
            { key: 'all',     label: 'All time' },
          ].map((p) => (
            <button
              key={p.key}
              onClick={() => applyPreset(p.key)}
              className="rounded-full bg-slate-100 hover:bg-sky-100 hover:text-sky-700 px-3 py-1 text-[11px] font-semibold text-slate-600 transition"
            >
              {p.label}
            </button>
          ))}
        </div>

        {(fromDate || toDate || outletId !== 'all') && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Range:{' '}
              <strong className="text-slate-700">{fromDate ? fmtDate(fromDate) : 'Start'}</strong>{' '}
              →{' '}
              <strong className="text-slate-700">{toDate ? fmtDate(toDate) : 'Today'}</strong>
              {outletId !== 'all' && (
                <>
                  {' · '}Outlet:{' '}
                  <strong className="text-slate-700">
                    {outlets.find((o) => Number(o.id) === Number(outletId))?.name ?? '—'}
                  </strong>
                </>
              )}
            </span>
            <button
              onClick={() => { setFromDate(''); setToDate(''); setOutletId('all'); }}
              className="text-sky-600 hover:text-sky-700 font-semibold"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* EXECUTIVE STRIP */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <ReportKpi
          label="Gross Revenue"
          value={fmtMoney(agg.grossRevenue)}
          sub={`Sheets ${fmtMoney(agg.sheetRevenue)} · Car ${fmtMoney(agg.carRevenue)}`}
          icon={TrendingUp}
          tone="emerald"
        />
        <ReportKpi
          label="Total Expenses"
          value={fmtMoney(agg.expTotal)}
          sub={`${agg.expCount} entries${agg.expPending > 0 ? ` · ${fmtMoney(agg.expPending)} pending` : ''}`}
          icon={Wallet}
          tone="rose"
        />
        <ReportKpi
          label="Net Position"
          value={fmtMoney(Math.abs(agg.netPosition))}
          sub={agg.netPosition >= 0 ? 'Above break-even' : 'Below break-even'}
          icon={agg.netPosition >= 0 ? TrendingUp : TrendingDown}
          tone={agg.netPosition >= 0 ? 'emerald' : 'amber'}
          prefix={agg.netPosition < 0 ? '−' : ''}
        />
        <ReportKpi
          label="Fleet Utilisation"
          value={`${agg.fleetUtilization}%`}
          sub={`${agg.carFleetOnTrip} on trip · ${agg.carFleetAvailable} free`}
          icon={Car}
          tone={agg.fleetUtilization >= 70 ? 'emerald' : 'sky'}
        />
        <ReportKpi
          label="Compliance Alerts"
          value={fmtNum(agg.complianceAlerts)}
          sub={agg.complianceAlerts > 0 ? 'Insurance / fitness / service' : 'All compliant'}
          icon={ShieldAlert}
          tone={agg.complianceAlerts > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* TABS */}
      <div className="card !p-0 overflow-hidden">
        <div className="flex overflow-x-auto border-b border-slate-100">
          {TABS.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-[12px] font-semibold transition ${
                  active
                    ? 'text-sky-700 border-b-2 border-sky-500 -mb-px bg-sky-50/40'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
         TAB: OVERVIEW
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={TrendingUp} title="Revenue Composition" tone="emerald" />
              <div className="mt-4">
                <StackedBar
                  segments={[
                    { label: 'Daily Sheets',  value: agg.sheetRevenue,    color: 'from-emerald-500 to-emerald-400' },
                    { label: 'Subscriptions', value: agg.subsRevenue,     color: 'from-sky-500 to-sky-400' },
                    { label: 'Orders',        value: agg.orderRevenue,    color: 'from-purple-500 to-purple-400' },
                    { label: 'Hostels',       value: agg.hostelCollected, color: 'from-amber-500 to-amber-400' },
                    { label: 'Car Hire',      value: agg.carRevenue,      color: 'from-rose-500 to-rose-400' },
                  ]}
                  total={agg.grossRevenue}
                  formatter={fmtMoney}
                />
              </div>
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Building2} title="Top Performing Outlets" tone="sky" />
              <div className="mt-4 space-y-3">
                {agg.topOutletsByRevenue.length === 0 ? (
                  <EmptyMini message="No approved sheets in this range" />
                ) : (
                  agg.topOutletsByRevenue.map((o, i) => {
                    const max = agg.topOutletsByRevenue[0].revenue || 1;
                    const pct = (o.revenue / max) * 100;
                    return (
                      <div key={o.id}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-700 truncate flex items-center gap-1.5">
                            <span className="grid h-4 w-4 place-items-center rounded bg-slate-100 text-[9px] font-bold text-slate-600">
                              {i + 1}
                            </span>
                            {o.name}
                          </span>
                          <span className="font-bold text-slate-800 whitespace-nowrap ml-2">
                            {fmtMoney(o.revenue)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_COLORS[i % CATEGORY_COLORS.length]}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Cost {fmtMoney(o.cost)} · Margin{' '}
                          {o.revenue > 0 ? Math.round(((o.revenue - o.cost) / o.revenue) * 100) : 0}%
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <HealthCard
              icon={ClipboardList}
              label="Daily Sheets"
              value={`${agg.approvedSheets.length} / ${agg.totalSheets}`}
              sub="Approved / Total"
              tone={agg.pendingSheets.length > 0 ? 'amber' : 'emerald'}
              href="/daily-sheets"
            />
            <HealthCard
              icon={Car}
              label="Car Bookings"
              value={`${agg.carBookingsCount}`}
              sub={`${agg.carOngoing.length} ongoing · ${agg.carPending.length} pending`}
              tone="sky"
              href="/car-hire"
            />
            <HealthCard
              icon={BedDouble}
              label="Hostel Occupancy"
              value={`${agg.occupancyRate}%`}
              sub={`${agg.occupiedBeds} / ${agg.totalBeds} beds`}
              tone={agg.occupancyRate >= 90 ? 'amber' : 'emerald'}
              href="/hostels"
            />
            <HealthCard
              icon={Package}
              label="Low Stock Items"
              value={fmtNum(agg.lowStock.length)}
              sub={agg.lowStock.length ? 'Needs reorder' : 'All healthy'}
              tone={agg.lowStock.length ? 'amber' : 'emerald'}
              href="/inventory"
            />
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: REVENUE
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'revenue' && (
        <div className="space-y-4">
          <div className="card !p-5">
            <SectionTitle icon={ClipboardList} title="Daily Sheet Revenue" tone="emerald"
              action={{ label: 'Manage sheets', href: '/daily-sheets' }} />
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MiniStat label="Revenue"        value={fmtMoney(agg.sheetRevenue)} tone="emerald" />
              <MiniStat label="Taken Value"    value={fmtMoney(agg.sheetTaken)}   tone="slate" />
              <MiniStat label="Cost"           value={fmtMoney(agg.sheetCost)}    tone="rose" />
              <MiniStat label="Leftover Value" value={fmtMoney(agg.sheetBalance)} tone="amber" />
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <StatusTile label="Approved" count={agg.approvedSheets.length} tone="emerald" icon={CheckCircle2} />
              <StatusTile label="Awaiting" count={agg.pendingSheets.length}  tone="sky"     icon={Clock} />
              <StatusTile label="Rejected" count={agg.rejectedSheets.length} tone="rose"    icon={XCircle} />
              <StatusTile label="Open"     count={agg.openSheets.length}     tone="amber"   icon={Activity} />
            </div>
          </div>

          <div className="card !p-5">
            <SectionTitle icon={UtensilsCrossed} title="Meal Plan Subscriptions" tone="sky"
              action={{ label: 'View plans', href: '/subscriptions' }} />
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <MiniStat label="Total subscriptions" value={fmtNum(agg.totalSubs)}      tone="slate" />
              <MiniStat label="Active"              value={fmtNum(agg.activeSubs.length)} tone="emerald" />
              <MiniStat label="Revenue collected"   value={fmtMoney(agg.subsRevenue)}   tone="emerald" />
            </div>
            {Object.keys(agg.subsByMeal).length > 0 && (
              <div className="mt-5 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Plan Mix</div>
                {Object.entries(agg.subsByMeal).map(([key, v], i) => {
                  const max = Math.max(...Object.values(agg.subsByMeal).map((x) => x.count), 1);
                  return (
                    <div key={key}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold text-slate-700">{titleCase(key)}</span>
                        <span className="text-slate-600">
                          {v.count} plan{v.count === 1 ? '' : 's'} · {fmtMoney(v.revenue)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_COLORS[i % CATEGORY_COLORS.length]}`}
                          style={{ width: `${(v.count / max) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card !p-5">
            <SectionTitle icon={Car} title="Car Hire Revenue" tone="rose"
              action={{ label: 'Open car hire', href: '/car-hire' }} />
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <MiniStat label="Revenue"   value={fmtMoney(agg.carRevenue)}        tone="emerald" />
              <MiniStat label="Bookings"  value={fmtNum(agg.carBookingsCount)}    tone="slate" />
              <MiniStat label="Completed" value={fmtNum(agg.carCompleted.length)} tone="emerald" />
              <MiniStat label="Ongoing"   value={fmtNum(agg.carOngoing.length)}   tone="sky" />
            </div>
            {agg.carBookingsCount > 0 && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                    With Driver
                  </div>
                  <div className="text-[14px] font-bold text-slate-800 mt-1">
                    {agg.carBookingsWithDriver} booking{agg.carBookingsWithDriver === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                    Self-Drive
                  </div>
                  <div className="text-[14px] font-bold text-slate-800 mt-1">
                    {agg.carBookingsSelfDrive} booking{agg.carBookingsSelfDrive === 1 ? '' : 's'}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="card !p-5">
            <SectionTitle icon={ShoppingBag} title="Order-Based Revenue" tone="amber"
              action={{ label: 'View orders', href: '/orders' }} />
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <MiniStat label="Orders (range)" value={fmtNum(agg.orderCount)}      tone="slate" />
              <MiniStat label="Completed"      value={fmtNum(agg.ordersCompleted)} tone="emerald" />
              <MiniStat label="Revenue"        value={fmtMoney(agg.orderRevenue)}  tone="emerald" />
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: EXPENSES
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'expenses' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MiniStat label="Total Spent"      value={fmtMoney(agg.expTotal)}    tone="rose" />
            <MiniStat label="Entries"          value={fmtNum(agg.expCount)}      tone="slate" />
            <MiniStat label="Pending Approval" value={fmtMoney(agg.expPending)}  tone="amber" />
            <MiniStat
              label="Avg per Entry"
              value={fmtMoney(agg.expCount ? agg.expTotal / agg.expCount : 0)}
              tone="slate"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={Wallet} title="By Category" tone="rose"
                action={{ label: 'Manage', href: '/expenses' }} />
              <div className="mt-4 space-y-3">
                {agg.categoryList.length === 0 ? (
                  <EmptyMini message="No approved expenses in this range" />
                ) : (
                  agg.categoryList.slice(0, 8).map((c, i) => {
                    const max = agg.categoryList[0].total || 1;
                    const pct = (c.total / max) * 100;
                    const share = agg.expTotal ? (c.total / agg.expTotal) * 100 : 0;
                    return (
                      <div key={c.key}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-700 truncate">{c.label}</span>
                          <span className="font-bold text-slate-800 whitespace-nowrap ml-2">
                            {fmtMoney(c.total)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_COLORS[i % CATEGORY_COLORS.length]}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {share.toFixed(1)}% of total spending
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Building2} title="By Outlet" tone="sky" />
              <div className="mt-4 space-y-3">
                {Object.entries(agg.expByOutlet).length === 0 ? (
                  <EmptyMini message="No expenses logged in this range" />
                ) : (
                  Object.entries(agg.expByOutlet)
                    .map(([id, total]) => ({
                      id,
                      name: outlets.find((o) => String(o.id) === id)?.name ?? 'Unknown outlet',
                      total: total as number,
                    }))
                    .sort((a, b) => b.total - a.total)
                    .map((o, i) => {
                      const max = Math.max(...Object.values(agg.expByOutlet).map((v) => v as number), 1);
                      return (
                        <div key={o.id}>
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-semibold text-slate-700 truncate">{o.name}</span>
                            <span className="font-bold text-slate-800 whitespace-nowrap ml-2">
                              {fmtMoney(o.total)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_COLORS[i % CATEGORY_COLORS.length]}`}
                              style={{ width: `${(o.total / max) * 100}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          </div>

          <div className="card !p-5">
            <SectionTitle icon={DollarSign} title="Payment Method Mix" tone="emerald" />
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              {['cash', 'mobile_money', 'bank', 'voucher'].map((m) => (
                <div key={m} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                    {PAYMENT_LABELS[m]}
                  </div>
                  <div className="text-[14px] font-bold text-slate-800 mt-1">
                    {fmtMoney((agg.paymentMix as any)[m] ?? 0)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: OPERATIONS
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'operations' && (
        <div className="space-y-4">
          <div className="card !p-5">
            <SectionTitle icon={ClipboardList} title="Daily Sheet Pipeline" tone="sky"
              action={{ label: 'Manage', href: '/daily-sheets' }} />
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <MiniStat label="Open"              value={fmtNum(agg.openSheets.length)}     tone="amber" />
              <MiniStat label="Awaiting Approval" value={fmtNum(agg.pendingSheets.length)}  tone="sky" />
              <MiniStat label="Approved"          value={fmtNum(agg.approvedSheets.length)} tone="emerald" />
              <MiniStat label="Rejected"          value={fmtNum(agg.rejectedSheets.length)} tone="rose" />
            </div>

            {agg.totalSheets > 0 && (
              <div className="mt-5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Pipeline Funnel
                </div>
                <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
                  <div className="bg-amber-400" style={{ width: `${(agg.openSheets.length / agg.totalSheets) * 100}%` }} />
                  <div className="bg-sky-500" style={{ width: `${(agg.pendingSheets.length / agg.totalSheets) * 100}%` }} />
                  <div className="bg-emerald-500" style={{ width: `${(agg.approvedSheets.length / agg.totalSheets) * 100}%` }} />
                  <div className="bg-rose-500" style={{ width: `${(agg.rejectedSheets.length / agg.totalSheets) * 100}%` }} />
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={Package} title="Inventory Health" tone="emerald"
                action={{ label: 'Manage', href: '/inventory' }} />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <MiniStat label="Stock Value" value={fmtMoney(agg.stockValue)}    tone="emerald" />
                <MiniStat label="Total Items" value={fmtNum(agg.inventoryCount)}  tone="slate" />
                <MiniStat
                  label="Low Stock"
                  value={fmtNum(agg.lowStock.length)}
                  tone={agg.lowStock.length > 0 ? 'amber' : 'emerald'}
                />
                <MiniStat
                  label="Health"
                  value={agg.inventoryCount > 0
                    ? `${Math.round(((agg.inventoryCount - agg.lowStock.length) / agg.inventoryCount) * 100)}%`
                    : '—'}
                  tone="slate"
                />
              </div>

              {agg.lowStock.length > 0 && (
                <div className="mt-4 rounded-xl bg-amber-50 border border-amber-100 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 mb-1.5 flex items-center gap-1.5">
                    <AlertTriangle className="h-3 w-3" /> Items Needing Reorder
                  </div>
                  <div className="space-y-1">
                    {agg.lowStock.slice(0, 6).map((i) => (
                      <div key={i.id} className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-700 truncate">{i.name}</span>
                        <span className="font-semibold text-amber-700 whitespace-nowrap ml-2">
                          {fmtNum(i.quantity)} / {fmtNum(i.reorder_level)} {i.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Activity} title="Recent Stock Movements" tone="sky"
                action={{ label: 'View log', href: '/inventory' }} />
              <div className="mt-4 max-h-72 overflow-y-auto -mx-1 px-1">
                {invActivity.length === 0 ? (
                  <EmptyMini message="No stock activity in this range" />
                ) : (
                  <div className="space-y-1">
                    {invActivity.slice(0, 10).map((a) => (
                      <div key={a.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-50 transition">
                        <div className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ring-1 ${
                          a.action === 'created' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                          : a.action === 'deleted' ? 'bg-rose-50 text-rose-600 ring-rose-100'
                          : a.delta > 0 ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                          : 'bg-amber-50 text-amber-600 ring-amber-100'
                        }`}>
                          {a.action === 'adjusted' && a.delta > 0 ? <ArrowUpRight className="h-3 w-3" />
                            : a.action === 'adjusted' && a.delta < 0 ? <ArrowDownRight className="h-3 w-3" />
                            : <Activity className="h-3 w-3" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[11px] font-semibold text-slate-800 truncate">{a.item_name}</div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {titleCase(a.action)}
                            {a.delta != null && ` · ${a.delta > 0 ? '+' : ''}${fmtNum(a.delta)}`}
                            {a.user?.full_name && ` · ${a.user.full_name}`}
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-400 whitespace-nowrap">
                          {fmtDate(a.created_at?.slice(0, 10))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: FLEET
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'fleet' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MiniStat label="Total Vehicles"  value={fmtNum(agg.carFleetTotal)}     tone="slate" />
            <MiniStat label="Available"       value={fmtNum(agg.carFleetAvailable)} tone="emerald" />
            <MiniStat label="On Trip"         value={fmtNum(agg.carFleetOnTrip)}    tone="sky" />
            <MiniStat label="Out of Service"  value={fmtNum(agg.carFleetOOS)}       tone={agg.carFleetOOS > 0 ? 'rose' : 'emerald'} />
          </div>

          <div className="card !p-5">
            <SectionTitle icon={Car} title="Fleet Utilisation" tone="sky"
              action={{ label: 'Manage fleet', href: '/car-hire' }} />
            <div className="mt-4 flex items-center gap-4">
              <div className="text-3xl font-extrabold text-slate-900">{agg.fleetUtilization}%</div>
              <div className="flex-1">
                <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      agg.fleetUtilization >= 80
                        ? 'bg-gradient-to-r from-amber-500 to-red-500'
                        : 'bg-gradient-to-r from-sky-500 to-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, agg.fleetUtilization)}%` }}
                  />
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  {agg.carFleetTotal - agg.carFleetAvailable} of {agg.carFleetTotal} vehicles in use or under maintenance
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatusTile label="Pending"   count={agg.carPending.length}   tone="amber"   icon={Clock} />
            <StatusTile label="Confirmed" count={agg.carConfirmed.length} tone="sky"     icon={CheckCircle2} />
            <StatusTile label="Ongoing"   count={agg.carOngoing.length}   tone="sky"     icon={MapPin} />
            <StatusTile label="Completed" count={agg.carCompleted.length} tone="emerald" icon={CheckCircle2} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={TrendingUp} title="Top Vehicles by Revenue" tone="emerald" />
              <div className="mt-4 space-y-3">
                {agg.vehicleUtil.length === 0 ? (
                  <EmptyMini message="No vehicle activity in this range" />
                ) : (
                  agg.vehicleUtil.map((v, i) => {
                    const max = agg.vehicleUtil[0].revenue || 1;
                    return (
                      <div key={v.id}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-700 truncate">
                            {v.plate_no} · {v.make} {v.model}
                          </span>
                          <span className="font-bold text-slate-800 whitespace-nowrap ml-2">
                            {fmtMoney(v.revenue)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_COLORS[i % CATEGORY_COLORS.length]}`}
                            style={{ width: `${(v.revenue / max) * 100}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {v.bookings} booking{v.bookings === 1 ? '' : 's'}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Wrench} title="Maintenance" tone="amber"
                action={{ label: 'Open', href: '/car-hire' }} />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <MiniStat label="Cost in Range"  value={fmtMoney(agg.carMaintCost)}    tone="rose" />
                <MiniStat label="Jobs Completed" value={fmtNum(agg.carMaintCompleted)} tone="emerald" />
                <MiniStat label="Scheduled"      value={fmtNum(agg.carMaintScheduled)} tone="sky" />
                <MiniStat label="Overdue"        value={fmtNum(agg.carMaintOverdue)}   tone={agg.carMaintOverdue > 0 ? 'rose' : 'emerald'} />
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={ShieldAlert} title="Vehicle Issues" tone="rose" />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <MiniStat label="Open"        value={fmtNum(agg.carIssuesOpen)}      tone={agg.carIssuesOpen > 0 ? 'amber' : 'emerald'} />
                <MiniStat label="Critical"    value={fmtNum(agg.carIssuesCritical)}  tone={agg.carIssuesCritical > 0 ? 'rose' : 'emerald'} />
                <MiniStat label="Resolved"    value={fmtNum(agg.carIssuesResolved)}  tone="emerald" />
                <MiniStat label="Repair Cost" value={fmtMoney(agg.carRepairCost)}    tone="rose" />
              </div>

              {Object.keys(agg.carBySeverity).length > 0 && (
                <div className="mt-5 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Severity Mix</div>
                  {['minor', 'moderate', 'major', 'critical'].map((s) => {
                    const count = agg.carBySeverity[s] ?? 0;
                    if (!count) return null;
                    const total = Object.values(agg.carBySeverity).reduce((sum, v) => sum + (v as number), 0);
                    return (
                      <div key={s}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-700">{titleCase(s)}</span>
                          <span className="text-slate-600">
                            {count} · {((count / total) * 100).toFixed(0)}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${
                              s === 'critical' ? 'from-rose-600 to-rose-500'
                              : s === 'major' ? 'from-orange-500 to-orange-400'
                              : s === 'moderate' ? 'from-amber-500 to-amber-400'
                              : 'from-sky-500 to-sky-400'
                            }`}
                            style={{ width: `${(count / total) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Gauge} title="Compliance & Expiry Watch" tone="amber" />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <MiniStat label="Insurance ≤30d"   value={fmtNum(Number(agg.compliance.insurance_expiring ?? 0))} tone="amber" />
                <MiniStat label="Insurance expired" value={fmtNum(Number(agg.compliance.insurance_expired ?? 0))}  tone="rose" />
                <MiniStat label="Fitness ≤30d"     value={fmtNum(Number(agg.compliance.fitness_expiring ?? 0))}    tone="amber" />
                <MiniStat label="Fitness expired"  value={fmtNum(Number(agg.compliance.fitness_expired ?? 0))}     tone="rose" />
                <MiniStat label="Service overdue"  value={fmtNum(Number(agg.compliance.service_overdue ?? 0))}     tone="rose" />
                <MiniStat
                  label="All clear"
                  value={agg.complianceAlerts === 0 ? 'Yes' : 'No'}
                  tone={agg.complianceAlerts === 0 ? 'emerald' : 'rose'}
                />
              </div>

              <div className="mt-4 text-[11px] text-slate-500">
                Vehicles with insurance, fitness, or service due within 30 days, or already past due.
              </div>
            </div>
          </div>

          {carBookingsInRange.length > 0 && (
            <div className="card !p-5">
              <SectionTitle icon={ClipboardList} title="Recent Car Bookings" tone="sky" />
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-[12px]">
                  <thead className="bg-slate-50/70">
                    <tr className="border-b border-slate-100">
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2">Booking #</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Customer</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Vehicle</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2 hidden md:table-cell">Driver</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Status</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {carBookingsInRange
                      .slice()
                      .sort((a, b) => (b.created_at || '') > (a.created_at || '') ? 1 : -1)
                      .slice(0, 10)
                      .map((b) => (
                        <tr key={b.id} className="border-t border-slate-100">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                            {b.booking_no}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 truncate max-w-[160px]">
                            {b.customer_name || b.user?.full_name || '—'}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 truncate max-w-[140px]">
                            {b.vehicle?.plate_no ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 hidden md:table-cell truncate max-w-[140px]">
                            {b.with_driver ? (b.driver_name || b.driver?.full_name || '—') : 'Self-drive'}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`inline-flex items-center rounded-full ring-1 font-bold uppercase tracking-wider px-2 py-0.5 text-[10px] ${
                              b.status === 'completed' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                              : b.status === 'ongoing' ? 'bg-purple-50 text-purple-700 ring-purple-200'
                              : b.status === 'cancelled' ? 'bg-slate-100 text-slate-600 ring-slate-200'
                              : b.status === 'confirmed' ? 'bg-sky-50 text-sky-700 ring-sky-200'
                              : 'bg-amber-50 text-amber-700 ring-amber-200'
                            }`}>
                              {b.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap">
                            {fmtMoney(b.total)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: HOSTELS
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'hostels' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MiniStat label="Hostels"   value={fmtNum(agg.hostelCount)}   tone="slate" />
            <MiniStat label="Occupants" value={fmtNum(agg.occupantCount)} tone="sky" />
            <MiniStat label="Occupancy" value={`${agg.occupancyRate}%`}   tone={agg.occupancyRate >= 90 ? 'amber' : 'emerald'} />
            <MiniStat label="Collected This Month" value={fmtMoney(agg.hostelCollected)} tone="emerald" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={BedDouble} title="Occupancy by Hostel" tone="emerald"
                action={{ label: 'Manage', href: '/hostels' }} />
              <div className="mt-4 space-y-3">
                {hostels.length === 0 ? (
                  <EmptyMini message="No hostels defined" />
                ) : (
                  hostels.map((h) => {
                    const beds = Number(h.total_beds ?? 0);
                    const occ = Number(h.occupied_beds ?? 0);
                    const pct = beds ? (occ / beds) * 100 : 0;
                    return (
                      <div key={h.id}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-700 truncate">
                            {h.name}
                            {!h.is_active && <span className="ml-2 text-[9px] font-bold uppercase text-slate-400">Archived</span>}
                          </span>
                          <span className="text-slate-600 whitespace-nowrap ml-2">{occ} / {beds} beds</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 90
                                ? 'bg-gradient-to-r from-amber-500 to-red-500'
                                : 'bg-gradient-to-r from-sky-500 to-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {pct.toFixed(0)}% occupied · {h.total_rooms} room{h.total_rooms === 1 ? '' : 's'}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Wallet} title="Collection Performance" tone="sky" />
              <div className="mt-4">
                <StackedBar
                  segments={[
                    { label: 'Collected',   value: agg.hostelCollected,   color: 'from-emerald-500 to-emerald-400' },
                    { label: 'Outstanding', value: agg.hostelOutstanding, color: 'from-amber-500 to-amber-400' },
                  ]}
                  total={agg.hostelCollected + agg.hostelOutstanding}
                  formatter={fmtMoney}
                />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <MiniStat label="Collected"   value={fmtMoney(agg.hostelCollected)}   tone="emerald" />
                <MiniStat label="Outstanding" value={fmtMoney(agg.hostelOutstanding)} tone="amber" />
                <MiniStat label="Prepaid"     value={fmtMoney(agg.hostelPrepaid)}     tone="sky" />
              </div>
            </div>
          </div>

          {occupants.filter((o) => Number(o.balance_this_month) > 0).length > 0 && (
            <div className="card !p-5">
              <SectionTitle icon={AlertTriangle} title="Top Outstanding Balances" tone="amber" />
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-[12px]">
                  <thead className="bg-slate-50/70">
                    <tr className="border-b border-slate-100">
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2">Occupant</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Room</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {occupants
                      .filter((o) => Number(o.balance_this_month) > 0)
                      .sort((a, b) => Number(b.balance_this_month) - Number(a.balance_this_month))
                      .slice(0, 8)
                      .map((o) => (
                        <tr key={o.id} className="border-t border-slate-100">
                          <td className="px-4 py-2.5 font-semibold text-slate-800 truncate">{o.user_name}</td>
                          <td className="px-3 py-2.5 text-slate-600">{o.room_number} · {o.hostel_name}</td>
                          <td className="px-3 py-2.5 text-right font-bold text-amber-700 whitespace-nowrap">
                            {fmtMoney(o.balance_this_month)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: INVOICES
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'invoices' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MiniStat label="Total Billed"  value={fmtMoney(agg.invTotal)}   tone="slate" />
            <MiniStat label="Collected"     value={fmtMoney(agg.invPaid)}    tone="emerald" />
            <MiniStat label="Outstanding"   value={fmtMoney(agg.invBal)}     tone="amber" />
            <MiniStat label="Overdue"       value={fmtMoney(agg.invOverdue)} tone="rose" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={Receipt} title="Status Breakdown" tone="sky"
                action={{ label: 'Manage', href: '/invoices' }} />
              <div className="mt-4 space-y-3">
                {Object.entries(agg.invByStatus).length === 0 ? (
                  <EmptyMini message="No invoices in this range" />
                ) : (
                  Object.entries(agg.invByStatus).map(([status, count], i) => {
                    const total = Object.values(agg.invByStatus).reduce((s, v) => s + (v as number), 0);
                    const pct = total ? ((count as number) / total) * 100 : 0;
                    return (
                      <div key={status}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-700">{titleCase(status)}</span>
                          <span className="text-slate-600">{count} · {pct.toFixed(0)}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_COLORS[i % CATEGORY_COLORS.length]}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Wallet} title="Collection Funnel" tone="emerald" />
              <div className="mt-4">
                <StackedBar
                  segments={[
                    { label: 'Collected',   value: agg.invPaid, color: 'from-emerald-500 to-emerald-400' },
                    { label: 'Outstanding', value: agg.invBal,  color: 'from-amber-500 to-amber-400' },
                  ]}
                  total={agg.invTotal}
                  formatter={fmtMoney}
                />
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-600">
                {agg.invTotal > 0 ? (
                  <>
                    <strong className="text-emerald-700">
                      {Math.round((agg.invPaid / agg.invTotal) * 100)}%
                    </strong>{' '}
                    of billed amount collected.
                    {agg.invOverdue > 0 && (
                      <> <strong className="text-rose-700">{fmtMoney(agg.invOverdue)}</strong> overdue.</>
                    )}
                  </>
                ) : 'No invoices in this range.'}
              </div>
            </div>
          </div>

          {invoices.length > 0 && (
            <div className="card !p-5">
              <SectionTitle icon={Receipt} title="Recent Invoices" tone="rose" />
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-[12px]">
                  <thead className="bg-slate-50/70">
                    <tr className="border-b border-slate-100">
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2">Invoice #</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Bill To</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Date</th>
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Status</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Total</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices
                      .slice()
                      .sort((a, b) => (b.invoice_date || '') > (a.invoice_date || '') ? 1 : -1)
                      .slice(0, 10)
                      .map((i) => (
                        <tr key={i.id} className="border-t border-slate-100">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">#{i.invoice_number}</td>
                          <td className="px-3 py-2.5 text-slate-700 truncate max-w-[200px]">{i.bill_to}</td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{fmtDate(i.invoice_date)}</td>
                          <td className="px-3 py-2.5"><InvoiceStatusBadge status={i.status} /></td>
                          <td className="px-3 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap">{fmtMoney(i.total)}</td>
                          <td className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap ${
                            Number(i.balance) > 0 ? 'text-amber-700' : 'text-slate-400'
                          }`}>
                            {Number(i.balance) > 0 ? fmtMoney(i.balance) : '✓'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* FOOTER */}
      <div className="text-center text-[11px] text-slate-400 py-4">
        Report generated from {agg.totalSheets} daily sheets, {agg.expCount} expenses,{' '}
        {agg.invCount} invoices, {agg.inventoryCount} inventory items,{' '}
        {agg.hostelCount} hostels, and {agg.carBookingsCount} car bookings.
      </div>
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
  slate:   { bg: 'bg-slate-50',   text: 'text-slate-600',   ring: 'ring-slate-200',   gradient: 'from-slate-500 to-slate-400' },
};

function ReportKpi({
  label, value, sub, icon: Icon, tone = 'sky', prefix = '',
}: {
  label: string; value: string | number; sub?: string;
  icon: React.ElementType; tone?: keyof typeof TONES; prefix?: string;
}) {
  const t = TONES[tone];
  return (
    <div className="card card-hover relative overflow-hidden !p-4">
      <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-start justify-between relative gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">{label}</div>
          {/* ↓ Amount font reduced from text-2xl to text-base and adds tabular-nums */}
          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums leading-tight break-words">
            {prefix}{value}
          </div>
          {sub && <div className="text-[10px] text-slate-500 mt-0.5 leading-tight break-words">{sub}</div>}
        </div>
        <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

function SectionTitle({
  icon: Icon, title, tone = 'sky', action,
}: {
  icon: React.ElementType; title: string; tone?: string;
  action?: { label: string; href: string };
}) {
  const t = TONES[tone] || TONES.sky;
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className={`grid h-7 w-7 place-items-center rounded-lg ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{title}</div>
      </div>
      {action && (
        <Link href={action.href} className="text-[11px] text-sky-600 font-semibold hover:text-sky-700 inline-flex items-center gap-0.5">
          {action.label} <ChevronRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}

function MiniStat({ label, value, tone = 'slate' }: {
  label: string; value: string; tone?: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky';
}) {
  const toneCls: Record<string, string> = {
    slate:   'text-slate-800',
    emerald: 'text-emerald-700',
    amber:   'text-amber-700',
    rose:    'text-rose-700',
    sky:     'text-sky-700',
  };
  return (
    <div className="rounded-lg bg-slate-50 px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">{label}</div>
      {/* ↓ Value font reduced from text-[14px] to text-[12px] */}
      <div className={`text-[12px] font-bold mt-0.5 tabular-nums break-words ${toneCls[tone]}`}>{value}</div>
    </div>
  );
}

function HealthCard({
  icon: Icon, label, value, sub, tone, href,
}: {
  icon: React.ElementType; label: string; value: string | number;
  sub?: string; tone: keyof typeof TONES; href?: string;
}) {
  const t = TONES[tone];
  const Wrapper: any = href ? Link : 'div';
  return (
    <Wrapper href={href} className={`card !p-4 relative overflow-hidden ${href ? 'card-hover cursor-pointer' : ''}`}>
      <div className={`absolute -right-4 -top-4 h-16 w-16 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-center gap-3 relative">
        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold truncate">{label}</div>
          {/* ↓ Value font reduced from text-[15px] to text-[13px] */}
          <div className="text-[13px] font-bold text-slate-800 tabular-nums break-words">{value}</div>
          {sub && <div className="text-[10px] text-slate-500 truncate">{sub}</div>}
        </div>
      </div>
    </Wrapper>
  );
}

function StatusTile({
  label, count, tone, icon: Icon,
}: {
  label: string; count: number; tone: keyof typeof TONES; icon: React.ElementType;
}) {
  const t = TONES[tone];
  return (
    <div className={`rounded-xl border p-3 flex items-center gap-3 ${t.bg} ring-1 ${t.ring} border-transparent`}>
      <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white ${t.text} shadow-sm`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-slate-600 font-bold truncate">{label}</div>
        {/* ↓ Value font reduced from text-[16px] to text-[14px] */}
        <div className="text-[14px] font-extrabold text-slate-800 tabular-nums">{count}</div>
      </div>
    </div>
  );
}

function StackedBar({
  segments, total, formatter,
}: {
  segments: { label: string; value: number; color: string }[];
  total: number;
  formatter: (n: number) => string;
}) {
  const safeTotal = total || 1;
  return (
    <div className="space-y-3">
      <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
        {segments.map((s) => (
          <div
            key={s.label}
            className={`bg-gradient-to-r ${s.color}`}
            style={{ width: `${(s.value / safeTotal) * 100}%` }}
            title={`${s.label}: ${formatter(s.value)}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {segments.map((s) => {
          const pct = safeTotal > 0 ? (s.value / safeTotal) * 100 : 0;
          return (
            <div key={s.label} className="flex items-center justify-between text-[11px] gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`h-2 w-2 rounded-full bg-gradient-to-r ${s.color} shrink-0`} />
                <span className="text-slate-600 truncate">{s.label}</span>
              </div>
              <div className="text-right whitespace-nowrap min-w-0">
                {/* ↓ Money font reduced to text-[11px] and tabular */}
                <div className="font-bold text-slate-800 text-[11px] tabular-nums truncate">
                  {formatter(s.value)}
                </div>
                <div className="text-[10px] text-slate-400">{pct.toFixed(1)}%</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EmptyMini({ message }: { message: string }) {
  return (
    <div className="py-6 text-center text-slate-400 text-[12px]">{message}</div>
  );
}

function InvoiceStatusBadge({ status }: { status: string }) {
  const map: Record<string, { cls: string; label: string }> = {
    issued:    { cls: 'bg-sky-50 text-sky-700 ring-sky-200',            label: 'Issued' },
    paid:      { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', label: 'Paid' },
    cancelled: { cls: 'bg-slate-100 text-slate-600 ring-slate-200',      label: 'Cancelled' },
  };
  const cfg = map[status] ?? map.issued;
  return (
    <span className={`inline-flex items-center rounded-full ring-1 font-bold uppercase tracking-wider px-2 py-0.5 text-[10px] ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}