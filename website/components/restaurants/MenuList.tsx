'use client';

import Image from 'next/image';
import { Plus, Minus, Star, XCircle, ShoppingBag } from 'lucide-react';
import { useCartStore } from '@/store/useCartStore';
import { fmtMoney, cn } from '@/lib/utils';
import type { MenuCategory, MenuItem } from '@/lib/types';

interface Props {
  outlet: { id: number; slug: string; name: string };
  menu: MenuCategory[];
  accent: string;
}

export function MenuList({ outlet, menu, accent }: Props) {
  if (menu.length === 0) return null;

  return (
    <div className="space-y-14">
      {menu.map((cat) => (
        <MenuCategorySection key={cat.id} outlet={outlet} category={cat} accent={accent} />
      ))}
    </div>
  );
}

function MenuCategorySection({
  outlet, category, accent,
}: { outlet: Props['outlet']; category: MenuCategory; accent: string }) {
  const available = category.items.filter((i) => i.is_available);
  const soldOut   = category.items.filter((i) => !i.is_available);
  if (category.items.length === 0) return null;

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-1">
        <h3 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
          <span className={`h-2 w-2 rounded-full bg-gradient-to-br ${accent}`} />
          {category.name}
        </h3>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
          {available.length} item{available.length === 1 ? '' : 's'}
        </span>
      </div>
      {category.description && (
        <p className="text-[13px] text-slate-500 mb-5 leading-relaxed">{category.description}</p>
      )}
      <div className="mt-4 space-y-2.5">
        {available.map((item) => <MenuRow key={item.id} outlet={outlet} item={item} />)}
        {soldOut.length > 0 && (
          <div className="pt-4">
            <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400 font-bold mb-2">
              Currently unavailable
            </div>
            <div className="space-y-2">
              {soldOut.map((item) => <MenuRow key={item.id} outlet={outlet} item={item} unavailable />)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function MenuRow({
  outlet, item, unavailable = false,
}: { outlet: Props['outlet']; item: MenuItem; unavailable?: boolean }) {
  const add = useCartStore((s) => s.add);
  const lines = useCartStore((s) => s.lines);
  const setQty = useCartStore((s) => s.setQty);
  const activeOutlet = useCartStore((s) => s.outletId);

  const inCart = activeOutlet === outlet.id
    ? lines.find((l) => l.menuItemId === item.id)?.quantity ?? 0
    : 0;

  return (
    <div className={cn(
      'group rounded-2xl border bg-white p-4 transition flex gap-4',
      unavailable
        ? 'border-slate-100 opacity-60'
        : 'border-slate-100 hover:border-sky-200 hover:shadow-[0_12px_28px_-8px_rgba(16,24,40,.12)]',
    )}>
      {item.image && (
        <div className="relative h-20 w-20 shrink-0 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200">
          <Image src={item.image} alt={item.name} fill sizes="80px"
            className="object-cover group-hover:scale-105 transition-transform duration-500" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2 flex-wrap">
          <span className="text-[15px] font-bold text-slate-900 leading-snug">{item.name}</span>
          {item.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest">
              <Star className="h-2.5 w-2.5 fill-amber-600" /> Popular
            </span>
          )}
          {unavailable && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest">
              <XCircle className="h-2.5 w-2.5" /> Sold out
            </span>
          )}
        </div>
        {item.description && (
          <p className="mt-1 text-[13px] text-slate-500 leading-relaxed line-clamp-2">
            {item.description}
          </p>
        )}
      </div>
      <div className="shrink-0 flex flex-col items-end justify-between gap-2">
        <div className={cn('text-[15px] font-extrabold whitespace-nowrap tabular-nums',
          unavailable ? 'text-slate-400' : 'text-emerald-700')}>
          {fmtMoney(item.price)}
        </div>
        {!unavailable && (
          inCart > 0 ? (
            <div className="flex items-center gap-1">
              <button onClick={() => setQty(item.id, inCart - 1)}
                className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 hover:bg-slate-200">
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-6 text-center text-[13px] font-bold tabular-nums">{inCart}</span>
              <button onClick={() => setQty(item.id, inCart + 1)}
                className="grid h-7 w-7 place-items-center rounded-lg bg-sky-600 text-white hover:bg-sky-500">
                <Plus className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => add(outlet, {
                menuItemId: item.id, name: item.name, price: item.price, image: item.image,
              })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 text-white px-3 py-1.5 text-[12px] font-bold hover:bg-sky-500 transition"
            >
              <ShoppingBag className="h-3.5 w-3.5" /> Add
            </button>
          )
        )}
      </div>
    </div>
  );
}