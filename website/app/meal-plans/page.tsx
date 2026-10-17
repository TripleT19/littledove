'use client';

import { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Loader2, Coffee, UtensilsCrossed, Store, MapPin, CheckCircle2,
  ArrowRight, X, AlertCircle, Calendar, User, Mail, Phone,
  Clock, CreditCard, ShieldCheck, Lock, Sparkles,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import {
  getMealPlanCafes, createMealPlanSubscription, initiateMealPlanPayment,
} from '@/lib/api';
import { fmtMoney, cn } from '@/lib/utils';
import type { MealPlanCafe, MealPlanOption } from '@/lib/types';

/* ── Helpers ─────────────────────────────────────────── */

const money = (n: number | null | undefined) =>
  new Intl.NumberFormat('en-US').format(Number(n ?? 0));

const MEAL_ICON = {
  breakfast: Coffee,
  half_meal: UtensilsCrossed,
  full_meal: UtensilsCrossed,
} as const;

/* ── Page ────────────────────────────────────────────── */

export default function MealPlansPage() {
  const [cafes, setCafes] = useState<MealPlanCafe[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<{ cafe: MealPlanCafe; plan: MealPlanOption } | null>(null);

  useEffect(() => {
    (async () => {
      try { setCafes(await getMealPlanCafes()); }
      finally { setLoading(false); }
    })();
  }, []);

  return (
    <>
      <PageHero
        title="Meal Plans"
        subtitle="Prepay for meals at our campus cafés — skip the queue, save money."
        image="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=2000"
      />

      <Section>
        <Container>
          <div className="max-w-2xl mx-auto text-center mb-10">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 ring-1 ring-emerald-100 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-emerald-700 mb-4">
              <Sparkles className="h-3 w-3" /> Prepay & Save
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Pick a plan that fits you
            </h2>
            <p className="mt-3 text-[15px] text-slate-600 leading-relaxed">
              Choose a café, pick breakfast, half-meal, or full-meal, and pay for 1–6 months upfront.
              Your subscription starts the day you choose.
            </p>
            <Link
              href="/meal-plan-status"
              className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-sky-700 hover:text-sky-800"
            >
              Already subscribed? View your status <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid place-items-center py-24">
              <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
            </div>
          ) : cafes.length === 0 ? (
            <div className="card max-w-lg mx-auto p-12 text-center">
              <Store className="h-10 w-10 text-slate-300 mx-auto" />
              <h3 className="mt-4 text-lg font-bold text-slate-900">No meal plans yet</h3>
              <p className="mt-2 text-sm text-slate-600">
                Our cafés are still finalising their pricing. Check back soon.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {cafes.map((cafe) => (
                <CafeCard
                  key={cafe.id}
                  cafe={cafe}
                  onChoose={(plan) => setSelected({ cafe, plan })}
                />
              ))}
            </div>
          )}
        </Container>
      </Section>

      {selected && (
        <SubscribeModal
          cafe={selected.cafe}
          initialPlan={selected.plan}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

/* ── Café card ───────────────────────────────────────── */

function CafeCard({
  cafe, onChoose,
}: { cafe: MealPlanCafe; onChoose: (plan: MealPlanOption) => void }) {
  const image = cafe.hero_image ??
    'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800';

  return (
    <div className="card overflow-hidden !p-0">
      <div className="relative h-40 overflow-hidden bg-slate-100">
        <Image
          src={image}
          alt={cafe.name}
          fill
          sizes="(max-width:768px) 100vw, 50vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/85 to-transparent" />
        <div className="absolute inset-x-4 bottom-4 text-white">
          {cafe.campus && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/85 mb-0.5">
              <MapPin className="h-3 w-3" />
              {cafe.campus}
            </div>
          )}
          <h3 className="text-xl font-extrabold drop-shadow-sm">{cafe.name}</h3>
        </div>
      </div>

      <div className="p-5 space-y-3">
        <div className="text-[11px] uppercase tracking-widest font-bold text-slate-400">
          Choose your plan
        </div>
        {cafe.plans.map((plan) => {
          const Icon = MEAL_ICON[plan.meal_type];
          return (
            <button
              key={plan.meal_type}
              onClick={() => onChoose(plan)}
              className="w-full flex items-center gap-3 rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40 active:scale-[0.99]"
            >
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                <Icon className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-bold text-slate-900">{plan.label}</div>
                {plan.description && (
                  <div className="text-[11px] text-slate-500 truncate">
                    {plan.description}
                  </div>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="text-[15px] font-extrabold text-emerald-700 tabular-nums">
                  {money(plan.monthly_rate)}
                </div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  MWK / month
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── Subscribe modal ─────────────────────────────────── */

function SubscribeModal({
  cafe, initialPlan, onClose,
}: {
  cafe: MealPlanCafe;
  initialPlan: MealPlanOption;
  onClose: () => void;
}) {
  const router = useRouter();
  const [plan, setPlan]         = useState<MealPlanOption>(initialPlan);
  const [months, setMonths]     = useState(1);
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [name, setName]   = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const total = useMemo(() => plan.monthly_rate * months, [plan, months]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) return setError('Please enter your full name.');
    if (!phone.trim() || phone.replace(/\D/g, '').length < 7) {
      return setError('Please enter a valid phone number.');
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Please enter a valid email address.');
    }
    if (!startDate) return setError('Please pick a start date.');

    setSubmitting(true);
    try {
      const sub = await createMealPlanSubscription({
        outlet_id: cafe.id,
        meal_type: plan.meal_type,
        months,
        start_date: startDate,
        subscriber_name: name.trim(),
        customer_email: email.trim().toLowerCase(),
        customer_phone: phone.trim(),
        notes: notes.trim() || undefined,
      });
      const { checkout_url } = await initiateMealPlanPayment(sub.id);
      window.location.href = checkout_url;
    } catch (err: any) {
      setError(
        err?.response?.data?.error
        ?? err?.response?.data?.message
        ?? 'Could not start your subscription.',
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg my-8 bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
              {cafe.name}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
              Subscribe to a meal plan
            </h2>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={submit} className="px-6 py-5 space-y-4 max-h-[calc(100vh-12rem)] overflow-y-auto">
          {/* Plan */}
          <div>
            <label className="label">Plan</label>
            <div className="grid gap-2">
              {cafe.plans.map((p) => {
                const Icon = MEAL_ICON[p.meal_type];
                const active = p.meal_type === plan.meal_type;
                return (
                  <button
                    key={p.meal_type}
                    type="button"
                    onClick={() => setPlan(p)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition',
                      active
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-slate-200 bg-white hover:border-slate-300',
                    )}
                  >
                    <div className={cn(
                      'grid h-8 w-8 place-items-center rounded-lg',
                      active ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500',
                    )}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-bold text-slate-800">{p.label}</div>
                      {p.description && (
                        <div className="text-[11px] text-slate-500 truncate">{p.description}</div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[13px] font-extrabold text-emerald-700 tabular-nums">
                        {money(p.monthly_rate)}
                      </div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                        / month
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration + start date */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Duration</label>
              <select className="input" value={months}
                onChange={(e) => setMonths(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map((m) => (
                  <option key={m} value={m}>{m} month{m === 1 ? '' : 's'}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label"><Calendar className="inline h-3 w-3 mr-1" />Start date</label>
              <input
                type="date"
                required
                className="input"
                value={startDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
          </div>

          {/* Contact */}
          <div>
            <label className="label"><User className="inline h-3 w-3 mr-1" />Full name <span className="text-rose-500">*</span></label>
            <input required className="input" placeholder="Jane Banda"
              value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label"><Mail className="inline h-3 w-3 mr-1" />Email <span className="text-rose-500">*</span></label>
              <input required type="email" className="input" placeholder="you@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div>
              <label className="label"><Phone className="inline h-3 w-3 mr-1" />Phone <span className="text-rose-500">*</span></label>
              <input required type="tel" className="input tabular-nums" placeholder="+265 991 234 567"
                value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </div>
          </div>

          <div>
            <label className="label">Notes (optional)</label>
            <textarea className="input" rows={2} maxLength={1000}
              value={notes} onChange={(e) => setNotes(e.target.value)}
              placeholder="Allergies, dietary needs, special requests…" />
          </div>

          {/* Summary */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="flex items-center justify-between text-[13px] text-slate-600">
              <span>{money(plan.monthly_rate)} × {months} month{months === 1 ? '' : 's'}</span>
              <span className="tabular-nums font-bold text-slate-900">{money(total)} MWK</span>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-widest font-bold text-slate-500">Total</span>
              <span className="text-xl font-extrabold text-emerald-700 tabular-nums">
                {money(total)} <span className="text-[11px] font-semibold text-slate-500">MWK</span>
              </span>
            </div>
          </div>

          {error && (
            <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>{error}</div>
            </div>
          )}

          <button type="submit" disabled={submitting}
            className={cn('btn-primary w-full !py-3.5', submitting && 'opacity-70')}>
            {submitting
              ? <><Loader2 className="h-4 w-4 animate-spin" /> Redirecting to payment…</>
              : <><CreditCard className="h-4 w-4" /> Pay {money(total)} MWK</>}
          </button>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-500">
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3 text-emerald-600" /> Secure</span>
            <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3 text-emerald-600" /> PayChangu</span>
          </div>
        </form>
      </div>
    </div>
  );
}