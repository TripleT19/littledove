'use client';

import { useState, useEffect, Suspense, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2, Search, Mail, KeyRound, AlertCircle, CheckCircle2,
  Clock, XCircle, Coffee, UtensilsCrossed, Calendar, CreditCard,
  MessageCircle, Copy, Check, Building2, Phone, Ban, Receipt,
  ArrowRight, Radio,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import {
  lookupMealPlanSubscription, getMealPlanSubscription,
  initiateMealPlanPayment, verifyMealPlanPayment,
} from '@/lib/api';
import { WHATSAPP_LINK } from '@/lib/config';
import { fmtDate, fmtMoney, cn } from '@/lib/utils';
import type { MealPlanSubscription } from '@/lib/types';

const POLL_MS = 15_000;

export default function MealPlanStatusPage() {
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
  const sp    = useSearchParams();
  const token = sp.get('token');
  const paidFlag = sp.get('paid') === '1';

  const [view, setView]     = useState<View>('form');
  const [sub, setSub]       = useState<MealPlanSubscription | null>(null);
  const [error, setError]   = useState('');
  const [email, setEmail]   = useState('');
  const [code, setCode]     = useState('');
  const [live, setLive]     = useState(false);
  const pollRef             = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!token) return;
    setView('loading');
    (async () => {
      try {
        if (paidFlag) await verifyMealPlanPayment(token).catch(() => null);
        setSub(await getMealPlanSubscription(token));
        setView('found');
      } catch {
        setError('This subscription link is invalid or has expired.');
        setView('form');
      }
    })();
  }, [token, paidFlag]);

  /* Poll while waiting for payment confirmation */
  useEffect(() => {
    if (!token || !sub) return;
    const waiting = sub.payment_status === 'pending' || sub.status === 'pending';
    setLive(waiting);
    if (!waiting) return;

    pollRef.current = setInterval(async () => {
      try {
        const fresh = await getMealPlanSubscription(token);
        setSub(fresh);
        if (fresh.payment_status !== 'pending' && fresh.status !== 'pending') {
          setLive(false);
          if (pollRef.current) clearInterval(pollRef.current);
        }
      } catch { /* ignore */ }
    }, POLL_MS);

    return () => { if (pollRef.current) clearInterval(pollRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, sub?.status, sub?.payment_status]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setView('loading'); setError('');
    try {
      setSub(await lookupMealPlanSubscription(email.trim(), code.trim().toUpperCase()));
      setView('found');
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'No subscription found.');
      setView('form');
    }
  };

  const refresh = async () => {
    if (!token) return;
    try { setSub(await getMealPlanSubscription(token)); } catch {}
  };

  return (
    <>
      <PageHero
        title="Meal Plan Status"
        subtitle="Check your subscription, payment history, and days remaining."
        image="https://images.unsplash.com/photo-1495521821757-a1efb6729352?w=2000"
      />
      <Section>
        <Container>
          <div className="max-w-2xl mx-auto">
            {view === 'form' && (
              <form onSubmit={submit} className="card p-6 sm:p-8 space-y-5">
                <h2 className="text-xl font-extrabold">Find your subscription</h2>
                <div>
                  <label className="label"><Mail className="inline h-3 w-3 mr-1" />Email</label>
                  <input type="email" required className="input" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                </div>
                <div>
                  <label className="label"><KeyRound className="inline h-3 w-3 mr-1" />Subscription code</label>
                  <input required maxLength={20}
                    className="input uppercase tracking-widest font-mono text-center text-lg"
                    placeholder="MS-XXXXXXXX" value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())} />
                </div>
                {error && (
                  <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
                  </div>
                )}
                <button className="btn-primary w-full">
                  <Search className="h-4 w-4" /> Look up
                </button>
                <div className="pt-4 border-t border-slate-100">
                  <Link href="/meal-plans"
                    className="text-[12px] text-sky-700 font-semibold hover:text-sky-800 inline-flex items-center gap-1">
                    <ArrowRight className="h-3 w-3" /> Browse meal plans
                  </Link>
                </div>
              </form>
            )}

            {view === 'loading' && (
              <div className="card p-12 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-sky-500 mx-auto" />
                <p className="mt-4 text-sm text-slate-500">Loading your subscription…</p>
              </div>
            )}

            {view === 'found' && sub && (
              <SubscriptionCard sub={sub} live={live} onRefresh={refresh} />
            )}
          </div>
        </Container>
      </Section>
    </>
  );
}

/* ── Card ────────────────────────────────────────────── */

function SubscriptionCard({
  sub, live, onRefresh,
}: {
  sub: MealPlanSubscription;
  live: boolean;
  onRefresh: () => void;
}) {
  const [paying, setPaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  const meta = statusMeta(sub);
  const canPay = sub.status === 'pending' && sub.payment_status === 'pending';
  const isActive = sub.status === 'active';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sub.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const pay = async () => {
    setPaying(true); setErr('');
    try {
      const { checkout_url } = await initiateMealPlanPayment(sub.id);
      window.location.href = checkout_url;
    } catch (e: any) {
      setErr(e?.response?.data?.error ?? 'Could not start payment.');
      setPaying(false);
    }
  };

  const planIcon = sub.meal_type === 'breakfast' ? Coffee : UtensilsCrossed;

  /* Progress for active subs */
  const progressPct = isActive && sub.total_days && sub.days_passed != null
    ? Math.min(100, Math.round((sub.days_passed / sub.total_days) * 100))
    : 0;

  /* Days remaining tone */
  const dt = daysTone(sub.days_remaining, sub.status);

  return (
    <div className="space-y-4">
      {live && (
        <div className="card p-4 border-sky-200 bg-sky-50/60 flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-200">
            <Radio className="h-4 w-4 animate-pulse" />
          </div>
          <div className="flex-1 text-[13px] text-sky-900">
            <strong>Waiting for payment confirmation.</strong>
            <p className="text-[12px] mt-0.5 text-sky-800">
              If you&apos;ve just paid, it can take a few seconds to reflect. This page updates automatically.
            </p>
          </div>
        </div>
      )}

      {isActive && sub.days_remaining != null && (
        <div className="card overflow-hidden !p-0">
          {/* Big days remaining banner */}
          <div className={cn('px-6 py-8 text-center border-b', dt.bg)}>
            <div className="text-[11px] uppercase tracking-widest font-bold text-slate-500">
              {sub.days_remaining > 0 ? 'Days remaining' : 'Subscription ended'}
            </div>
            <div className={cn('mt-2 text-6xl font-extrabold tabular-nums leading-none', dt.cls)}>
              {sub.days_remaining}
            </div>
            <div className="mt-2 text-[12px] font-semibold text-slate-600">
              {sub.days_remaining > 0
                ? <>until <strong className="text-slate-800">{fmtDate(sub.end_date)}</strong></>
                : <>ended on {fmtDate(sub.end_date)}</>}
            </div>
          </div>

          {/* Progress bar */}
          {sub.total_days != null && sub.days_passed != null && (
            <div className="px-6 py-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-2">
                <span>Day {sub.days_passed} of {sub.total_days}</span>
                <span className="tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className={cn(
                  'h-full rounded-full transition-all',
                  progressPct >= 100 ? 'bg-slate-400' : 'bg-emerald-500',
                )} style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card overflow-hidden !p-0">
        {/* Header */}
        <div className={cn('px-6 py-5 border-b border-slate-100', meta.bg)}>
          <div className="flex items-center gap-3">
            <div className={cn('grid h-11 w-11 place-items-center rounded-xl bg-white ring-1', meta.ring, meta.iconColor)}>
              <meta.icon className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className={cn('text-[15px] font-extrabold', meta.text)}>{meta.label}</div>
              <div className="text-[12px] text-slate-600 mt-0.5">{meta.desc}</div>
            </div>
          </div>
        </div>

        {/* Code + total */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Subscription code</div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold tracking-[0.15em] font-mono text-slate-800">
                {sub.reference}
              </span>
              <button onClick={copy} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">
              {sub.payment_status === 'paid' ? 'Total paid' : 'Total due'}
            </div>
            <div className={cn(
              'text-2xl font-extrabold tabular-nums',
              sub.payment_status === 'paid' ? 'text-emerald-700' : 'text-amber-700',
            )}>
              {fmtMoney(sub.total_amount)}
            </div>
          </div>
        </div>

        {/* Info grid */}
        <div className="px-6 py-5 space-y-3 border-b border-slate-100">
          <InfoRow icon={Building2} label="Café" value={sub.outlet?.name ?? '—'} />
          <InfoRow
            icon={planIcon}
            label="Plan"
            value={`${sub.plan_name} · ${sub.months} month${sub.months === 1 ? '' : 's'}`}
          />
          {sub.start_date && (
            <InfoRow icon={Calendar} label="Start" value={fmtDate(sub.start_date)} />
          )}
          {sub.end_date && (
            <InfoRow icon={Calendar} label="End" value={fmtDate(sub.end_date)} />
          )}
          {sub.receipt_number && (
            <InfoRow icon={Receipt} label="Receipt №" value={sub.receipt_number} mono />
          )}
        </div>

        {/* Pay button */}
        {canPay && (
          <div className="px-6 py-5 border-t border-slate-100 bg-gradient-to-br from-amber-50/60 to-white">
            <p className="text-[12px] text-slate-600 mb-3">
              Complete payment to activate your subscription.
            </p>
            {err && <div className="text-[12px] text-rose-700 mb-2">{err}</div>}
            <button onClick={pay} disabled={paying} className="btn-primary w-full !py-3">
              {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              Pay {fmtMoney(sub.total_amount)}
            </button>
          </div>
        )}

        {/* Payment history */}
        {sub.payments.length > 0 && (
          <div className="px-6 py-5 border-t border-slate-100">
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2">
              Payment history
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
              {sub.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-slate-800 tabular-nums">
                      {fmtMoney(p.amount)}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {p.payment_date ? fmtDate(p.payment_date) : '—'}
                      {p.method ? ` · ${p.method.replace('_', ' ')}` : ''}
                    </div>
                  </div>
                  {p.reference && (
                    <div className="text-[10px] font-mono text-slate-400 truncate max-w-[120px]">
                      {p.reference}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="px-6 py-4 bg-slate-50/60 flex flex-wrap gap-2">
          <button onClick={onRefresh} className="btn-outline btn-sm flex-1">
            Refresh
          </button>
          {sub.outlet?.slug && (
            <Link href="/meal-plans" className="btn-primary btn-sm flex-1">
              Browse plans
            </Link>
          )}
          <a href={WHATSAPP_LINK(`Hi, about my meal plan ${sub.reference}`)}
             target="_blank" rel="noreferrer"
             className="btn-primary btn-sm flex-1 !bg-emerald-600 hover:!bg-emerald-500">
            <MessageCircle className="h-3.5 w-3.5" /> Contact
          </a>
        </div>
      </div>
    </div>
  );
}

/* ── Helpers ─────────────────────────────────────────── */

function InfoRow({ icon: Icon, label, value, mono = false }: {
  icon: React.ElementType;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">{label}</div>
        <div className={cn(
          'text-[13px] font-semibold text-slate-800 truncate',
          mono && 'font-mono',
        )}>
          {value}
        </div>
      </div>
    </div>
  );
}

function statusMeta(sub: MealPlanSubscription) {
  if (sub.status === 'active') return {
    label: 'Active subscription',
    desc: `Enjoy your meals at ${sub.outlet?.name ?? 'the café'}.`,
    icon: CheckCircle2, bg: 'bg-emerald-50', text: 'text-emerald-700',
    ring: 'ring-emerald-100', iconColor: 'text-emerald-600',
  };
  if (sub.status === 'cancelled') return {
    label: 'Cancelled',
    desc: 'This subscription has been cancelled.',
    icon: Ban, bg: 'bg-rose-50', text: 'text-rose-700',
    ring: 'ring-rose-100', iconColor: 'text-rose-600',
  };
  if (sub.status === 'expired') return {
    label: 'Expired',
    desc: 'This subscription has ended.',
    icon: XCircle, bg: 'bg-slate-100', text: 'text-slate-700',
    ring: 'ring-slate-200', iconColor: 'text-slate-500',
  };
  if (sub.status === 'pending' && sub.payment_status === 'pending') return {
    label: 'Awaiting payment',
    desc: 'Complete payment to activate your meals.',
    icon: Clock, bg: 'bg-amber-50', text: 'text-amber-700',
    ring: 'ring-amber-100', iconColor: 'text-amber-600',
  };
  return {
    label: sub.status,
    desc: '',
    icon: Clock, bg: 'bg-slate-50', text: 'text-slate-700',
    ring: 'ring-slate-100', iconColor: 'text-slate-500',
  };
}

function daysTone(days: number | null, status: string) {
  if (status !== 'active' || days == null || days <= 0) {
    return { bg: 'bg-slate-50', cls: 'text-slate-500' };
  }
  if (days <= 5) return { bg: 'bg-rose-50', cls: 'text-rose-600' };
  if (days <= 10) return { bg: 'bg-amber-50', cls: 'text-amber-600' };
  return { bg: 'bg-emerald-50', cls: 'text-emerald-600' };
}