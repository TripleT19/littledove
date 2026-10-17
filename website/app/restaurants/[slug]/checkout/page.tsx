'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2, ArrowLeft, ShoppingBag, AlertCircle, Trash2,
  Plus, Minus, CreditCard, ShieldCheck, Lock, Clock,
  Utensils, Bike, Package, Info, User, Phone, Mail, Asterisk,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { useCartStore } from '@/store/useCartStore';
import { placeOrder, initiateOrderPayment, getOutlet } from '@/lib/api';
import { fmtMoney, cn } from '@/lib/utils';
import type { OutletDetail } from '@/lib/types';

type OrderType = 'takeaway' | 'dine_in' | 'delivery';
type Fulfilment = 'takeaway_box' | 'own_container';

export default function CheckoutPage() {
  const params = useParams();
  const router = useRouter();
  const slug   = params.slug as string;

  const { outletId, outletName, outletSlug, lines, setQty, remove, subtotal, clear } = useCartStore();

  const [outlet, setOutlet]   = useState<OutletDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError]     = useState('');

  /* Customer fields */
  const [name, setName]   = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  /* Fulfilment */
  const [orderType, setOrderType]       = useState<OrderType>('takeaway');
  const [fulfilment, setFulfilment]     = useState<Fulfilment>('takeaway_box');
  const [deliveryLocId, setDeliveryLocId] = useState<number | null>(null);
  const [pickupTime, setPickupTime]     = useState('');     // "HH:MM"

  /* Load outlet */
  useEffect(() => {
    (async () => {
      try { setOutlet(await getOutlet(slug)); }
      finally { setLoading(false); }
    })();
  }, [slug]);

  /* Guard empty cart / wrong outlet */
  useEffect(() => {
    if (!loading && (lines.length === 0 || (outlet && outletId !== outlet.id))) {
      router.replace(`/restaurants/${slug}`);
    }
  }, [loading, lines.length, outlet, outletId, router, slug]);

  /* Defaults from outlet */
  useEffect(() => {
    if (!outlet) return;
    if (!outlet.delivery_enabled && orderType === 'delivery') setOrderType('takeaway');
    if (!outlet.allow_own_container && fulfilment === 'own_container') setFulfilment('takeaway_box');
    if (!deliveryLocId && outlet.delivery_locations?.length) {
      setDeliveryLocId(outlet.delivery_locations[0].id);
    }
  }, [outlet, orderType, fulfilment, deliveryLocId]);

  /* Fees */
  const selectedLocation = useMemo(
    () => outlet?.delivery_locations?.find((l) => l.id === deliveryLocId) ?? null,
    [outlet, deliveryLocId],
  );

  const boxFee      = fulfilment === 'takeaway_box' ? (outlet?.takeaway_box_fee ?? 0) : 0;
  const deliveryFee = orderType === 'delivery' ? (selectedLocation?.fee ?? 0) : 0;
  const itemsTotal  = subtotal();
  const total       = itemsTotal + boxFee + deliveryFee;

  /* Visibility flags */
  const showFulfilment  = orderType !== 'dine_in';
  const showDeliveryLoc = orderType === 'delivery';
  const showPickupTime  = orderType !== 'dine_in';
  const pickupLabel     = orderType === 'delivery' ? 'Delivery time' : 'Time to collect';

  /* ── Submit ─────────────────────────────────────────── */
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outlet || lines.length === 0) return;

    setError('');

    /* Client-side validation with clear messages */
    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 7) {
      setError('Please enter a valid phone number (at least 7 digits).');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (showPickupTime && !pickupTime) {
      setError(
        orderType === 'delivery'
          ? 'Please select a delivery time.'
          : 'Please select a time to collect your order.',
      );
      return;
    }

    setPlacing(true);

    try {
      /* Build ISO pickup time — roll to tomorrow if less than 15 min away */
      let pickupIso: string | undefined;
      if (pickupTime && showPickupTime) {
        const [hh, mm] = pickupTime.split(':').map(Number);
        const d = new Date();
        d.setHours(hh, mm, 0, 0);
        if (d.getTime() < Date.now() + 15 * 60 * 1000) {
          d.setDate(d.getDate() + 1);
        }
        pickupIso = d.toISOString();
      }

      const order = await placeOrder({
        outlet_id: outlet.id,
        order_type: orderType,
        pickup_time: pickupIso,
        fulfillment_type: orderType === 'dine_in' ? undefined : fulfilment,
        delivery_location_id: orderType === 'delivery' ? (deliveryLocId ?? undefined) : undefined,
        customer_name: name.trim(),
        customer_email: email.trim().toLowerCase(),
        customer_phone: phone.trim(),
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({
          menu_item_id: l.menuItemId,
          quantity: l.quantity,
          notes: l.notes ?? undefined,
        })),
      });

      clear();
      const { checkout_url } = await initiateOrderPayment(order.id);
      window.location.href = checkout_url;
    } catch (err: any) {
      setError(
        err?.response?.data?.error
        ?? err?.response?.data?.message
        ?? 'Could not place your order.',
      );
      setPlacing(false);
    }
  };

  if (loading || !outlet) {
    return (
      <div className="grid place-items-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
      </div>
    );
  }

  return (
    <Section>
      <Container>
        <div className="max-w-2xl mx-auto">
          <Link href={`/restaurants/${outletSlug ?? slug}`} className="btn-ghost mb-4">
            <ArrowLeft className="h-4 w-4" /> Back to menu
          </Link>

          <div className="card p-6 sm:p-8">
            {/* Header */}
            <div className="flex items-center gap-3 mb-6">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-sky-100 text-sky-600">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">Checkout</h1>
                <p className="text-[13px] text-slate-500">
                  {outlet.name} · {lines.length} item{lines.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            {/* Cart lines */}
            <div className="divide-y divide-slate-100 border-y border-slate-100 -mx-6 sm:-mx-8 px-6 sm:px-8">
              {lines.map((l) => (
                <div key={l.menuItemId} className="flex items-center gap-3 py-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-semibold text-slate-900 truncate">{l.name}</div>
                    <div className="text-[12px] text-slate-500 tabular-nums">{fmtMoney(l.price)}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => setQty(l.menuItemId, l.quantity - 1)}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50">
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-[13px] font-bold tabular-nums">{l.quantity}</span>
                    <button onClick={() => setQty(l.menuItemId, l.quantity + 1)}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="w-20 text-right text-[13px] font-bold tabular-nums">
                    {fmtMoney(l.price * l.quantity)}
                  </div>
                  <button onClick={() => remove(l.menuItemId)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={onSubmit} className="space-y-5 pt-5" noValidate>

              {/* ── Contact ───────────────────────────────── */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">
                    <User className="inline h-3 w-3 mr-1" />
                    Full name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    className="input"
                    placeholder="Jane Banda"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                  />
                </div>
                <div>
                  <label className="label">
                    <Phone className="inline h-3 w-3 mr-1" />
                    Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="tel"
                    inputMode="tel"
                    className="input tabular-nums"
                    placeholder="+265 991 234 567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    autoComplete="tel"
                  />
                </div>
              </div>

              <div>
                <label className="label">
                  <Mail className="inline h-3 w-3 mr-1" />
                  Email <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="email"
                  className="input"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  We&apos;ll send your order code here.
                </p>
              </div>

              {/* ── Order type ────────────────────────────── */}
              <div>
                <label className="label">
                  How do you want your order? <span className="text-rose-500">*</span>
                </label>
                <div className={cn('grid gap-2', outlet.delivery_enabled ? 'grid-cols-3' : 'grid-cols-2')}>
                  <TypeButton active={orderType === 'takeaway'} icon={ShoppingBag}
                    label="Takeaway" onClick={() => setOrderType('takeaway')} />
                  <TypeButton active={orderType === 'dine_in'} icon={Utensils}
                    label="Dine-in" onClick={() => setOrderType('dine_in')} />
                  {outlet.delivery_enabled && (
                    <TypeButton active={orderType === 'delivery'} icon={Bike}
                      label="Delivery" onClick={() => setOrderType('delivery')} />
                  )}
                </div>
                {!outlet.delivery_enabled && (
                  <p className="mt-2 text-[11px] text-slate-500">
                    Delivery is not available at this outlet.
                  </p>
                )}
              </div>

              {/* ── Collection / delivery time (REQUIRED) ─── */}
              {showPickupTime && (
                <div>
                  <label className="label">
                    <Clock className="inline h-3 w-3 mr-1" />
                    {pickupLabel} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="time"
                    className="input tabular-nums"
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Must be at least 15 minutes from now. If the time has already passed today,
                    we&apos;ll schedule it for tomorrow.
                  </p>
                </div>
              )}

              {/* ── Fulfilment / packaging ────────────────── */}
              {showFulfilment && (
                <div>
                  <label className="label">
                    <Package className="inline h-3 w-3 mr-1" />
                    How should we package your food? <span className="text-rose-500">*</span>
                  </label>
                  <div className={cn('grid gap-2', outlet.allow_own_container ? 'grid-cols-2' : 'grid-cols-1')}>
                    <FulfilOption
                      active={fulfilment === 'takeaway_box'}
                      title="Takeaway box"
                      subtitle={
                        (outlet.takeaway_box_fee ?? 0) > 0
                          ? `+ ${fmtMoney(outlet.takeaway_box_fee!)}`
                          : 'Included'
                      }
                      onClick={() => setFulfilment('takeaway_box')}
                    />
                    {outlet.allow_own_container && (
                      <FulfilOption
                        active={fulfilment === 'own_container'}
                        title="My own container"
                        subtitle="No extra charge"
                        onClick={() => setFulfilment('own_container')}
                      />
                    )}
                  </div>
                  {!outlet.allow_own_container && (
                    <p className="mt-1.5 text-[11px] text-amber-700 inline-flex items-center gap-1">
                      <Info className="h-3 w-3" />
                      This outlet only uses our takeaway boxes.
                    </p>
                  )}
                </div>
              )}

              {/* ── Delivery destination ──────────────────── */}
              {showDeliveryLoc && (
                <div>
                  <label className="label">
                    <Bike className="inline h-3 w-3 mr-1" />
                    Delivery destination <span className="text-rose-500">*</span>
                  </label>
                  {outlet.delivery_locations && outlet.delivery_locations.length > 0 ? (
                    <div className="space-y-2">
                      {outlet.delivery_locations.map((loc) => (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => setDeliveryLocId(loc.id)}
                          className={cn(
                            'w-full flex items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition',
                            deliveryLocId === loc.id
                              ? 'border-emerald-500 bg-emerald-50'
                              : 'border-slate-200 bg-white hover:border-slate-300',
                          )}
                        >
                          <span className="text-[13px] font-bold text-slate-800">{loc.name}</span>
                          <span className="text-[13px] font-extrabold tabular-nums text-emerald-700">
                            {fmtMoney(loc.fee)}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-amber-50 border border-amber-100 p-3 text-[12px] text-amber-800">
                      No delivery locations configured yet — please contact the outlet.
                    </div>
                  )}
                </div>
              )}

              {/* ── Notes ─────────────────────────────────── */}
              <div>
                <label className="label">Notes (optional)</label>
                <textarea className="input" rows={2} maxLength={1000} value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Allergies, delivery address details, special requests…" />
              </div>

              {/* ── Summary ───────────────────────────────── */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                <Row label="Items" value={fmtMoney(itemsTotal)} />
                {showFulfilment && (
                  <Row
                    label={fulfilment === 'takeaway_box' ? 'Takeaway box' : 'Own container'}
                    value={boxFee > 0 ? fmtMoney(boxFee) : 'Free'}
                  />
                )}
                {showDeliveryLoc && (
                  <Row
                    label={`Delivery${selectedLocation ? ` · ${selectedLocation.name}` : ''}`}
                    value={deliveryFee > 0 ? fmtMoney(deliveryFee) : '—'}
                  />
                )}
                <div className="pt-2 mt-2 border-t border-slate-200 flex justify-between items-center">
                  <span className="text-[12px] uppercase tracking-widest font-bold text-slate-500">Total</span>
                  <span className="text-2xl font-extrabold tabular-nums text-emerald-700">
                    {fmtMoney(total)}
                  </span>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>{error}</div>
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={placing}
                className={cn('btn-primary w-full !py-3.5', placing && 'opacity-70')}
              >
                {placing
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Redirecting to payment…</>
                  : <><CreditCard className="h-4 w-4" /> Pay {fmtMoney(total)}</>}
              </button>

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-emerald-600" /> Secure
                </span>
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3 text-emerald-600" /> PayChangu
                </span>
              </div>
            </form>
          </div>
        </div>
      </Container>
    </Section>
  );
}

/* ── Sub-components ─────────────────────────────────────── */

function TypeButton({
  active, icon: Icon, label, onClick,
}: { active: boolean; icon: React.ElementType; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn(
        'rounded-xl border-2 px-3 py-3 text-[12px] font-bold transition flex flex-col items-center gap-1',
        active
          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
      )}>
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

function FulfilOption({
  active, title, subtitle, onClick,
}: { active: boolean; title: string; subtitle: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn(
        'rounded-xl border-2 px-3 py-3 text-left transition',
        active
          ? 'border-emerald-500 bg-emerald-50'
          : 'border-slate-200 bg-white hover:border-slate-300',
      )}>
      <div className="text-[12.5px] font-bold text-slate-800">{title}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">{subtitle}</div>
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[13px]">
      <span className="text-slate-600">{label}</span>
      <span className="tabular-nums font-semibold text-slate-800">{value}</span>
    </div>
  );
}