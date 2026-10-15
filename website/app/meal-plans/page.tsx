'use client';

import { useState } from 'react';
import Image from 'next/image';
import { CheckCircle2, Loader2, Utensils, Coffee, Soup, MessageCircle } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { PageHero } from '@/components/layout/PageHero';
import { submitMealPlanInquiry } from '@/lib/api';
import { WHATSAPP_LINK } from '@/lib/config';
import { fmtMoney } from '@/lib/utils';

const PLANS = [
  {
    id: 'starter', name: 'Starter', price: 65000, period: 'month', icon: Coffee,
    tagline: 'Just the essentials',
    features: ['Breakfast — Mon to Fri', 'Fresh fruit & tea/coffee', 'Priority morning queue', '1 campus outlet'],
    tone: 'from-sky-500 to-sky-600', popular: false,
  },
  {
    id: 'standard', name: 'Standard', price: 120000, period: 'month', icon: Utensils,
    tagline: 'Best value for most students',
    features: ['Breakfast + lunch — Mon to Sat', 'Full hot meals', 'Weekly rotating menu', 'Both campus outlets', 'Skip the payment queue'],
    tone: 'from-emerald-500 to-emerald-600', popular: true,
  },
  {
    id: 'premium', name: 'Premium', price: 195000, period: 'month', icon: Soup,
    tagline: 'All meals, all week',
    features: ['Breakfast + lunch + dinner', '7 days a week', 'Chef specials included', 'Guest meal voucher (2/month)', 'Both campuses + priority seating'],
    tone: 'from-amber-500 to-amber-600', popular: false,
  },
];

export default function MealPlansPage() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <PageHero
        title="Meal Plans"
        subtitle="Prepaid monthly dining plans that save you money and skip the queue."
        image="https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=2000"
      />

      <Section>
        <Container>
          <SectionHeading
            eyebrow="Plans"
            title="Choose the plan that fits your week"
            description="All plans are billed monthly and can be upgraded or paused anytime."
          />

          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            {PLANS.map((p) => {
              const Icon = p.icon;
              const active = selected === p.id;
              return (
                <div
                  key={p.id}
                  className={`relative card p-7 flex flex-col transition-all ${
                    active ? 'ring-2 ring-emerald-400 shadow-card-hover' : ''
                  } ${p.popular ? 'lg:-translate-y-2 lg:shadow-card-hover' : ''}`}
                >
                  {p.popular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 badge bg-gradient-to-r from-emerald-500 to-sky-500 text-white shadow-md">
                      Most Popular
                    </div>
                  )}
                  <div className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${p.tone} text-white shadow-md`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-2xl font-extrabold text-slate-900">{p.name}</h3>
                  <p className="text-sm text-slate-500 mt-1">{p.tagline}</p>
                  <div className="mt-5 flex items-end gap-1">
                    <div className="text-3xl font-extrabold text-slate-900">{fmtMoney(p.price)}</div>
                    <div className="text-sm text-slate-400 mb-1.5">/{p.period}</div>
                  </div>
                  <ul className="mt-6 space-y-3 flex-1">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-2.5 text-sm text-slate-600">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => {
                      setSelected(p.id);
                      document.getElementById('plan-form')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className={`mt-7 ${p.popular ? 'btn-primary' : 'btn-outline'} w-full`}
                  >
                    Choose {p.name}
                  </button>
                </div>
              );
            })}
          </div>
        </Container>
      </Section>

      <Section id="plan-form" className="bg-white scroll-mt-24">
        <Container>
          <div className="grid gap-10 lg:grid-cols-2 items-start">
            <div className="lg:sticky lg:top-24">
              <SectionHeading
                align="left"
                eyebrow="Sign up"
                title="Start your meal plan"
                description="Send us your details and we'll activate your plan within 24 hours. No card required — pay in person or via mobile money."
              />
              <div className="mt-8 relative aspect-[4/3] rounded-3xl overflow-hidden">
                <Image
                  src="https://images.unsplash.com/photo-1567521464027-f127ff144326?w=1200"
                  alt="Food"
                  fill
                  className="object-cover"
                />
              </div>
              <a
                href={WHATSAPP_LINK('Hi, I want to sign up for a meal plan')}
                target="_blank"
                rel="noreferrer"
                className="btn-primary mt-6 w-full !bg-emerald-600 hover:!bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" /> Prefer WhatsApp? Chat with us
              </a>
            </div>

            <PlanForm selectedPlan={selected} />
          </div>
        </Container>
      </Section>
    </>
  );
}

function PlanForm({ selectedPlan }: { selectedPlan: string | null }) {
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('loading');
    const fd = new FormData(e.currentTarget);
    try {
      const res = await submitMealPlanInquiry({
        full_name: String(fd.get('full_name') ?? '').trim(),
        email:     String(fd.get('email') ?? '').trim() || undefined,
        phone:     String(fd.get('phone') ?? '').trim(),
        plan:      String(fd.get('plan') ?? ''),
        campus:    String(fd.get('campus') ?? ''),
        start_date: String(fd.get('start_date') ?? '') || undefined,
        message:   String(fd.get('message') ?? '').trim() || undefined,
      });
      setState('success');
      setMessage(res?.message ?? 'Thank you! We will be in touch shortly.');
      (e.target as HTMLFormElement).reset();
    } catch (err: any) {
      setState('error');
      setMessage(err?.response?.data?.message ?? 'Something went wrong. Please try again.');
    }
  }

  if (state === 'success') {
    return (
      <div className="card p-10 text-center border-emerald-200 bg-emerald-50/40">
        <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
        <h3 className="mt-4 text-2xl font-bold text-slate-900">All set!</h3>
        <p className="mt-2 text-slate-600">{message}</p>
        <button onClick={() => setState('idle')} className="btn-ghost mt-6 mx-auto">
          Submit another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card p-7 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Full Name *</label>
          <input name="full_name" required className="input" placeholder="Your name" />
        </div>
        <div>
          <label className="label">Phone *</label>
          <input name="phone" required className="input" placeholder="+265 9XX XXX XXX" />
        </div>
      </div>
      <div>
        <label className="label">Email</label>
        <input name="email" type="email" className="input" placeholder="you@example.com" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Plan *</label>
          <select name="plan" required defaultValue={selectedPlan ?? ''} className="input">
            <option value="" disabled>Choose a plan</option>
            {PLANS.map((p) => (
              <option key={p.id} value={p.id}>{p.name} — {fmtMoney(p.price)}/mo</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Campus *</label>
          <select name="campus" required className="input">
            <option value="laws">UNILIA Laws Campus</option>
            <option value="kaningina">UNILIA Kaning&apos;ina Campus</option>
          </select>
        </div>
      </div>
      <div>
        <label className="label">Preferred Start Date</label>
        <input name="start_date" type="date" className="input" />
      </div>
      <div>
        <label className="label">Notes</label>
        <textarea name="message" rows={3} className="input resize-none" placeholder="Dietary needs, questions…" />
      </div>

      {state === 'error' && (
        <div className="rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">{message}</div>
      )}

      <button type="submit" disabled={state === 'loading'} className="btn-primary w-full">
        {state === 'loading' && <Loader2 className="h-4 w-4 animate-spin" />}
        {state === 'loading' ? 'Submitting…' : 'Submit Enquiry'}
      </button>
    </form>
  );
}