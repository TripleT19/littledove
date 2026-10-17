'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  Loader2, Search, AlertCircle, CheckCircle2, Package, Utensils,
  Clock, XCircle, KeyRound, RefreshCw, X, User, Mail, Phone,
  ShoppingBag, Store, Filter, Bike,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { api } from '@/lib/api';
import { fmtMoney, fmtDate, fmtRelative, cn } from '@/lib/utils';

interface StaffOrder {
  id: number;
  order_no: string;
  status: string;
  payment_status: string;
  order_type: string;
  pickup_time?: string | null;
  fulfillment_type?: 'takeaway_box' | 'own_container' | null;
  delivery_location_name?: string | null;
  delivery_fee: number;
  takeaway_box_fee: number;
  notes?: string | null;
  customer: { name: string; email: string; phone: string };
  outlet: { id: number; name: string; slug: string } | null;
  items: Array<{
    name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
    notes?: string | null;
  }>;
  subtotal: number;
  total: number;
  currency: string;
  payment_confirmed_at?: string | null;
  taken_at?: string | null;
  taken_by?: { id: number; name: string } | null;
  preparing_at?: string | null;
  ready_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  created_at: string | null;
}

type Tab = 'active' | 'paid' | 'taken' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'all';

const TABS: Array<{ key: Tab; label: string; statuses: string[] | null }> = [
  { key: 'active',    label: 'Active',    statuses: ['paid', 'taken', 'preparing', 'ready'] },
  { key: 'paid',      label: 'New',       statuses: ['paid'] },
  { key: 'taken',     label: 'Accepted',  statuses: ['taken'] },
  { key: 'preparing', label: 'Preparing', statuses: ['preparing'] },
  { key: 'ready',     label: 'Ready',     statuses: ['ready'] },
  { key: 'completed', label: 'Completed', statuses: ['completed'] },
  { key: 'cancelled', label: 'Cancelled', statuses: ['cancelled'] },
  { key: 'all',       label: 'All',       statuses: null },
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [tab, setTab] = useState<Tab>('active');
  const [selected, setSelected] = useState<StaffOrder | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeErr, setCodeErr] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const { data } = await api.get<StaffOrder[]>('/order-management');
      setOrders(data);
      setLastUpdated(new Date());
    } catch {
      /* silent */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => load(true), 15_000);
    return () => clearInterval(id);
  }, [load]);

  const lookupByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeErr(''); setCodeLoading(true);
    try {
      const { data } = await api.get<StaffOrder>('/order-management/lookup', {
        params: { code: codeInput.trim().toUpperCase() },
      });
      setSelected(data);
      setCodeInput('');
    } catch (ex: any) {
      setCodeErr(ex?.response?.data?.error ?? 'Lookup failed.');
    } finally { setCodeLoading(false); }
  };

  const activeTab = TABS.find((t) => t.key === tab)!;
  const visible = activeTab.statuses
    ? orders.filter((o) => activeTab.statuses!.includes(o.status))
    : orders;

  const counts = Object.fromEntries(
    TABS.map((t) => [
      t.key,
      t.statuses ? orders.filter((o) => t.statuses!.includes(o.status)).length : orders.length,
    ]),
  ) as Record<Tab, number>;

  return (
    <Section>
      <Container>
        <div className="max-w-6xl mx-auto">
          <div className="flex items-start justify-between gap-3 flex-wrap mb-6">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Orders</h1>
              <p className="text-[13px] text-slate-500 mt-1">
                Live kitchen queue · auto-refreshes every 15s
                {lastUpdated && (
                  <> · last update <span className="font-semibold text-slate-700">{fmtRelative(lastUpdated.toISOString())}</span></>
                )}
              </p>
            </div>
            <button onClick={() => load(true)} disabled={refreshing} className="btn-outline btn-sm">
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Refresh
            </button>
          </div>

          <form onSubmit={lookupByCode}
            className="mb-6 rounded-2xl border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 pl-1 pr-2 text-slate-500">
              <KeyRound className="h-4 w-4" />
              <span className="text-[11px] font-bold uppercase tracking-widest">Quick lookup</span>
            </div>
            <input
              className="input flex-1 min-w-[180px] !py-2 font-mono uppercase tracking-widest"
              placeholder="ORD-XXXXXX"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              maxLength={20}
            />
            <button type="submit" disabled={codeLoading || !codeInput} className="btn-primary btn-sm">
              {codeLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Find
            </button>
            {codeErr && (
              <div className="basis-full flex gap-2 items-start rounded-lg bg-rose-50 border border-rose-100 p-2 text-[12px] text-rose-700">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> {codeErr}
              </div>
            )}
          </form>

          <div className="mb-5 flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold transition',
                    active ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300',
                  )}>
                  {t.label}
                  <span className={cn(
                    'rounded-full text-[10px] font-bold px-1.5 py-0.5 min-w-[18px] text-center',
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500',
                  )}>
                    {counts[t.key]}
                  </span>
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="card p-12 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-sky-500 mx-auto" />
              <p className="mt-3 text-[13px] text-slate-500">Loading orders…</p>
            </div>
          ) : visible.length === 0 ? (
            <div className="card p-12 text-center">
              <Filter className="h-8 w-8 text-slate-300 mx-auto" />
              <div className="mt-3 text-[15px] font-bold text-slate-900">No orders in this view</div>
              <p className="mt-1 text-[13px] text-slate-500">Try another tab, or wait for new orders.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((o) => (
                <OrderCard key={o.id} order={o} onClick={() => setSelected(o)} />
              ))}
            </div>
          )}
        </div>
      </Container>

      {selected && (
        <OrderModal
          order={selected}
          onClose={() => setSelected(null)}
          onUpdated={(fresh) => {
            setOrders((prev) => prev.map((o) => (o.id === fresh.id ? fresh : o)));
            setSelected(fresh);
          }}
        />
      )}
    </Section>
  );
}

function OrderCard({ order, onClick }: { order: StaffOrder; onClick: () => void }) {
  const meta = statusBadge(order.status);
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <button onClick={onClick}
      className={cn(
        'card !p-4 text-left hover:shadow-lg hover:border-slate-300 transition flex flex-col gap-2.5',
        order.status === 'paid' && 'ring-1 ring-sky-200 border-sky-200',
        order.status === 'ready' && 'ring-1 ring-emerald-200 border-emerald-200',
      )}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono font-extrabold text-[13px] tracking-wider text-slate-900">
          {order.order_no}
        </span>
        <span className={cn('shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', meta.cls)}>
          <meta.icon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>

      <div className="text-[13px] font-semibold text-slate-800 truncate">
        {order.customer.name}
      </div>

      <div className="flex items-center gap-3 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Store className="h-3 w-3" /> {order.outlet?.name ?? '—'}
        </span>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <ShoppingBag className="h-3 w-3" /> {itemCount} item{itemCount === 1 ? '' : 's'}
        </span>
        <span className="text-[13px] font-extrabold text-emerald-700 tabular-nums">
          {fmtMoney(order.total, order.currency)}
        </span>
      </div>

      <div className="text-[10px] text-slate-400">{fmtRelative(order.created_at)}</div>
    </button>
  );
}

function OrderModal({
  order, onClose, onUpdated,
}: {
  order: StaffOrder;
  onClose: () => void;
  onUpdated: (fresh: StaffOrder) => void;
}) {
  const [busy, setBusy] = useState<null | 'claim' | 'preparing' | 'ready' | 'completed' | 'cancelled'>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const claim = async () => {
    setBusy('claim'); setErr('');
    try {
      const { data } = await api.post<StaffOrder>(`/order-management/${order.id}/claim`);
      onUpdated(data);
    } catch (ex: any) {
      setErr(ex?.response?.data?.error ?? 'Could not claim order.');
    } finally { setBusy(null); }
  };

  const advance = async (status: 'preparing' | 'ready' | 'completed' | 'cancelled') => {
    setBusy(status); setErr('');
    try {
      const { data } = await api.post<StaffOrder>(
        `/order-management/${order.id}/status`, { status },
      );
      onUpdated(data);
    } catch (ex: any) {
      setErr(ex?.response?.data?.error ?? 'Update failed.');
    } finally { setBusy(null); }
  };

  const meta = statusBadge(order.status);
  const canClaim = order.status === 'paid' && order.payment_status === 'paid';
  const nextStatus: 'preparing' | 'ready' | 'completed' | null =
    order.status === 'taken'      ? 'preparing'
    : order.status === 'preparing' ? 'ready'
    : order.status === 'ready'     ? 'completed'
    : null;
  const canCancel = ['taken', 'preparing', 'ready'].includes(order.status);
  const hasFees = (order.takeaway_box_fee ?? 0) > 0 || (order.delivery_fee ?? 0) > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}>
      <div className="w-full max-w-2xl my-8 bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}>
        <div className={cn('px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3', meta.bg)}>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-0.5">Order</div>
            <div className="font-mono font-extrabold text-lg tracking-[0.12em] text-slate-900">
              {order.order_no}
            </div>
            <span className={cn('mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide', meta.cls)}>
              <meta.icon className="h-3 w-3" /> {meta.label}
            </span>
          </div>
          <button onClick={onClose}
            className="shrink-0 grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-white/70"
            aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5 max-h-[calc(100vh-16rem)] overflow-y-auto">
          <div className="grid sm:grid-cols-2 gap-3 text-[13px]">
            <Field icon={User} label="Customer" value={order.customer.name} />
            <Field icon={Mail} label="Email" value={order.customer.email} />
            <Field icon={Phone} label="Phone" value={order.customer.phone} />
            <Field icon={Store} label="Outlet" value={order.outlet?.name ?? '—'} />
            <Field icon={ShoppingBag} label="Order type" value={order.order_type.replace('_', '-')} />
            {order.pickup_time && (
              <Field icon={Clock}
                label={order.order_type === 'delivery' ? 'Delivery time' : 'Collection'}
                value={new Date(order.pickup_time).toLocaleString('en-GB', {
                  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                })} />
            )}
            {order.fulfillment_type && (
              <Field icon={Package}
                label="Packaging"
                value={order.fulfillment_type === 'takeaway_box' ? 'Takeaway box' : 'Own container'} />
            )}
            {order.delivery_location_name && (
              <Field icon={Bike} label="Deliver to" value={order.delivery_location_name} />
            )}
            <Field icon={Clock} label="Placed" value={fmtDate(order.created_at)} />
          </div>

          {order.notes && (
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-3 text-[12px] text-amber-900">
              <span className="font-bold uppercase tracking-wide text-[10px] block mb-0.5">Customer notes</span>
              {order.notes}
            </div>
          )}

          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2">
              Items ({order.items.length})
            </div>
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              {order.items.map((it, i) => (
                <div key={i} className="flex justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-900">
                      {it.quantity} × {it.name}
                    </div>
                    {it.notes && <div className="text-[11px] text-slate-500">{it.notes}</div>}
                  </div>
                  <div className="shrink-0 text-[13px] font-bold tabular-nums text-slate-800">
                    {fmtMoney(it.subtotal, order.currency)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {hasFees && (
            <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100 text-[12.5px]">
              <div className="flex justify-between px-3 py-2 text-slate-600">
                <span>Items</span>
                <span className="tabular-nums">{fmtMoney(order.subtotal, order.currency)}</span>
              </div>
              {(order.takeaway_box_fee ?? 0) > 0 && (
                <div className="flex justify-between px-3 py-2 text-slate-600">
                  <span>Takeaway box</span>
                  <span className="tabular-nums">{fmtMoney(order.takeaway_box_fee, order.currency)}</span>
                </div>
              )}
              {(order.delivery_fee ?? 0) > 0 && (
                <div className="flex justify-between px-3 py-2 text-slate-600">
                  <span>Delivery{order.delivery_location_name ? ` · ${order.delivery_location_name}` : ''}</span>
                  <span className="tabular-nums">{fmtMoney(order.delivery_fee, order.currency)}</span>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-between items-center rounded-xl bg-slate-50 px-4 py-3">
            <span className="text-[11px] uppercase tracking-widest font-bold text-slate-500">Total</span>
            <span className="text-xl font-extrabold text-emerald-700 tabular-nums">
              {fmtMoney(order.total, order.currency)}
            </span>
          </div>

          {err && (
            <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-[12.5px] text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> {err}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex flex-wrap gap-2">
          {canClaim && (
            <button onClick={claim} disabled={!!busy} className="btn-primary flex-1">
              {busy === 'claim' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Accept order
            </button>
          )}
          {nextStatus && (
            <button onClick={() => advance(nextStatus)} disabled={!!busy} className="btn-primary flex-1">
              {busy === nextStatus ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
              Mark {nextStatus}
            </button>
          )}
          {canCancel && (
            <button onClick={() => advance('cancelled')} disabled={!!busy}
              className="btn-outline !text-rose-600 hover:!bg-rose-50">
              {busy === 'cancelled' ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
              Cancel
            </button>
          )}
          {!canClaim && !nextStatus && !canCancel && (
            <div className="text-[12px] text-slate-500 italic py-2">
              No further actions available for this order.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">{label}</div>
        <div className="text-[13px] font-semibold text-slate-800 truncate">{value}</div>
      </div>
    </div>
  );
}

function statusBadge(status: string): {
  label: string; icon: React.ElementType; cls: string; bg: string;
} {
  switch (status) {
    case 'paid':       return { label: 'New',       icon: Clock,        cls: 'bg-sky-100 text-sky-800',         bg: 'bg-sky-50' };
    case 'taken':      return { label: 'Accepted',  icon: CheckCircle2, cls: 'bg-emerald-100 text-emerald-800', bg: 'bg-emerald-50' };
    case 'preparing':  return { label: 'Preparing', icon: Utensils,     cls: 'bg-amber-100 text-amber-800',     bg: 'bg-amber-50' };
    case 'ready':      return { label: 'Ready',     icon: Package,      cls: 'bg-emerald-100 text-emerald-800', bg: 'bg-emerald-50' };
    case 'completed':  return { label: 'Completed', icon: CheckCircle2, cls: 'bg-slate-100 text-slate-700',     bg: 'bg-slate-50' };
    case 'cancelled':  return { label: 'Cancelled', icon: XCircle,      cls: 'bg-rose-100 text-rose-800',       bg: 'bg-rose-50' };
    default:           return { label: status,      icon: AlertCircle,  cls: 'bg-slate-100 text-slate-700',     bg: 'bg-slate-50' };
  }
}