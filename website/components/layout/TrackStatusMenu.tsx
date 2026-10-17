'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  ChevronDown, ShoppingBag, UtensilsCrossed, BedDouble,
  Search, ArrowRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ITEMS = [
  {
    href: '/order-status',
    label: 'Food order',
    description: 'Track a restaurant order',
    icon: ShoppingBag,
    tone: 'amber' as const,
  },
  {
    href: '/meal-plan-status',
    label: 'Meal plan',
    description: 'Check subscription & days left',
    icon: UtensilsCrossed,
    tone: 'emerald' as const,
  },
  {
    href: '/booking-status',
    label: 'Hostel booking',
    description: 'View reservation & payment',
    icon: BedDouble,
    tone: 'sky' as const,
  },
];

const TONES = {
  amber:   { bg: 'bg-amber-50',   ring: 'ring-amber-100',   text: 'text-amber-600' },
  emerald: { bg: 'bg-emerald-50', ring: 'ring-emerald-100', text: 'text-emerald-600' },
  sky:     { bg: 'bg-sky-50',     ring: 'ring-sky-100',     text: 'text-sky-600' },
};

export function TrackStatusMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          'hidden md:inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors',
          open
            ? 'bg-sky-50 text-sky-700'
            : 'text-slate-700 hover:bg-slate-100 hover:text-sky-700',
        )}
      >
        <Search className="h-3.5 w-3.5" />
        Track
        <ChevronDown
          className={cn('h-3 w-3 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 md:hidden"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            className="absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_12px_40px_-8px_rgba(15,23,42,0.18)] origin-top-right animate-[fadeIn_120ms_ease-out]"
          >
            <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Track your status
            </div>

            {ITEMS.map((item) => {
              const Icon = item.icon;
              const t = TONES[item.tone];
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="group flex items-start gap-3 rounded-xl p-3 hover:bg-slate-50 transition-colors"
                >
                  <div className={cn(
                    'grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1',
                    t.bg, t.ring, t.text,
                  )}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-bold text-slate-900">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {item.description}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 mt-3 group-hover:text-slate-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                </Link>
              );
            })}

            <div className="mt-1 pt-2 border-t border-slate-100 px-3 py-2 text-[10.5px] text-slate-500">
              Use the email + code you received after booking or ordering.
            </div>
          </div>
        </>
      )}
    </div>
  );
}