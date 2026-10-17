'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { useCartStore } from '@/store/useCartStore';
import { fmtMoney } from '@/lib/utils';

export function CartFloating({ currentSlug }: { currentSlug: string }) {
  /* Selectors return computed primitives — `subtotal` is a NUMBER */
  const count    = useCartStore((s) => s.count());
  const subtotal = useCartStore((s) => s.subtotal());
  const slug     = useCartStore((s) => s.outletSlug);

  /* Mount guard — Zustand `persist` only restores on the client */
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  if (!mounted) return null;
  if (count === 0 || slug !== currentSlug) return null;

  return (
    <Link
      href={`/restaurants/${slug}/checkout`}
      className="fixed top-20 right-4 sm:right-6 z-40 flex items-center gap-3 rounded-full bg-slate-900 text-white pl-5 pr-2 py-2 shadow-2xl hover:bg-slate-800 transition"
    >
      <div>
        <div className="text-[10px] font-bold uppercase tracking-widest text-white/60">
          {count} item{count === 1 ? '' : 's'}
        </div>
        <div className="text-[13px] font-extrabold tabular-nums">
          {fmtMoney(subtotal)}
        </div>
      </div>
      <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-500">
        <ShoppingBag className="h-4 w-4" />
      </span>
    </Link>
  );
}