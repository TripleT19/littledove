'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { getUser, canManage, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Pencil, Loader2, Plus, Trash2, RefreshCw, Search, X,
  HelpCircle, BookOpen, Store, Users, Lock, Info, Filter,
  Eye, EyeOff,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
interface MenuRow {
  id: number;
  outlet_id: number;
  outlet?: { id: number; name: string; type?: string } | null;
  inventory_item_id: number | null;
  name: string | null;
  unit: string | null;
  portion_unit: string | null;
  portions_per_unit: number;
  stock_quantity: number;
  total_portions: number;
  price: number;
  cost_price: number;
  is_available: boolean;
}

interface Outlet {
  id: number;
  name: string;
  type: string;
  inventory_outlet_id?: number | null;
}

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary';
  onConfirm: () => Promise<void> | void;
}

const FOOD_OUTLET_TYPES = ['cafe', 'restaurant', 'bakery'];

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function MenuPage() {
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<MenuRow[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  /* Filters */
  const [search, setSearch] = useState('');
  const [outletFilter, setOutletFilter] = useState<number | 'all'>('all');
  const [showFilters, setShowFilters] = useState(false);

  /* Modals */
  const [editing, setEditing] = useState<MenuRow | null>(null);
  const [creating, setCreating] = useState<any | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) {
      setUser({
        ...cached,
        id: Number(cached.id),
        outlet_id: cached.outlet_id != null ? Number(cached.outlet_id) : null,
      });
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [menuRes, outletRes, invRes] = await Promise.all([
        api.get('/menu-items').catch(() => ({ data: [] })),
        api.get('/outlets').catch(() => ({ data: [] })),
        api.get('/inventory').catch(() => ({ data: [] })),
      ]);

      const rawMenu = Array.isArray(menuRes.data) ? menuRes.data : (menuRes.data?.data ?? []);
      setItems(
        rawMenu.map((m: any) => ({
          ...m,
          id: Number(m.id),
          outlet_id: Number(m.outlet_id),
          inventory_item_id:
            m.inventory_item_id != null ? Number(m.inventory_item_id) : null,
          portions_per_unit: Number(m.portions_per_unit) || 1,
          stock_quantity: Number(m.stock_quantity) || 0,
          total_portions: Number(m.total_portions) || 0,
          price: Number(m.price) || 0,
          cost_price: Number(m.cost_price) || 0,
          is_available: !!m.is_available,
        }))
      );

      const rawOutlets = Array.isArray(outletRes.data) ? outletRes.data : (outletRes.data?.data ?? []);
      setOutlets(
        rawOutlets.map((o: any) => ({
          ...o,
          id: Number(o.id),
          inventory_outlet_id:
            o.inventory_outlet_id != null ? Number(o.inventory_outlet_id) : null,
        }))
      );

      const rawInv = Array.isArray(invRes.data) ? invRes.data : (invRes.data?.data ?? []);
      setInventory(
        rawInv.map((i: any) => ({
          ...i,
          id: Number(i.id),
          outlet_id: Number(i.outlet_id),
          quantity: Number(i.quantity) || 0,
          unit_cost: Number(i.unit_cost) || 0,
          portions_per_unit:
            i.portions_per_unit != null ? Number(i.portions_per_unit) : null,
        }))
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* ══════════════════════════════════════════════════════════════════
     ROLE HELPERS
     ══════════════════════════════════════════════════════════════════ */
  const manage = canManage(user?.role);
  const isChef = user?.role === 'chef' || user?.role === 'baker';
  const isManager = ['admin', 'coo', 'manager'].includes(user?.role || '');
  const canSeeMoney = isManager;

  /* ══════════════════════════════════════════════════════════════════
     HELPERS
     ══════════════════════════════════════════════════════════════════ */
  const money = fmtMoney;
  const num = fmtNum;

  const outletName = (id: number | null | undefined): string => {
    if (id == null) return '—';
    const found = outlets.find((o) => Number(o.id) === Number(id));
    return found?.name || `Outlet #${id}`;
  };

  const myOutlet = useMemo(() => {
    if (user?.outlet_id == null) return null;
    return outlets.find((o) => Number(o.id) === Number(user.outlet_id)) || null;
  }, [user, outlets]);

  const myInventoryOutletId = useMemo(() => {
    if (!myOutlet) return null;
    return Number(myOutlet.inventory_outlet_id ?? myOutlet.id);
  }, [myOutlet]);

  const inventoryForOutlet = (outletId: number) => {
    const outlet = outlets.find((o) => Number(o.id) === Number(outletId));
    if (!outlet) return [];
    const effectiveId = Number(outlet.inventory_outlet_id ?? outlet.id);
    return inventory.filter((i) => Number(i.outlet_id) === effectiveId);
  };

  const availableInventoryForCreate = useMemo(() => {
    if (!creating) return [];
    const oid = Number(creating.outlet_id);
    if (!oid) return [];
    const alreadyLinked = new Set(
      items
        .filter((m) => Number(m.outlet_id) === oid)
        .map((m) => Number(m.inventory_item_id))
    );
    return inventoryForOutlet(oid).filter((inv) => !alreadyLinked.has(Number(inv.id)));
  }, [creating, items, inventory, outlets]);

  /* ══════════════════════════════════════════════════════════════════
     FILTER PIPELINE
     ══════════════════════════════════════════════════════════════════ */
  const visibleItems = useMemo(() => {
    let result = [...items];

    if (isChef && myOutlet) {
      const myOutletId = Number(myOutlet.id);
      const sharedIds = new Set<number>();
      sharedIds.add(myOutletId);
      const poolId = Number(myOutlet.inventory_outlet_id ?? myOutlet.id);
      sharedIds.add(poolId);
      outlets.forEach((o) => {
        if (Number(o.inventory_outlet_id) === poolId) sharedIds.add(Number(o.id));
      });
      result = result.filter((m) => sharedIds.has(Number(m.outlet_id)));
    }

    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (m) =>
          (m.name || '').toLowerCase().includes(q) ||
          outletName(m.outlet_id).toLowerCase().includes(q)
      );
    }

    if (manage && outletFilter !== 'all') {
      result = result.filter((m) => Number(m.outlet_id) === Number(outletFilter));
    }

    result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    return result;
  }, [items, isChef, myOutlet, outlets, search, manage, outletFilter, inventory]);

  const inventoryOutlets = useMemo(() => {
    const ids = new Set(items.map((m) => Number(m.outlet_id)));
    return outlets.filter((o) => ids.has(Number(o.id)));
  }, [items, outlets]);

  const hasActiveFilter = search || outletFilter !== 'all';

  /* ══════════════════════════════════════════════════════════════════
     CONFIRM
     ══════════════════════════════════════════════════════════════════ */
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      await confirm.onConfirm();
      setConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const saveEdit = async () => {
    if (!editing) return;
    if (!editing.price || Number(editing.price) <= 0)
      return toast.error('Price must be greater than 0');

    setSaving(true);
    try {
      await api.patch(`/menu-items/${editing.id}`, {
        price: Number(editing.price),
        is_available: !!editing.is_available,
      });
      toast.success('Price updated');
      setEditing(null);
      await load();
    } catch (e) {
      toast.error(getErr(e));
    } finally {
      setSaving(false);
    }
  };

  const saveNew = async () => {
    if (!creating) return;
    if (!creating.inventory_item_id) return toast.error('Pick an inventory item');
    if (!creating.price || Number(creating.price) <= 0)
      return toast.error('Price must be greater than 0');

    setSaving(true);
    try {
      await api.post('/menu-items', {
        inventory_item_id: Number(creating.inventory_item_id),
        price: Number(creating.price),
        is_available: true,
      });
      toast.success('Price saved');
      setCreating(null);
      await load();
    } catch (e) {
      toast.error(getErr(e));
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (row: MenuRow) =>
    setConfirm({
      title: `Remove "${row.name}" from the menu?`,
      message:
        'This removes the price. The underlying inventory item and its stock remain untouched.',
      confirmLabel: 'Remove',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/menu-items/${row.id}`);
          toast.success('Removed from menu');
          await load();
        } catch (e) {
          toast.error(getErr(e));
        }
      },
    });

  const openCreateModal = () => {
    const defaultOutletId =
      myOutlet?.id ??
      outlets.find((o) => FOOD_OUTLET_TYPES.includes(o.type))?.id ??
      outlets[0]?.id ??
      0;
    setCreating({
      outlet_id: defaultOutletId,
      inventory_item_id: null,
      price: 0,
    });
  };

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Menu Pricing"
        subtitle={
          manage
            ? 'Set the selling price per portion for each inventory item'
            : 'Selling prices for your outlet’s dishes'
        }
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline" title="Refresh">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {manage && (
              <button className="btn-accent" disabled={!outlets.length} onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Set Price</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
          </div>
        }
      />

      {/* Context banner for chefs / bakers */}
      {isChef && myOutlet && (
        <div className="card mb-4 flex items-center gap-3 text-sm text-slate-700 !py-3">
          <Store className="h-4 w-4 text-sky-500 shrink-0" />
          <span>
            You are working at <strong>{outletName(myOutlet.id)}</strong>
          </span>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TOOLBAR
         ══════════════════════════════════════════════════════════════ */}
      <div className="card mb-4 !p-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              className="input pl-10 pr-10"
              placeholder="Search dish or outlet…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5 text-slate-500" />
              </button>
            )}
          </div>

          {manage && (
            <button
              onClick={() => setShowFilters((v) => !v)}
              className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}
            >
              <Filter className="h-4 w-4" />
              <span className="hidden sm:inline">Filter</span>
              {outletFilter !== 'all' && (
                <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />
              )}
            </button>
          )}
        </div>

        {showFilters && manage && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <label className="label">Outlet</label>
            <select
              className="input"
              value={outletFilter}
              onChange={(e) =>
                setOutletFilter(e.target.value === 'all' ? 'all' : +e.target.value)
              }
            >
              <option value="all">All outlets</option>
              {inventoryOutlets.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </div>
        )}

        {hasActiveFilter && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing <strong>{visibleItems.length}</strong> of {items.length} prices
            </span>
            <button
              onClick={() => { setSearch(''); setOutletFilter('all'); }}
              className="text-sky-600 hover:text-sky-700 font-semibold"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         DESKTOP TABLE
         ══════════════════════════════════════════════════════════════ */}
      <div className="hidden md:block card overflow-hidden !p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100">
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Item</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Outlet</th>
                <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Stock</th>
                <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Portions</th>
                <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Price</th>
                {canSeeMoney && (
                  <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Cost</th>
                )}
                {canSeeMoney && (
                  <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Margin</th>
                )}
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Status</th>
                {manage && (
                  <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5 py-2">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((m) => {
                const margin = m.price - m.cost_price;
                const pct = m.price ? ((margin / m.price) * 100).toFixed(0) : 0;

                return (
                  <tr
                    key={m.id}
                    className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/60 transition"
                  >
                    <td className="px-2.5 py-2 font-semibold text-slate-800 whitespace-nowrap">
                      {m.name || '—'}
                    </td>
                    <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">
                      {outletName(m.outlet_id)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-slate-700 whitespace-nowrap tabular-nums">
                      {num(m.stock_quantity)} <span className="text-slate-400 text-[10px]">{m.unit}</span>
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-brand-700 whitespace-nowrap tabular-nums">
                      {num(m.total_portions)}{' '}
                      <span className="text-slate-400 text-[10px] font-normal">{m.portion_unit}</span>
                    </td>
                    <td className="px-2.5 py-2 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                      {money(m.price)}
                    </td>
                    {canSeeMoney && (
                      <td className="px-2.5 py-2 text-right text-slate-600 whitespace-nowrap tabular-nums">
                        {money(m.cost_price)}
                      </td>
                    )}
                    {canSeeMoney && (
                      <td className="px-2.5 py-2 text-right font-semibold text-emerald-700 whitespace-nowrap tabular-nums">
                        {money(margin)}{' '}
                        <span className="text-slate-400 text-[10px] font-normal">({pct}%)</span>
                      </td>
                    )}
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      {m.is_available ? (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                          On menu
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-600">
                          Hidden
                        </span>
                      )}
                    </td>
                    {manage && (
                      <td className="px-2.5 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => setEditing({ ...m })}
                            className="btn-outline !px-2 !py-1 !text-[11px]"
                            title="Edit price"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => requestDelete(m)}
                            className="btn-danger !px-2 !py-1 !text-[11px]"
                            title="Remove from menu"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {!visibleItems.length && !loading && (
                <tr>
                  <td
                    colSpan={manage ? (canSeeMoney ? 9 : 7) : canSeeMoney ? 8 : 6}
                    className="py-14 text-center text-slate-400"
                  >
                    <BookOpen className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    {items.length
                      ? 'No prices match the current filters.'
                      : 'No prices set yet.'}
                    {manage && !items.length && (
                      <div className="mt-2">
                        <button
                          onClick={openCreateModal}
                          className="text-sky-600 hover:text-sky-700 underline font-semibold text-[12px]"
                        >
                          Set the first price
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              )}
              {loading && !items.length && (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
         MOBILE CARDS
         ══════════════════════════════════════════════════════════════ */}
      <div className="md:hidden space-y-3">
        {visibleItems.map((m) => {
          const margin = m.price - m.cost_price;
          const pct = m.price ? ((margin / m.price) * 100).toFixed(0) : '0';

          return (
            <div key={m.id} className="card !p-0 overflow-hidden">
              {/* Header */}
              <div className="flex items-start gap-3 p-3.5">
                <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                  m.is_available
                    ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                    : 'bg-slate-100 text-slate-500 ring-slate-200'
                }`}>
                  <BookOpen className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold text-slate-900 truncate">
                    {m.name || '—'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                    {outletName(m.outlet_id)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                    {num(m.stock_quantity)} {m.unit || ''} in stock
                    {m.total_portions > 0 && (
                      <> · {num(m.total_portions)} {m.portion_unit || 'portions'}</>
                    )}
                  </div>
                </div>
                {m.is_available ? (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                    <Eye className="h-2.5 w-2.5" /> Live
                  </span>
                ) : (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-600 ring-1 ring-slate-200">
                    <EyeOff className="h-2.5 w-2.5" /> Hidden
                  </span>
                )}
              </div>

              {/* Price / Cost / Margin strip */}
              <div className={`grid ${
                canSeeMoney ? 'grid-cols-3' : 'grid-cols-1'
              } divide-x divide-slate-100 border-t border-slate-100`}>
                <div className="px-3 py-2.5">
                  <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                    Price
                  </div>
                  <div className="text-[14px] font-bold text-slate-900 mt-0.5 tabular-nums">
                    {money(m.price)}
                  </div>
                  <div className="text-[9px] text-slate-400">per {m.portion_unit || 'portion'}</div>
                </div>

                {canSeeMoney && (
                  <div className="px-3 py-2.5">
                    <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                      Cost
                    </div>
                    <div className="text-[13px] font-semibold text-slate-700 mt-0.5 tabular-nums">
                      {money(m.cost_price)}
                    </div>
                    <div className="text-[9px] text-slate-400">per portion</div>
                  </div>
                )}

                {canSeeMoney && (
                  <div className={`px-3 py-2.5 ${
                    margin >= 0 ? 'bg-emerald-50/40' : 'bg-red-50/40'
                  }`}>
                    <div className={`text-[9px] uppercase tracking-wider font-bold ${
                      margin >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}>
                      Margin
                    </div>
                    <div className={`text-[13px] font-bold mt-0.5 tabular-nums ${
                      margin >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}>
                      {money(margin)}
                    </div>
                    <div className="text-[9px] text-slate-500">{pct}%</div>
                  </div>
                )}
              </div>

              {/* Actions */}
              {manage && (
                <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                  <button
                    onClick={() => setEditing({ ...m })}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit Price
                  </button>
                  <button
                    onClick={() => requestDelete(m)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 active:bg-red-100 transition shrink-0"
                    title="Remove from menu"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {!visibleItems.length && !loading && (
          <div className="card py-14 text-center text-slate-400">
            <BookOpen className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <div className="text-[12px] font-semibold text-slate-600">
              {items.length ? 'No prices match the filters.' : 'No prices set yet.'}
            </div>
            {manage && !items.length && (
              <button onClick={openCreateModal} className="btn-primary mt-4 inline-flex">
                <Plus className="h-4 w-4" /> Set first price
              </button>
            )}
          </div>
        )}

        {loading && !items.length && (
          <div className="card py-14 text-center">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
            <div className="text-[12px] text-slate-500 mt-2">Loading menu prices…</div>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════
         EDIT MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Edit Price"
        maxWidth="max-w-md"
      >
        {editing && (
          <div className="space-y-4">
            <div className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-100">
              <strong>{editing.name}</strong>
              <div className="text-xs mt-1 text-sky-800 tabular-nums">
                {num(editing.stock_quantity)} {editing.unit} in stock ·{' '}
                {editing.portions_per_unit} {editing.portion_unit}/{editing.unit} ·{' '}
                {num(editing.total_portions)} {editing.portion_unit} available
              </div>
            </div>

            <div>
              <label className="label">Selling Price per Portion (MWK)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                inputMode="decimal"
                className="input tabular-nums"
                autoFocus
                value={editing.price}
                onChange={(e) =>
                  setEditing({ ...editing, price: Number(e.target.value) || 0 })
                }
              />
              {canSeeMoney && (
                <p className="mt-1 text-xs text-slate-500">
                  Cost per portion: <strong className="tabular-nums">{money(editing.cost_price)}</strong>
                </p>
              )}
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={!!editing.is_available}
                onChange={(e) =>
                  setEditing({ ...editing, is_available: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 shrink-0"
              />
              <span className="text-sm text-slate-700">Show on menu</span>
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditing(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={saveEdit} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Price'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         CREATE MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!creating}
        onClose={() => setCreating(null)}
        title="Set Menu Price"
        maxWidth="max-w-lg"
      >
        {creating && (
          <div className="space-y-4">
            <div>
              <label className="label">Outlet</label>
              <select
                className="input"
                value={creating.outlet_id}
                onChange={(e) =>
                  setCreating({
                    ...creating,
                    outlet_id: Number(e.target.value),
                    inventory_item_id: null,
                  })
                }
              >
                {outlets
                  .filter((o) => FOOD_OUTLET_TYPES.includes(o.type))
                  .map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
              </select>
            </div>

            <div>
              <label className="label">Inventory Item</label>
              {availableInventoryForCreate.length ? (
                <>
                  <select
                    className="input"
                    value={creating.inventory_item_id ?? ''}
                    onChange={(e) =>
                      setCreating({
                        ...creating,
                        inventory_item_id: e.target.value ? +e.target.value : null,
                      })
                    }
                  >
                    <option value="">— Select an item —</option>
                    {availableInventoryForCreate.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.name} — {num(inv.quantity)} {inv.unit}
                        {inv.portions_per_unit
                          ? ` · ${inv.portions_per_unit} ${inv.portion_label || 'portion'}/${inv.unit}`
                          : ''}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Only inventory items without a menu price are shown.
                  </p>
                </>
              ) : (
                <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-100 flex items-start gap-2">
                  <Info className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>
                    No inventory items available for this outlet. Every item already has a price, or none exist yet.
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="label">Selling Price per Portion (MWK)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                inputMode="decimal"
                className="input tabular-nums"
                placeholder="e.g. 4500"
                value={creating.price}
                onChange={(e) =>
                  setCreating({ ...creating, price: Number(e.target.value) || 0 })
                }
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setCreating(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button
                onClick={saveNew}
                disabled={saving || !creating.inventory_item_id}
                className="btn-primary w-full sm:w-auto"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Price'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         CONFIRM MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!confirm}
        onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.title ?? ''}
        maxWidth="max-w-md"
      >
        {confirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                  confirm.variant === 'danger'
                    ? 'bg-red-50 text-red-600 ring-red-100'
                    : confirm.variant === 'success'
                      ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                      : 'bg-sky-50 text-sky-600 ring-sky-100'
                }`}
              >
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1">{confirm.message}</p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => setConfirm(null)}
                disabled={confirmBusy}
                className="btn-outline w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                onClick={runConfirm}
                disabled={confirmBusy}
                className={`w-full sm:w-auto ${
                  confirm.variant === 'danger'
                    ? 'btn-danger'
                    : confirm.variant === 'success'
                      ? 'btn-success'
                      : 'btn-primary'
                }`}
              >
                {confirmBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : confirm.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}