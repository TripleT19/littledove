'use client';

import { useState } from 'react';
import { BedDouble, Utensils, Coffee } from 'lucide-react';
import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { BookingForm } from '@/components/hostels/BookingForm';
import { cn } from '@/lib/utils';

type Tab = 'hostel' | 'meal-plan' | 'catering';

const TABS: Array<{ id: Tab; label: string; icon: React.ElementType }> = [
  { id: 'hostel',    label: 'Book a Hostel',  icon: BedDouble },
  { id: 'meal-plan', label: 'Meal Plan',      icon: Utensils },
  { id: 'catering',  label: 'Event Catering', icon: Coffee },
];

export default function BookPage() {
  const [tab, setTab] = useState<Tab>('hostel');

  return (
    <>
      <PageHero
        title="Book with us"
        subtitle="Reserve a bed, activate a meal plan, or enquire about catering."
        image="https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=2000"
      />

      <Section>
        <Container>
          <div className="max-w-4xl mx-auto">
            <div className="flex flex-wrap gap-2 justify-center mb-10">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition',
                      active
                        ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25'
                        : 'bg-white border-2 border-slate-200 text-slate-700 hover:border-sky-300 hover:text-sky-700',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {tab === 'hostel' && (
              <div className="space-y-6">
                <div className="card p-6 bg-sky-50/50 border-sky-100">
                  <p className="text-sm text-slate-700">
                    Ready to book a hostel? Fill in the form below — we&apos;ll confirm within 24 hours.
                    Or pick a specific hostel from{' '}
                    <Link href="/hostels" className="text-sky-700 font-bold underline">the hostels page</Link>.
                  </p>
                </div>
                <BookingForm hostelSlug="boys-hostel-laws-campus" />
              </div>
            )}

            {tab === 'meal-plan' && (
              <div className="card p-10 text-center">
                <Utensils className="h-10 w-10 text-emerald-500 mx-auto" />
                <h3 className="mt-4 text-2xl font-bold text-slate-900">Choose a plan first</h3>
                <p className="mt-2 text-slate-600">Head to the meal plans page to see pricing and sign up.</p>
                <Link href="/meal-plans" className="btn-primary mt-6">View Meal Plans</Link>
              </div>
            )}

            {tab === 'catering' && (
              <div className="card p-10 text-center">
                <Coffee className="h-10 w-10 text-amber-500 mx-auto" />
                <h3 className="mt-4 text-2xl font-bold text-slate-900">Event catering</h3>
                <p className="mt-2 text-slate-600 max-w-md mx-auto">
                  We cater graduations, conferences and private events at both campuses.
                  Send us a message and we&apos;ll prepare a quote.
                </p>
                <Link href="/contact" className="btn-primary mt-6">Request a Quote</Link>
              </div>
            )}
          </div>
        </Container>
      </Section>
    </>
  );
}