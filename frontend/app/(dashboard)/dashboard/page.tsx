'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  ClipboardList, ShoppingBag, UtensilsCrossed, Receipt, Home, Car,
  Package, Users, BarChart3, Wallet, TrendingUp, TrendingDown,
  AlertTriangle, Clock, CheckCircle2, ArrowRight, Loader2,
  RefreshCw, Sparkles, Building2, DollarSign, Calendar,
  BedDouble, ChefHat, ShieldCheck, ShieldAlert, Wrench,
  MapPin, Gauge, Bell,
} from 'lucide-react';
import { api } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate, fmtDateTime } from '@/lib/dates';
import { getUser, User } from '@/lib/auth';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
type AnyObj = Record<string, any>;

interface CarHireStats {
  vehicles?:   { total?: number; available?: number; on_trip?: number; maintenance?: number; out_of_service?: number };
  bookings?:   { total?: number; pending?: number; confirmed?: number; ongoing?: number; completed?: number; cancelled?: number };
  issues?:     { open?: number; critical?: number; major?: number };
  maintenance?: { scheduled?: number; in_progress?: number; overdue?: number };
  compliance?: {
    insurance_expiring?: number;
    insurance_expired?: number;
    fitness_expiring?: number;
    fitness_expired?: number;
    service_overdue?: number;
  };
  revenue?: { total?: number; this_month?: number };
}

interface OnlineSummary {
  subscriptions: { count: number; revenue: number };
  hostel:        { count: number; revenue: number };
  orders:        { count: number; revenue: number };
  total:         { count: number; revenue: number };
}

interface RecentOnline {
  type: string;
  customer: string | null;
  reference: string;
  amount: number;
  at: string | null;
  currency: string;
}

interface RecentDownload {
  id: number;
  user: string;
  role: string;
  reports: string[];
  format: string;
  file_name: string;
  rows_count: number;
  created_at: string | null;
}

interface NewOrdersResponse {
  count: number;
  items: Array<{
    id: number;
    order_no: string;
    status: string;
    total: number;
    currency: string;
    customer: string;
    outlet: { id: number; name: string } | null;
    items: number;
    created_at: string | null;
  }>;
}

/* ══════════════════════════════════════════════════════════════════════
   HELPERS
   ══════════════════════════════════════════════════════════════════════ */
const asArray = (data: any): AnyObj[] =>
  Array.isArray(data) ? data : (data?.data ?? []);

const greetingFor = (hour: number) => {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function DashboardPage() {
  const [me, setMe] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  /* Deferred client-only time values */
  const [today, setToday]             = useState<string>('');
  const [monthISO, setMonthISO]       = useState<string>('');
  const [greeting, setGreeting]       = useState<string>('Welcome');
  const [displayDate, setDisplayDate] = useState<string>('');

  /* Data buckets */
  const [orders, setOrders]           = useState<AnyObj[]>([]);
  const [subscriptions, setSubscriptions] = useState<AnyObj[]>([]);
  const [sheets, setSheets]           = useState<AnyObj[]>([]);
  const [invoices, setInvoices]       = useState<AnyObj[]>([]);
  const [hostels, setHostels]         = useState<AnyObj[]>([]);
  const [occupants, setOccupants]     = useState<AnyObj[]>([]);
  const [bookings, setBookings]       = useState<AnyObj[]>([]);
  const [inventory, setInventory]     = useState<AnyObj[]>([]);
  const [expenseStats, setExpenseStats] = useState<AnyObj | null>(null);
  const [expenses, setExpenses]       = useState<AnyObj[]>([]);
  const [carStats, setCarStats]       = useState<CarHireStats | null>(null);
  const [carBookings, setCarBookings] = useState<AnyObj[]>([]);
  const [carIssues, setCarIssues]     = useState<AnyObj[]>([]);
  const [carMaintenance, setCarMaintenance] = useState<AnyObj[]>([]);

  /* Online + new-orders */
  const [onlineSummary, setOnlineSummary] = useState<OnlineSummary | null>(null);
  const [recentOnline, setRecentOnline]   = useState<RecentOnline[]>([]);
  const [recentDownloads, setRecentDownloads] = useState<RecentDownload[]>([]);
  const [newOrders, setNewOrders] = useState<NewOrdersResponse | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);

    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');

    setToday(`${y}-${m}-${day}`);
    setMonthISO(`${y}-${m}-01`);
    setGreeting(greetingFor(d.getHours()));
    setDisplayDate(
      d.toLocaleDateString('en-GB', {
        weekday: 'long', day: 'numeric', month: 'short',
      })
    );
  }, []);

  const isManager  = me && ['admin', 'coo', 'manager'].includes(me.role);
  const isChef     = me && ['chef', 'baker'].includes(me.role);
  const isDriver   = me && me.role === 'driver';
  const isCustomer = me && me.role === 'customer';

  /* ══════════════════════════════════════════════════════════════════
     NEW ORDERS — poll every 30s
     ══════════════════════════════════════════════════════════════════ */
  const loadNewOrders = useCallback(async () => {
    if (!me || isDriver) return;
    try {
      const { data } = await api.get<NewOrdersResponse>('/reports/new-orders');
      setNewOrders(data);
    } catch { /* silent */ }
  }, [me, isDriver]);

  useEffect(() => {
    if (!me || isDriver) return;
    loadNewOrders();

    pollRef.current = setInterval(loadNewOrders, 30_000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [me, isDriver, loadNewOrders]);

  /* ══════════════════════════════════════════════════════════════════
     MAIN LOAD
     ══════════════════════════════════════════════════════════════════ */
  const load = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    try {
      const common: Promise<any>[] = [
        api.get('/orders').catch(() => ({ data: [] })),
        api.get('/subscriptions').catch(() => ({ data: [] })),
        api.get('/car-bookings').catch(() => ({ data: [] })),
      ];

      const managerCalls: Promise<any>[] = isManager
        ? [
            api.get('/daily-sheets').catch(() => ({ data: [] })),
            api.get('/invoices').catch(() => ({ data: [] })),
            api.get('/hostel-management').catch(() => ({ data: [] })),
            api.get('/hostel-management/occupants').catch(() => ({ data: [] })),
            api.get('/inventory').catch(() => ({ data: [] })),
            api.get('/expenses/stats').catch(() => ({ data: null })),
            api.get('/expenses', { params: { status: 'pending' } }).catch(() => ({ data: [] })),
            api.get('/car-hire/stats').catch(() => ({ data: null })),
            api.get('/vehicle-issues', { params: { status: 'open' } }).catch(() => ({ data: [] })),
            api.get('/vehicle-maintenance', { params: { status: 'scheduled' } }).catch(() => ({ data: [] })),
          ]
        : [];

      const chefCalls: Promise<any>[] = isChef
        ? [
            api.get('/daily-sheets').catch(() => ({ data: [] })),
            api.get('/inventory').catch(() => ({ data: [] })),
          ]
        : [];

      const customerCalls: Promise<any>[] = isCustomer
        ? [api.get('/hostel-bookings').catch(() => ({ data: [] }))]
        : [];

      const [ordersR, subsR, carBookingsR, ...rest] = await Promise.all([
        ...common,
        ...managerCalls,
        ...chefCalls,
        ...customerCalls,
      ]);

      setOrders(asArray(ordersR.data));
      setSubscriptions(asArray(subsR.data));
      setCarBookings(asArray(carBookingsR.data));

      let idx = 0;
      if (isManager) {
        setSheets(asArray(rest[idx++]?.data));
        setInvoices(asArray(rest[idx++]?.data));
        setHostels(asArray(rest[idx++]?.data));
        setOccupants(asArray(rest[idx++]?.data));
        setInventory(asArray(rest[idx++]?.data));
        setExpenseStats(rest[idx++]?.data ?? null);
        setExpenses(asArray(rest[idx++]?.data));
        setCarStats(rest[idx++]?.data ?? null);
        setCarIssues(asArray(rest[idx++]?.data));
        setCarMaintenance(asArray(rest[idx++]?.data));
      } else if (isChef) {
        setSheets(asArray(rest[idx++]?.data));
        setInventory(asArray(rest[idx++]?.data));
      } else if (isCustomer) {
        setBookings(asArray(rest[idx++]?.data));
      }

      /* Online + downloads — managers only */
      if (isManager) {
        try {
          const { data } = await api.get('/reports/online-activity');
          setOnlineSummary(data?.summary ?? null);
          setRecentOnline(Array.isArray(data?.recent) ? data.recent : []);
          setRecentDownloads(Array.isArray(data?.recent_downloads) ? data.recent_downloads : []);
        } catch { /* silent */ }
      }
    } catch {
      /* best-effort */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [me, isManager, isChef, isCustomer]);

  useEffect(() => {
    if (me) load();
  }, [me, load]);

  const refresh = () => {
    setRefreshing(true);
    load();
    loadNewOrders();
  };

  /* ══════════════════════════════════════════════════════════════════
     METRICS
     ══════════════════════════════════════════════════════════════════ */
  const metrics = useMemo(() => {
    const openOrders = orders.filter((o) =>
      ['pending', 'preparing', 'ready', 'in_progress'].includes(o.status)
    ).length;
    const todayOrders = today
      ? orders.filter((o) => (o.created_at || '').slice(0, 10) === today).length
      : 0;

    const activeSubs  = subscriptions.filter((s) => s.status === 'active').length;
    const subsRevenue = subscriptions.reduce((s, x) => s + Number(x.amount_paid ?? 0), 0);

    const openSheets     = sheets.filter((s) => s.status === 'open').length;
    const pendingSheets  = sheets.filter((s) => s.status === 'submitted').length;
    const rejectedSheets = sheets.filter((s) => s.status === 'rejected').length;
    const todaySheet     = today ? sheets.find((s) => s.sheet_date === today) : null;
    const monthRevenue   = monthISO
      ? sheets
          .filter((s) => s.status === 'approved' && (s.sheet_date || '') >= monthISO)
          .reduce((sum, s) => sum + Number(s.total_revenue ?? 0), 0)
      : 0;

    const invoiceTotals = invoices.reduce(
      (acc, i) => {
        const total = Number(i.total ?? 0);
        const paid  = Number(i.amount_paid ?? 0);
        const bal   = Number(i.balance ?? Math.max(0, total - paid));
        acc.total += total;
        acc.paid  += paid;
        acc.outstanding += bal;
        if (i.status !== 'paid' && i.status !== 'cancelled') acc.overdue += bal;
        return acc;
      },
      { total: 0, paid: 0, outstanding: 0, overdue: 0 }
    );
    const invoiceCount = invoices.length;

    const totalBeds     = hostels.reduce((s, h) => s + Number(h.total_beds ?? 0), 0);
    const occupiedBeds  = hostels.reduce((s, h) => s + Number(h.occupied_beds ?? 0), 0);
    const occupancyRate = totalBeds ? Math.round((occupiedBeds / totalBeds) * 100) : 0;
    const hostelCollected = occupants.reduce((s, o) => s + Number(o.paid_this_month ?? 0), 0);
    const hostelOutstanding = occupants.reduce((s, o) => s + Number(o.balance_this_month ?? 0), 0);

    const expenseThisMonth = Number(expenseStats?.this_month ?? 0);
    const expensePending   = Number(expenseStats?.pending ?? 0);

    const lowStock = inventory.filter((i) => Number(i.quantity) <= Number(i.reorder_level));

    const fleetTotal      = carStats?.vehicles?.total ?? 0;
    const fleetAvailable  = carStats?.vehicles?.available ?? 0;
    const fleetOnTrip     = carStats?.vehicles?.on_trip ?? 0;
    const fleetMaint      = carStats?.vehicles?.maintenance ?? 0;
    const fleetOOS        = carStats?.vehicles?.out_of_service ?? 0;

    const bookingsPending   = carStats?.bookings?.pending ?? 0;
    const bookingsConfirmed = carStats?.bookings?.confirmed ?? 0;
    const bookingsOngoing   = carStats?.bookings?.ongoing ?? 0;
    const bookingsCompleted = carStats?.bookings?.completed ?? 0;

    const carRevenueMonth = Number(carStats?.revenue?.this_month ?? 0);
    const carRevenueTotal = Number(carStats?.revenue?.total ?? 0);

    const carIssuesOpen     = carStats?.issues?.open ?? 0;
    const carIssuesCritical = carStats?.issues?.critical ?? 0;
    const carIssuesMajor    = carStats?.issues?.major ?? 0;

    const maintenanceScheduled = carStats?.maintenance?.scheduled ?? 0;
    const maintenanceOverdue   = carStats?.maintenance?.overdue ?? 0;

    const complianceAlerts =
      (carStats?.compliance?.insurance_expiring ?? 0) +
      (carStats?.compliance?.insurance_expired ?? 0) +
      (carStats?.compliance?.fitness_expiring ?? 0) +
      (carStats?.compliance?.fitness_expired ?? 0) +
      (carStats?.compliance?.service_overdue ?? 0);

    const myCarBookings = carBookings.filter((b) =>
      isDriver   ? b.driver?.id === me?.id || b.driver_name?.toLowerCase().includes((me?.full_name || '').toLowerCase())
      : isCustomer ? b.user?.id === me?.id
      : true
    );
    const myUpcoming = myCarBookings.filter((b) =>
      ['pending', 'confirmed', 'ongoing'].includes(b.status)
    ).length;

    const revenueTotal = monthRevenue + hostelCollected + carRevenueMonth;
    const netThisMonth = revenueTotal - expenseThisMonth;

    const onlineRevenue = onlineSummary?.total?.revenue ?? 0;

    return {
      openOrders, todayOrders,
      activeSubs, subsRevenue,
      openSheets, pendingSheets, rejectedSheets, todaySheet, monthRevenue,
      invoiceTotals, invoiceCount,
      totalBeds, occupiedBeds, occupancyRate, hostelCollected, hostelOutstanding,
      expenseThisMonth, expensePending,
      lowStock,
      fleetTotal, fleetAvailable, fleetOnTrip, fleetMaint, fleetOOS,
      bookingsPending, bookingsConfirmed, bookingsOngoing, bookingsCompleted,
      carRevenueMonth, carRevenueTotal,
      carIssuesOpen, carIssuesCritical, carIssuesMajor,
      maintenanceScheduled, maintenanceOverdue,
      complianceAlerts,
      myUpcoming,
      revenueTotal, netThisMonth,
      onlineRevenue,
    };
  }, [
    today, monthISO, orders, subscriptions, sheets, invoices, hostels,
    occupants, inventory, expenseStats, carStats, carBookings, me,
    isDriver, isCustomer, onlineSummary,
  ]);

  /* ══════════════════════════════════════════════════════════════════
     ACTIVITY
     ══════════════════════════════════════════════════════════════════ */
  const activity = useMemo(() => {
    const feed: Array<{
      id: string; kind: string; title: string; sub: string;
      date: string; tone: 'sky' | 'emerald' | 'amber' | 'rose'; href?: string;
    }> = [];

    if (isManager || isChef) {
      sheets.slice(0, 3).forEach((s) => {
        const tone: any =
          s.status === 'approved' ? 'emerald'
          : s.status === 'rejected' ? 'rose'
          : s.status === 'submitted' ? 'sky'
          : 'amber';
        feed.push({
          id: `sheet-${s.id}`,
          kind: 'Daily Sheet',
          title: `${s.outlet?.name ?? 'Outlet'} · ${s.status}`,
          sub: `Revenue ${fmtMoney(s.total_revenue ?? 0)}`,
          date: s.sheet_date,
          tone,
          href: '/daily-sheets',
        });
      });
    }

    if (isManager) {
      expenses.slice(0, 2).forEach((e) => {
        feed.push({
          id: `exp-${e.id}`,
          kind: 'Expense',
          title: e.description,
          sub: `${e.outlet?.name ?? 'Outlet'} · ${fmtMoney(e.amount)}`,
          date: e.expense_date,
          tone: 'amber',
          href: '/expenses',
        });
      });

      /* Recent report downloads */
      recentDownloads.slice(0, 2).forEach((d) => {
        feed.push({
          id: `dl-${d.id}`,
          kind: 'Report',
          title: `Report downloaded · ${d.reports.slice(0, 2).join(', ')}${d.reports.length > 2 ? ` +${d.reports.length - 2}` : ''}`,
          sub: `${d.user} · ${d.format.toUpperCase()} · ${d.rows_count} rows`,
          date: (d.created_at || '').slice(0, 10),
          tone: 'sky',
          href: '/reports',
        });
      });
    }

    carBookings.slice(0, 4).forEach((b) => {
      const tone: any =
        b.status === 'completed' ? 'emerald'
        : b.status === 'cancelled' ? 'rose'
        : b.status === 'ongoing' ? 'sky'
        : 'amber';
      feed.push({
        id: `carbk-${b.id}`,
        kind: 'Booking',
        title: `Car booking · ${b.booking_no}`,
        sub: `${b.customer_name || b.user?.full_name || '—'} · ${b.vehicle?.plate_no || '—'}`,
        date: (b.created_at || '').slice(0, 10),
        tone,
        href: '/car-hire',
      });
    });

    if (isManager) {
      carIssues.slice(0, 2).forEach((i) => {
        feed.push({
          id: `carissue-${i.id}`,
          kind: 'Issue',
          title: `Car issue · ${i.title}`,
          sub: `${i.vehicle?.plate_no || '—'} · ${i.severity}`,
          date: (i.created_at || '').slice(0, 10),
          tone: i.severity === 'critical' ? 'rose' : 'amber',
          href: '/car-hire',
        });
      });
    }

    orders.slice(0, 3).forEach((o) => {
      feed.push({
        id: `ord-${o.id}`,
        kind: 'Order',
        title: `Order #${o.id} · ${o.status}`,
        sub: o.customer_name || o.user?.full_name || 'Customer',
        date: (o.created_at || '').slice(0, 10),
        tone: 'sky',
        href: '/orders',
      });
    });

    return feed
      .filter((x) => x.date)
      .sort((a, b) => (b.date > a.date ? 1 : -1))
      .slice(0, 8);
  }, [sheets, expenses, orders, carBookings, carIssues, isManager, isChef, recentDownloads]);

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  if (!me || loading) {
    return (
      <div className="grid place-items-center py-24">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
          <span className="text-sm text-slate-500">Loading dashboard…</span>
        </div>
      </div>
    );
  }

  const newOrdersCount = newOrders?.count ?? 0;
  const showOrdersBanner = newOrdersCount > 0 && (isManager || isChef || isCustomer);

  return (
    <div className="animate-fade-up space-y-5 sm:space-y-6">

      {/* ══════════════════════════════════════════════════════════════
         NEW ORDERS BANNER
         ══════════════════════════════════════════════════════════════ */}
      {showOrdersBanner && (
        <Link
          href="/orders"
          className="block rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-4 sm:p-5 text-white shadow-lg shadow-orange-500/25 hover:shadow-xl transition group"
        >
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="relative shrink-0">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-white/20 backdrop-blur-sm ring-1 ring-white/30">
                <Bell className="h-5 w-5" />
              </div>
              <span className="absolute -top-1 -right-1 grid h-6 min-w-[24px] place-items-center rounded-full bg-white text-orange-600 text-[11px] font-extrabold px-1.5 shadow-md animate-pulse">
                {newOrdersCount > 99 ? '99+' : newOrdersCount}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] sm:text-[16px] font-extrabold leading-tight">
                {newOrdersCount === 1 ? '1 new order waiting' : `${newOrdersCount} new orders waiting`}
              </div>
              <div className="text-[12px] sm:text-[13px] text-white/85 mt-0.5">
                {isCustomer
                  ? 'You have paid orders in progress'
                  : isChef
                    ? 'Your outlet has orders waiting to be claimed'
                    : 'Orders across outlets waiting to be picked up'}
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 group-hover:translate-x-1 transition-transform" />
          </div>

          {/* Tiny preview row */}
          {newOrders?.items && newOrders.items.length > 0 && (
            <div className="mt-3 pt-3 border-t border-white/20 flex flex-wrap gap-1.5">
              {newOrders.items.slice(0, 3).map((o) => (
                <span
                  key={o.id}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 backdrop-blur-sm px-2 py-1 text-[10.5px] font-bold"
                >
                  <span className="font-mono">{o.order_no}</span>
                  <span className="opacity-80">·</span>
                  <span>{fmtMoney(o.total)}</span>
                </span>
              ))}
              {newOrdersCount > 3 && (
                <span className="inline-flex items-center rounded-lg bg-white/15 backdrop-blur-sm px-2 py-1 text-[10.5px] font-bold">
                  +{newOrdersCount - 3} more
                </span>
              )}
            </div>
          )}
        </Link>
      )}

      {/* ══════════════════════════════════════════════════════════════
         HERO
         ══════════════════════════════════════════════════════════════ */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-sky-500 via-sky-600 to-emerald-600 p-5 sm:p-6 lg:p-8 text-white shadow-xl shadow-sky-500/20">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -right-8 bottom-0 h-40 w-40 rounded-full bg-emerald-400/20 blur-xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-white/70 font-bold">
              {greeting}
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight truncate">
              {me.full_name.split(' ')[0]}
            </h1>
            <div className="mt-2 text-[12px] sm:text-[13px] text-white/85 max-w-xl leading-relaxed">
              {isCustomer
                ? 'Track your meal plans, orders, hostel room and car bookings — all in one place.'
                : isChef
                  ? 'Your kitchen at a glance — the open sheet, stock alerts, and pending submissions.'
                  : isDriver
                    ? 'Your upcoming trips and vehicle assignments.'
                    : 'Everything happening across outlets, kitchens, hostels, car hire, and finance — one screen.'}
            </div>
          </div>

          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={refresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur px-3.5 py-2 text-[12px] font-semibold transition disabled:opacity-60 shrink-0"
            >
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </button>
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-white/15 backdrop-blur px-3.5 py-2 text-[12px] font-semibold">
              <Calendar className="h-3.5 w-3.5" />
              {displayDate || '—'}
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
         MANAGER KPI STRIP
         ══════════════════════════════════════════════════════════════ */}
      {isManager && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Revenue · This Month"
            value={fmtMoney(metrics.revenueTotal)}
            sub={`Sheets ${fmtMoney(metrics.monthRevenue)} · Car ${fmtMoney(metrics.carRevenueMonth)}`}
            icon={TrendingUp}
            tone="emerald"
          />
          <KpiCard
            label="Expenses · This Month"
            value={fmtMoney(metrics.expenseThisMonth)}
            sub={metrics.expensePending > 0 ? `${fmtMoney(metrics.expensePending)} pending approval` : 'All settled'}
            icon={Wallet}
            tone="rose"
          />
          <KpiCard
            label="Net Position"
            value={fmtMoney(Math.abs(metrics.netThisMonth))}
            sub={metrics.netThisMonth >= 0 ? 'Above break-even' : 'Below break-even'}
            icon={metrics.netThisMonth >= 0 ? TrendingUp : TrendingDown}
            tone={metrics.netThisMonth >= 0 ? 'emerald' : 'amber'}
            prefix={metrics.netThisMonth < 0 ? '−' : ''}
          />
          <KpiCard
            label="Sheets Awaiting Approval"
            value={fmtNum(metrics.pendingSheets)}
            sub={metrics.pendingSheets > 0 ? 'Manager action needed' : 'All reviewed'}
            icon={ShieldCheck}
            tone={metrics.pendingSheets > 0 ? 'amber' : 'emerald'}
            href="/daily-sheets"
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         ONLINE ACTIVITY (managers only)
         ══════════════════════════════════════════════════════════════ */}
      {isManager && onlineSummary && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Online Revenue"
            value={fmtMoney(onlineSummary.total.revenue)}
            sub={`${onlineSummary.total.count} transaction${onlineSummary.total.count === 1 ? '' : 's'} via PayChangu`}
            icon={Sparkles}
            tone="emerald"
            href="/reports"
          />
          <KpiCard
            label="Online Meal Plans"
            value={fmtMoney(onlineSummary.subscriptions.revenue)}
            sub={`${onlineSummary.subscriptions.count} subscription${onlineSummary.subscriptions.count === 1 ? '' : 's'}`}
            icon={UtensilsCrossed}
            tone="sky"
            href="/subscriptions"
          />
          <KpiCard
            label="Online Hostel Payments"
            value={fmtMoney(onlineSummary.hostel.revenue)}
            sub={`${onlineSummary.hostel.count} payment${onlineSummary.hostel.count === 1 ? '' : 's'}`}
            icon={BedDouble}
            tone="amber"
            href="/hostels"
          />
          <KpiCard
            label="Online Food Orders"
            value={fmtMoney(onlineSummary.orders.revenue)}
            sub={`${onlineSummary.orders.count} order${onlineSummary.orders.count === 1 ? '' : 's'}`}
            icon={ShoppingBag}
            tone="rose"
            href="/orders"
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         CAR HIRE KPI STRIP (manager)
         ══════════════════════════════════════════════════════════════ */}
      {isManager && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Fleet Available"
            value={`${metrics.fleetAvailable} / ${metrics.fleetTotal}`}
            sub={`${metrics.fleetOnTrip} on trip · ${metrics.fleetMaint} in service`}
            icon={Car}
            tone="sky"
            href="/car-hire"
          />
          <KpiCard
            label="Active Car Bookings"
            value={fmtNum(metrics.bookingsPending + metrics.bookingsConfirmed + metrics.bookingsOngoing)}
            sub={`${metrics.bookingsPending} pending · ${metrics.bookingsOngoing} ongoing`}
            icon={ClipboardList}
            tone="amber"
            href="/car-hire"
          />
          <KpiCard
            label="Car Hire Revenue"
            value={fmtMoney(metrics.carRevenueMonth)}
            sub={`Lifetime ${fmtMoney(metrics.carRevenueTotal)}`}
            icon={DollarSign}
            tone="emerald"
            href="/car-hire"
          />
          <KpiCard
            label="Compliance Warnings"
            value={fmtNum(metrics.complianceAlerts)}
            sub={
              metrics.complianceAlerts > 0
                ? 'Insurance / fitness / service'
                : 'All vehicles compliant'
            }
            icon={ShieldAlert}
            tone={
              (carStats?.compliance?.insurance_expired ?? 0) > 0 ||
              (carStats?.compliance?.fitness_expired ?? 0) > 0
                ? 'rose'
                : metrics.complianceAlerts > 0 ? 'amber' : 'emerald'
            }
            href="/car-hire"
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         CHEF KPI STRIP
         ══════════════════════════════════════════════════════════════ */}
      {isChef && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Today's Sheet"
            value={metrics.todaySheet ? (metrics.todaySheet.status || 'open').toUpperCase() : 'None'}
            sub={metrics.todaySheet
              ? `Revenue ${fmtMoney(metrics.todaySheet.total_revenue ?? 0)}`
              : 'Start your day sheet'}
            icon={ClipboardList}
            tone={metrics.todaySheet?.status === 'approved' ? 'emerald' : 'sky'}
          />
          <KpiCard
            label="Open Sheets"
            value={fmtNum(metrics.openSheets)}
            sub={`${metrics.pendingSheets} awaiting approval`}
            icon={Clock}
            tone={metrics.pendingSheets > 0 ? 'amber' : 'sky'}
          />
          <KpiCard
            label="Stock Alerts"
            value={fmtNum(metrics.lowStock.length)}
            sub={metrics.lowStock.length ? 'Items need reorder' : 'All healthy'}
            icon={AlertTriangle}
            tone={metrics.lowStock.length ? 'amber' : 'emerald'}
          />
          <KpiCard
            label="Kitchen Queue"
            value={fmtNum(metrics.openOrders)}
            sub="Open orders"
            icon={ChefHat}
            tone="sky"
            href="/orders"
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         CUSTOMER KPI STRIP
         ══════════════════════════════════════════════════════════════ */}
      {isCustomer && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Active Meal Plans"
            value={fmtNum(metrics.activeSubs)}
            sub="Subscriptions running"
            icon={UtensilsCrossed}
            tone="emerald"
          />
          <KpiCard
            label="My Orders"
            value={fmtNum(orders.length)}
            sub={`${metrics.openOrders} in progress`}
            icon={ShoppingBag}
            tone="sky"
          />
          <KpiCard
            label="My Car Bookings"
            value={fmtNum(metrics.myUpcoming)}
            sub={`${carBookings.length} total`}
            icon={Car}
            tone="amber"
            href="/car-hire"
          />
          <KpiCard
            label="Total Paid"
            value={fmtMoney(metrics.subsRevenue)}
            sub="Across all plans"
            icon={DollarSign}
            tone="emerald"
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         DRIVER KPI STRIP
         ══════════════════════════════════════════════════════════════ */}
      {isDriver && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Assigned Trips" value={fmtNum(metrics.myUpcoming)} icon={Car} tone="sky" href="/car-hire" />
          <KpiCard label="Total Bookings" value={fmtNum(carBookings.length)} icon={Calendar} tone="emerald" />
          <KpiCard label="Completed" value={fmtNum(metrics.bookingsCompleted)} icon={CheckCircle2} tone="emerald" />
          <KpiCard label="Fleet Trips Today" value={fmtNum(metrics.fleetOnTrip)} icon={MapPin} tone="sky" />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         CAR HIRE OPERATIONS SNAPSHOT (manager)
         ══════════════════════════════════════════════════════════════ */}
      {isManager && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="card !p-5">
            <SectionHeader icon={Car} title="Fleet Status" href="/car-hire" tone="sky" />
            <div className="mt-4 space-y-3">
              <FleetRow label="Available"      value={metrics.fleetAvailable}  total={metrics.fleetTotal} tone="emerald" />
              <FleetRow label="On Trip"        value={metrics.fleetOnTrip}     total={metrics.fleetTotal} tone="sky" />
              <FleetRow label="Maintenance"    value={metrics.fleetMaint}      total={metrics.fleetTotal} tone="amber" />
              <FleetRow label="Out of Service" value={metrics.fleetOOS}        total={metrics.fleetTotal} tone="rose" />
            </div>
          </div>

          <div className="card !p-5">
            <SectionHeader icon={ClipboardList} title="Car Bookings" href="/car-hire" tone="amber" />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <MiniStat label="Pending"   value={fmtNum(metrics.bookingsPending)}   tone="amber" />
              <MiniStat label="Confirmed" value={fmtNum(metrics.bookingsConfirmed)} tone="sky" />
              <MiniStat label="Ongoing"   value={fmtNum(metrics.bookingsOngoing)}   tone="slate" />
              <MiniStat label="Completed" value={fmtNum(metrics.bookingsCompleted)} tone="emerald" />
            </div>
          </div>

          <div className="card !p-5">
            <SectionHeader icon={ShieldAlert} title="Fleet Health" href="/car-hire" tone="rose" />
            <div className="mt-4 space-y-3">
              <RowItem label="Open issues" value={fmtNum(metrics.carIssuesOpen)} tone={metrics.carIssuesOpen > 0 ? 'amber' : 'emerald'} icon={AlertTriangle} />
              <RowItem label="Critical issues" value={fmtNum(metrics.carIssuesCritical)} tone={metrics.carIssuesCritical > 0 ? 'rose' : 'emerald'} icon={ShieldAlert} />
              <RowItem label="Scheduled maintenance" value={fmtNum(metrics.maintenanceScheduled)} tone="sky" icon={Wrench} />
              <RowItem label="Overdue maintenance" value={fmtNum(metrics.maintenanceOverdue)} tone={metrics.maintenanceOverdue > 0 ? 'rose' : 'emerald'} icon={Clock} />
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         MANAGER BREAKDOWN ROW
         ══════════════════════════════════════════════════════════════ */}
      {isManager && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card !p-5">
              <SectionHeader icon={Receipt} title="Invoices" href="/invoices" tone="sky" />
              <div className="mt-3 grid grid-cols-2 gap-3">
                <MiniStat label="Total billed" value={fmtMoney(metrics.invoiceTotals.total)} tone="slate" />
                <MiniStat label="Collected"    value={fmtMoney(metrics.invoiceTotals.paid)} tone="emerald" />
                <MiniStat label="Outstanding"  value={fmtMoney(metrics.invoiceTotals.outstanding)} tone="amber" />
                <MiniStat label="Overdue"      value={fmtMoney(metrics.invoiceTotals.overdue)} tone="rose" />
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                <span>{metrics.invoiceCount} invoice{metrics.invoiceCount === 1 ? '' : 's'}</span>
                <Link href="/invoices" className="text-sky-600 font-semibold hover:text-sky-700">
                  Manage →
                </Link>
              </div>
            </div>

            <div className="card !p-5">
              <SectionHeader icon={BedDouble} title="Hostels" href="/hostels" tone="emerald" />
              <div className="mt-3">
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">{metrics.occupancyRate}%</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {metrics.occupiedBeds} / {metrics.totalBeds} beds occupied
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500 font-bold">Collected</div>
                    <div className="text-[13px] font-bold text-emerald-700 tabular-nums">{fmtMoney(metrics.hostelCollected)}</div>
                  </div>
                </div>
                <div className="mt-4 h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      metrics.occupancyRate >= 90
                        ? 'bg-gradient-to-r from-amber-500 to-red-500'
                        : 'bg-gradient-to-r from-sky-500 to-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, metrics.occupancyRate)}%` }}
                  />
                </div>
                {metrics.hostelOutstanding > 0 && (
                  <div className="mt-3 text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 ring-1 ring-amber-100">
                    <AlertTriangle className="inline h-3 w-3 mr-1" />
                    {fmtMoney(metrics.hostelOutstanding)} outstanding this month
                  </div>
                )}
              </div>
            </div>

            <div className="card !p-5">
              <SectionHeader icon={Wallet} title="Top Expense Categories" href="/expenses" tone="rose" />
              <div className="mt-3 space-y-2">
                {(expenseStats?.by_category ?? []).slice(0, 4).map((c: any) => {
                  const max = Math.max(
                    ...(expenseStats?.by_category ?? []).map((x: any) => x.total),
                    1
                  );
                  const pct = (c.total / max) * 100;
                  return (
                    <div key={c.category}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold text-slate-700 truncate">{c.label}</span>
                        <span className="font-bold text-slate-800 whitespace-nowrap ml-2 tabular-nums">
                          {fmtMoney(c.total)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {(!expenseStats?.by_category || expenseStats.by_category.length === 0) && (
                  <div className="text-[11px] text-slate-400 py-4 text-center">
                    No approved expenses yet
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            <AlertCard
              tone={metrics.pendingSheets > 0 ? 'amber' : 'emerald'}
              icon={ShieldCheck}
              label="Sheets Awaiting Approval"
              value={fmtNum(metrics.pendingSheets)}
              hint={metrics.pendingSheets > 0 ? 'Ready to review & approve' : 'Everything approved'}
              href="/daily-sheets"
            />
            <AlertCard
              tone={metrics.lowStock.length > 0 ? 'amber' : 'emerald'}
              icon={Package}
              label="Low Stock Items"
              value={fmtNum(metrics.lowStock.length)}
              hint={metrics.lowStock.length > 0 ? metrics.lowStock.slice(0, 2).map((i) => i.name).join(', ') : 'All items healthy'}
              href="/inventory"
            />
            <AlertCard
              tone={metrics.expensePending > 0 ? 'amber' : 'emerald'}
              icon={Wallet}
              label="Expenses Pending"
              value={fmtMoney(metrics.expensePending)}
              hint={metrics.expensePending > 0 ? 'Awaiting your approval' : 'Nothing to review'}
              href="/expenses"
            />
            <AlertCard
              tone={metrics.complianceAlerts > 0 ? 'amber' : 'emerald'}
              icon={Gauge}
              label="Vehicles Needing Compliance"
              value={fmtNum(metrics.complianceAlerts)}
              hint={metrics.complianceAlerts > 0 ? 'Insurance / fitness / service' : 'All compliant'}
              href="/car-hire"
            />
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         ACTIVITY + QUICK ACTIONS
         ══════════════════════════════════════════════════════════════ */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 card !p-5">
          <div className="flex items-center justify-between mb-4 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="grid h-7 w-7 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100 shrink-0">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
                Recent Activity
              </div>
            </div>
            <span className="text-[11px] text-slate-400 whitespace-nowrap">Last {activity.length} events</span>
          </div>

          {activity.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-sm">Nothing to show yet.</div>
          ) : (
            <div className="space-y-1.5">
              {activity.map((a) => (
                <Link
                  key={a.id}
                  href={a.href || '#'}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50 transition group"
                >
                  <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ${
                    a.tone === 'emerald' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                    : a.tone === 'amber' ? 'bg-amber-50 text-amber-600 ring-amber-100'
                    : a.tone === 'rose' ? 'bg-rose-50 text-rose-600 ring-rose-100'
                    : 'bg-sky-50 text-sky-600 ring-sky-100'
                  }`}>
                    <ActivityIcon kind={a.kind} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold text-slate-800 truncate">{a.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">{a.sub}</div>
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {fmtDate(a.date)}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-sky-500 transition shrink-0 hidden sm:block" />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card !p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
              <Building2 className="h-3.5 w-3.5" />
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Quick Actions
            </div>
          </div>

          <div className="space-y-2">
            {(isManager ? [
              { href: '/orders',       label: 'View All Orders',     icon: ShoppingBag, tone: 'sky' },
              { href: '/daily-sheets', label: 'Review Daily Sheets', icon: ClipboardList, tone: 'sky' },
              { href: '/car-hire',     label: 'Manage Car Hire',     icon: Car,           tone: 'sky' },
              { href: '/expenses',     label: 'Approve Expenses',    icon: Wallet,        tone: 'rose' },
              { href: '/invoices',     label: 'Issue Invoice',       icon: Receipt,       tone: 'emerald' },
              { href: '/inventory',    label: 'Check Inventory',     icon: Package,       tone: 'amber' },
              { href: '/reports',      label: 'View Reports',        icon: BarChart3,     tone: 'emerald' },
            ] : isChef ? [
              { href: '/orders',       label: 'View Orders',         icon: ShoppingBag,   tone: 'emerald' },
              { href: '/daily-sheets', label: 'Take / Close Sheet',  icon: ClipboardList, tone: 'sky' },
              { href: '/inventory',    label: 'Check Stock',         icon: Package,       tone: 'amber' },
              { href: '/menu',         label: 'Menu Pricing',        icon: UtensilsCrossed, tone: 'sky' },
            ] : isCustomer ? [
              { href: '/orders',        label: 'My Orders',          icon: ShoppingBag,     tone: 'sky' },
              { href: '/subscriptions', label: 'My Meal Plans',      icon: UtensilsCrossed, tone: 'emerald' },
              { href: '/car-hire',      label: 'Book a Car',         icon: Car,             tone: 'amber' },
              { href: '/hostels',       label: 'Hostel Booking',     icon: Home,            tone: 'sky' },
            ] : [
              { href: '/car-hire',      label: 'View My Trips',      icon: Car,             tone: 'sky' },
            ]).map((a) => {
              const Icon = a.icon;
              const tones: Record<string, string> = {
                sky:     'bg-sky-50 text-sky-600 ring-sky-100',
                emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
                amber:   'bg-amber-50 text-amber-600 ring-amber-100',
                rose:    'bg-rose-50 text-rose-600 ring-rose-100',
              };
              return (
                <Link
                  key={a.href + a.label}
                  href={a.href}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50 hover:border-slate-200 transition group"
                >
                  <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ${tones[a.tone]}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="flex-1 text-[13px] font-semibold text-slate-700 truncate">{a.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-sky-500 transition shrink-0" />
                </Link>
              );
            })}
          </div>

          {isManager && (
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                This Month
              </div>
              <div className="space-y-1.5 text-[11px]">
                <PulseRow label="Subscriptions" value={fmtMoney(metrics.subsRevenue)} tone="sky" />
                <PulseRow label="Car hire"      value={fmtMoney(metrics.carRevenueMonth)} tone="emerald" />
                <PulseRow label="Hostels"       value={fmtMoney(metrics.hostelCollected)} tone="emerald" />
                {onlineSummary && (
                  <PulseRow
                    label="Online (PayChangu)"
                    value={fmtMoney(metrics.onlineRevenue)}
                    tone="emerald"
                  />
                )}
                <PulseRow label="Expenses"      value={`−${fmtMoney(metrics.expenseThisMonth)}`} tone="rose" />
              </div>
            </div>
          )}
        </div>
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
};

function KpiCard({
  label, value, sub, icon: Icon, tone = 'sky', prefix = '', href,
}: {
  label: string; value: string | number; sub?: string;
  icon: React.ElementType; tone?: keyof typeof TONES;
  prefix?: string; href?: string;
}) {
  const t = TONES[tone];
  const Wrapper: any = href ? Link : 'div';
  return (
    <Wrapper
      href={href}
      className={`card card-hover relative overflow-hidden !p-4 ${href ? 'cursor-pointer' : ''}`}
    >
      <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-start justify-between relative gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">{label}</div>
          <div className="mt-1 text-lg sm:text-xl lg:text-2xl font-extrabold text-slate-900 tabular-nums leading-tight break-words">
            {prefix}{value}
          </div>
          {sub && <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 leading-tight break-words">{sub}</div>}
        </div>
        <div className={`grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
      </div>
    </Wrapper>
  );
}

function SectionHeader({
  icon: Icon, title, href, tone = 'sky',
}: {
  icon: React.ElementType; title: string; href?: string; tone?: string;
}) {
  const t = TONES[tone] || TONES.sky;
  return (
    <div className="flex items-center gap-2">
      <div className={`grid h-7 w-7 place-items-center rounded-lg ${t.bg} ${t.text} ring-1 ${t.ring} shrink-0`}>
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex-1 truncate">{title}</div>
      {href && (
        <Link href={href} className="text-[11px] text-sky-600 font-semibold hover:text-sky-700 shrink-0">
          View →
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
      <div className={`text-[12px] sm:text-[13px] font-bold mt-0.5 tabular-nums break-words ${toneCls[tone]}`}>{value}</div>
    </div>
  );
}

function AlertCard({
  tone, icon: Icon, label, value, hint, href,
}: {
  tone: 'sky' | 'emerald' | 'amber' | 'rose';
  icon: React.ElementType; label: string; value: string | number;
  hint?: string; href?: string;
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
          <div className="text-[13px] sm:text-[15px] font-bold text-slate-800 tabular-nums break-words">{value}</div>
          {hint && <div className="text-[10px] text-slate-500 truncate">{hint}</div>}
        </div>
      </div>
    </Wrapper>
  );
}

function FleetRow({ label, value, total, tone }: {
  label: string; value: number; total: number; tone: 'sky' | 'emerald' | 'amber' | 'rose';
}) {
  const pct = total ? (value / total) * 100 : 0;
  const colors = {
    sky:     'from-sky-500 to-sky-400',
    emerald: 'from-emerald-500 to-emerald-400',
    amber:   'from-amber-500 to-amber-400',
    rose:    'from-rose-500 to-rose-400',
  };
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="font-bold text-slate-800 whitespace-nowrap ml-2 tabular-nums">
          {value} <span className="text-slate-400 font-normal">/ {total}</span>
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${colors[tone]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function RowItem({ label, value, tone, icon: Icon }: {
  label: string; value: string; tone: 'sky' | 'emerald' | 'amber' | 'rose'; icon: React.ElementType;
}) {
  const t = TONES[tone];
  return (
    <div className="flex items-center gap-3">
      <div className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${t.bg} ${t.text} ring-1 ${t.ring}`}>
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="flex-1 flex items-center justify-between text-[11px] gap-2 min-w-0">
        <span className="text-slate-600 truncate">{label}</span>
        <span className={`font-bold ${t.text} tabular-nums shrink-0`}>{value}</span>
      </div>
    </div>
  );
}

function PulseRow({ label, value, tone }: {
  label: string; value: string; tone: 'sky' | 'emerald' | 'rose';
}) {
  const dot = {
    sky:     'bg-sky-500',
    emerald: 'bg-emerald-500',
    rose:    'bg-rose-500',
  }[tone];
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span className={`h-1.5 w-1.5 rounded-full ${dot} shrink-0`} />
        <span className="text-slate-600 truncate">{label}</span>
      </div>
      <span className="font-bold text-slate-800 whitespace-nowrap ml-2 tabular-nums shrink-0">{value}</span>
    </div>
  );
}

function ActivityIcon({ kind }: { kind: string }) {
  const Icon =
    kind === 'Order' ? ShoppingBag
    : kind === 'Expense' ? Wallet
    : kind === 'Invoice' ? Receipt
    : kind === 'Booking' ? Car
    : kind === 'Issue' ? AlertTriangle
    : kind === 'Report' ? BarChart3
    : ClipboardList;
  return <Icon className="h-3.5 w-3.5" />;
}