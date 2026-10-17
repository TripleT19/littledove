'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CartLine } from '@/lib/types';

interface CartState {
  outletId: number | null;
  outletSlug: string | null;
  outletName: string | null;
  lines: CartLine[];

  add: (outlet: { id: number; slug: string; name: string }, line: Omit<CartLine, 'quantity'>) => void;
  remove: (menuItemId: number) => void;
  setQty: (menuItemId: number, qty: number) => void;
  clear: () => void;

  count: () => number;
  subtotal: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      outletId: null,
      outletSlug: null,
      outletName: null,
      lines: [],

      add: (outlet, line) => set((state) => {
        // Can't mix outlets in one cart
        const sameOutlet = state.outletId === outlet.id;
        const lines = sameOutlet ? [...state.lines] : [];

        const idx = lines.findIndex((l) => l.menuItemId === line.menuItemId);
        if (idx >= 0) {
          lines[idx] = { ...lines[idx], quantity: lines[idx].quantity + 1 };
        } else {
          lines.push({ ...line, quantity: 1 });
        }

        return {
          outletId: outlet.id,
          outletSlug: outlet.slug,
          outletName: outlet.name,
          lines,
        };
      }),

      remove: (menuItemId) => set((s) => ({
        lines: s.lines.filter((l) => l.menuItemId !== menuItemId),
      })),

      setQty: (menuItemId, qty) => set((s) => ({
        lines: qty <= 0
          ? s.lines.filter((l) => l.menuItemId !== menuItemId)
          : s.lines.map((l) => l.menuItemId === menuItemId ? { ...l, quantity: qty } : l),
      })),

      clear: () => set({ outletId: null, outletSlug: null, outletName: null, lines: [] }),

      count: () => get().lines.reduce((n, l) => n + l.quantity, 0),
      subtotal: () => get().lines.reduce((n, l) => n + l.price * l.quantity, 0),
    }),
    { name: 'ld-cart' },
  ),
);