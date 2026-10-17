'use client';

import { useState, useEffect, Suspense, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2, Search, Mail, KeyRound, AlertCircle, CheckCircle2,
  Clock, XCircle, Utensils, ShoppingBag, CreditCard,
  MessageCircle, Copy, Check, Building2, Package, Radio, Bike,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { lookupOrder, getOrderByToken, initiateOrderPayment, verifyOrderPayment } from '@/lib/api';
import { WHATSAPP_LINK } from '@/lib/config';
import { fmtDate, fmtMoney, cn } from '@/lib/utils';
import type { OrderStatus } from '@/lib/types';

const POLL_MS = 10_000;
const IN_FLIGHT = ['paid', 'taken', 'preparing', 'ready'];

export default function OrderStatusPage() {
  return (
    <Suspense fallback={<div className="grid place-items-center py-24">
      <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
    </div>}>
      <Inner />
    </Suspense>
  );
}

type View = 'form' | 'loading' | 'found';

function Inner() {
  const sp       = useSearchParams();
  const token    = sp.get('token');
  const paidFlag = sp.get('paid') === '1';

  const [view, setView]   = useState<View>('form');
  const [order, setOrder] = useState<OrderStatus | null>(null);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode]   = useState('');
  const [live, setLive]   = useState(false);
  const pollRef           = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!token) return;
    setView('loading');
    (async () => {
      try {
        if (paidFlag) await verifyOrderPayment(token).catch(() => null);
        setOrder(await getOrderByToken(token));
        setView('found');
      } catch {
        setError('This order link is invalid or has expired.');
        setView('form');
      }
    })();
  }, [token, paidFlag]);

  useEffect(() => {
    if (!token || !order) return;
    const running = IN_FLIGHT.includes(order.status);
    setLive(running);
    if (!running) return;

    pollRef.current = setInterval(async () => {
      try {
        const fresh = await getOrderByToken(token);
        setOrder(fresh);
        if (!IN_FLIGHT.includes(fresh.status)) {
          setLive(false);
          if (pollRef.current) clearInterval(pollRef.current);
        }
      } catch { /* ignore */ }
    }, POLL_MS);

    return () => { if (pollRef.current) clearInterval(pollRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, order?.status]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setView('loading'); setError('');
    try {
      setOrder(await lookupOrder(email.trim(), code.trim().toUpperCase()));
      setView('found');
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'No order found.');
      setView('form');
    }
  };

  const refresh = async () => {
    if (!token) return;
    try { setOrder(await getOrderByToken(token)); } catch {}
  };

  return (
    <>
      <PageHero
        title="Track your order"
        subtitle="Enter your email and order code, or open the link from your email."
        image="https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=2000"
      />
      <Section>
        <Container>
          <div className="max-w-2xl mx-auto">
            {view === 'form' && (
              <form onSubmit={submit} className="card p-6 sm:p-8 space-y-5">
                <h2 className="text-xl font-extrabold">Find your order</h2>
                <div>
                  <label className="label"><Mail className="inline h-3 w-3 mr-1" />Email</label>
                  <input type="email" required className="input" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                </div>
                <div>
                  <label className="label"><KeyRound className="inline h-3 w-3 mr-1" />Order code</label>
                  <input required maxLength={20}
                    className="input uppercase tracking-widest font-mono text-center text-lg"
                    placeholder="ORD-XXXXXX" value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())} />
                </div>
                {error && (
                  <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
                  </div>
                )}
                <button className="btn-primary w-full"><Search className="h-4 w-4" /> Look up</button>
              </form>
            )}

            {view === 'loading' && (
              <div className="card p-12 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-sky-500 mx-auto" />
                <p className="mt-4 text-sm text-slate-500">Loading your order…</p>
              </div>
            )}

            {view === 'found' && order && (
              <OrderCard order={order} live={live} onRefresh={refresh} />
            )}
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ── Status meta ────────────────────────────────────────── */

function statusMeta(o: OrderStatus) {
  if (o.status === 'completed') return {
    label: 'Completed', desc: 'Enjoy your meal!',
    icon: CheckCircle2, bg: 'bg-emerald-50', text: 'text-emerald-700',
    ring: 'ring-emerald-100', iconColor: 'text-emerald-600',
  };
  if (o.status === 'cancelled') return {
    label: 'Cancelled', desc: o.cancellation_reason ?? 'This order was cancelled.',
    icon: XCircle, bg: 'bg-rose-50', text: 'text-rose-700',
    ring: 'ring-rose-100', iconColor: 'text-rose-600',
  };
  if (o.status === 'ready') return {
    label: 'Ready for pickup', desc: 'Show your order code at the counter.',
    icon: Package, bg: 'bg-emerald-50', text: 'text-emerald-700',
    ring: 'ring-emerald-100', iconColor: 'text-emerald-600',
  };
  if (o.status === 'preparing') return {
    label: 'Preparing', desc: 'The kitchen is working on your order.',
    icon: Utensils, bg: 'bg-amber-50', text: 'text-amber-700',
    ring: 'ring-amber-100', iconColor: 'text-amber-600',
  };
  if (o.status === 'taken') return {
    label: 'Order accepted', desc: 'The kitchen has your order.',
    icon: CheckCircle2, bg: 'bg-sky-50', text: 'text-sky-700',
    ring: 'ring-sky-100', iconColor: 'text-sky-600',
  };
  if (o.status === 'paid') return {
    label: 'Paid — waiting for kitchen', desc: 'Show your order code to the staff.',
    icon: Clock, bg: 'bg-sky-50', text: 'text-sky-700',
    ring: 'ring-sky-100', iconColor: 'text-sky-600',
  };
  if (o.is_expired) return {
    label: 'Order expired', desc: 'Payment was not received in time.',
    icon: XCircle, bg: 'bg-slate-100', text: 'text-slate-700',
    ring: 'ring-slate-200', iconColor: 'text-slate-500',
  };
  return {
    label: 'Awaiting payment', desc: 'Complete payment to confirm your order.',
    icon: Clock, bg: 'bg-amber-50', text: 'text-amber-700',
    ring: 'ring-amber-100', iconColor: 'text-amber-600',
  };
}

/* ── Order card ─────────────────────────────────────────── */

function OrderCard({
  order, live, onRefresh,
}: {
  order: OrderStatus;
  live: boolean;
  onRefresh: () => void;
}) {
  const [paying, setPaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  const meta = statusMeta(order);
  const canPay = order.payment_status === 'unpaid' && !order.is_expired;
  const isPaid = order.payment_status === 'paid';
  const hasFees = (order.delivery_fee ?? 0) > 0 || (order.takeaway_box_fee ?? 0) > 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.order_no);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const pay = async () => {
    setPaying(true); setErr('');
    try {
      const { checkout_url } = await initiateOrderPayment(order.id);
      window.location.href = checkout_url;
    } catch (e: any) {
      setErr(e?.response?.data?.error ?? 'Could not start payment.');
      setPaying(false);
    }
  };

  return (
    <div className="space-y-4">
      {isPaid && (
        <div className="card p-4 border-emerald-200 bg-emerald-50/60 flex items-start gap-3">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5" />
          <div className="flex-1 text-[13px] text-emerald-900">
            <strong>Payment confirmed.</strong> Show the code below at the counter.
          </div>
          {live && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 text-white px-2 py-1 text-[10px] font-bold uppercase tracking-wider">
              <Radio className="h-3 w-3 animate-pulse" /> Live
            </span>
          )}
        </div>
      )}

      <div className="card overflow-hidden !p-0">
        {/* Status header */}
        <div className={cn('px-6 py-5 border-b border-slate-100', meta.bg)}>
          <div className="flex items-center gap-3">
            <div className={cn('grid h-11 w-11 place-items-center rounded-xl bg-white ring-1', meta.ring, meta.iconColor)}>
              <meta.icon className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className={cn('text-[15px] font-extrabold', meta.text)}>{meta.label}</div>
              <div className="text-[12px] text-slate-600 mt-0.5">{meta.desc}</div>
            </div>
            {live && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white ring-1 ring-slate-200 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75 animate-ping" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Auto
              </span>
            )}
          </div>
        </div>

        {/* Code + total */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Order code</div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold tracking-[0.2em] font-mono text-slate-800">
                {order.order_no}
              </span>
              <button onClick={copy} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Total</div>
            <div className="text-2xl font-extrabold text-emerald-700 tabular-nums">
              {fmtMoney(order.total)}{' '}
              <span className="text-[11px] font-semibold text-slate-500">{order.currency}</span>
            </div>
          </div>
        </div>

        {/* Info */}
        <div className="px-6 py-5 space-y-3 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <Building2 className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Outlet</div>
              <div className="text-[13px] font-semibold text-slate-800">{order.outlet?.name ?? '—'}</div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShoppingBag className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Type</div>
              <div className="text-[13px] font-semibold text-slate-800 capitalize">
                {order.order_type.replace('_', '-')}
              </div>
            </div>
          </div>
          {order.pickup_time && (
            <div className="flex items-start gap-3">
              <Clock className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                  {order.order_type === 'delivery' ? 'Delivery time' : 'Collection time'}
                </div>
                <div className="text-[13px] font-semibold text-slate-800">
                  {new Date(order.pickup_time).toLocaleString('en-GB', {
                    day: 'numeric', month: 'short',
                    hour: '2-digit', minute: '2-digit',
                  })}
                </div>
              </div>
            </div>
          )}
          {order.fulfillment_type && (
            <div className="flex items-start gap-3">
              <Package className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Packaging</div>
                <div className="text-[13px] font-semibold text-slate-800">
                  {order.fulfillment_type === 'takeaway_box' ? 'Takeaway box' : 'Own container'}
                </div>
              </div>
            </div>
          )}
          {order.delivery_location_name && (
            <div className="flex items-start gap-3">
              <Bike className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Deliver to</div>
                <div className="text-[13px] font-semibold text-slate-800">{order.delivery_location_name}</div>
              </div>
            </div>
          )}
          <div className="flex items-start gap-3">
            <Clock className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Placed</div>
              <div className="text-[13px] font-semibold text-slate-800">{fmtDate(order.created_at)}</div>
            </div>
          </div>
        </div>

        {/* Items */}
        <div className="divide-y divide-slate-100">
          {order.items.map((it, i) => (
            <div key={i} className="flex items-center justify-between gap-3 px-6 py-3">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-slate-900">{it.quantity} × {it.name}</div>
                {it.notes && <div className="text-[11px] text-slate-500">{it.notes}</div>}
              </div>
              <div className="text-[13px] font-bold tabular-nums">{fmtMoney(it.subtotal)}</div>
            </div>
          ))}
        </div>

        {/* Fee breakdown */}
        {hasFees && (
          <div className="px-6 py-3 border-t border-slate-100 space-y-1.5 bg-slate-50/50">
            <div className="flex justify-between text-[12px] text-slate-600">
              <span>Items</span>
              <span className="tabular-nums">{fmtMoney(order.subtotal)}</span>
            </div>
            {(order.takeaway_box_fee ?? 0) > 0 && (
              <div className="flex justify-between text-[12px] text-slate-600">
                <span>Takeaway box</span>
                <span className="tabular-nums">{fmtMoney(order.takeaway_box_fee ?? 0)}</span>
              </div>
            )}
            {(order.delivery_fee ?? 0) > 0 && (
              <div className="flex justify-between text-[12px] text-slate-600">
                <span>Delivery{order.delivery_location_name ? ` · ${order.delivery_location_name}` : ''}</span>
                <span className="tabular-nums">{fmtMoney(order.delivery_fee ?? 0)}</span>
              </div>
            )}
          </div>
        )}

        {/* Pay now */}
        {canPay && (
          <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-emerald-50/40 to-white">
            <p className="text-[12px] text-slate-600 mb-3">
              Complete payment before{' '}
              <strong>{order.payment_due_at ? fmtDate(order.payment_due_at) : 'expiry'}</strong>.
            </p>
            {err && <div className="text-[12px] text-rose-700 mb-2">{err}</div>}
            <button onClick={pay} disabled={paying} className="btn-primary w-full !py-3">
              {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              Pay {fmtMoney(order.total)} {order.currency}
            </button>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/60 flex flex-wrap gap-2">
          <button onClick={onRefresh} className="btn-outline btn-sm flex-1">Refresh</button>
          {order.outlet?.slug && (
            <Link href={`/restaurants/${order.outlet.slug}`} className="btn-primary btn-sm flex-1">
              Order again
            </Link>
          )}
          <a href={WHATSAPP_LINK(`Hi, about order ${order.order_no}`)}
             target="_blank" rel="noreferrer"
             className="btn-primary btn-sm flex-1 !bg-emerald-600 hover:!bg-emerald-500">
            <MessageCircle className="h-3.5 w-3.5" /> Contact
          </a>
        </div>
      </div>
    </div>
  );
}