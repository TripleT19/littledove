'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { getUser, canManage, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Pencil, Loader2, Plus, Trash2, RefreshCw, Search, Store,
  HelpCircle, Package, TrendingUp, TrendingDown, AlertTriangle,
  Filter, ArrowUpDown, X, Users, Lock, Info,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
interface InventoryItem {
  id: number;
  outlet_id: number;
  outlet?: { id: number; name: string } | null;
  name: string;
  unit: string;
  portions_per_unit: number | null;
  portion_unit: string | null;
  portion_label?: string;
  quantity: number;
  reorder_level: number;
  unit_cost: number;
  total_portions?: number;
}

interface Outlet {
  id: number;
  name: string;
  type: string;
  campus: string | null;
  inventory_outlet_id?: number | null;
}

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary';
  onConfirm: () => Promise<void> | void;
}

type SortKey = 'name' | 'quantity' | 'reorder_level' | 'unit_cost';
type SortDir = 'asc' | 'desc';
type StockFilter = 'all' | 'low' | 'ok';

const FOOD_OUTLET_TYPES = ['cafe', 'restaurant', 'bakery'];

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function InventoryPage() {
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  /* Filters */
  const [search, setSearch] = useState('');
  const [outletFilter, setOutletFilter] = useState<number | 'all'>('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [showFilters, setShowFilters] = useState(false);

  /* Modals */
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [creating, setCreating] = useState<Partial<InventoryItem> | null>(null);
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null);
  const [adjustAmount, setAdjustAmount] = useState(0);
  const [adjustReason, setAdjustReason] = useState('');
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

  useEffect(() => {
    api.get('/outlets')
      .then((r) => {
        const raw = Array.isArray(r.data) ? r.data : (r.data?.data ?? []);
        setOutlets(
          raw.map((o: any) => ({
            ...o,
            id: Number(o.id),
            inventory_outlet_id:
              o.inventory_outlet_id != null ? Number(o.inventory_outlet_id) : null,
          }))
        );
      })
      .catch(() => toast.error('Failed to load outlets'));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/inventory');
      const raw = Array.isArray(data) ? data : (data?.data ?? []);
      setItems(
        raw.map((i: any) => ({
          ...i,
          id: Number(i.id),
          outlet_id: Number(i.outlet_id),
          quantity: Number(i.quantity),
          reorder_level: Number(i.reorder_level),
          unit_cost: Number(i.unit_cost),
          portions_per_unit:
            i.portions_per_unit != null ? Number(i.portions_per_unit) : null,
          total_portions:
            i.total_portions != null ? Number(i.total_portions) : undefined,
        }))
      );
    } catch {
      setItems([]);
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

  const myInventoryOutlet = useMemo(() => {
    if (myInventoryOutletId == null) return null;
    return outlets.find((o) => Number(o.id) === myInventoryOutletId) || null;
  }, [myInventoryOutletId, outlets]);

  const sharingOutletsFor = (ownerId: number | null | undefined): Outlet[] => {
    if (ownerId == null) return [];
    return outlets.filter(
      (o) => o.inventory_outlet_id != null && Number(o.inventory_outlet_id) === Number(ownerId)
    );
  };

  /* ══════════════════════════════════════════════════════════════════
     FILTER + SORT PIPELINE
     ══════════════════════════════════════════════════════════════════ */
  const visibleItems = useMemo(() => {
    let result = [...items];

    if (isChef && myInventoryOutletId != null) {
      result = result.filter((i) => Number(i.outlet_id) === Number(myInventoryOutletId));
    }

    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          outletName(i.outlet_id).toLowerCase().includes(q)
      );
    }

    if (manage && outletFilter !== 'all') {
      result = result.filter((i) => Number(i.outlet_id) === Number(outletFilter));
    }

    if (stockFilter === 'low') {
      result = result.filter((i) => Number(i.quantity) <= Number(i.reorder_level));
    } else if (stockFilter === 'ok') {
      result = result.filter((i) => Number(i.quantity) > Number(i.reorder_level));
    }

    result.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':          cmp = a.name.localeCompare(b.name); break;
        case 'quantity':      cmp = Number(a.quantity) - Number(b.quantity); break;
        case 'reorder_level': cmp = Number(a.reorder_level) - Number(b.reorder_level); break;
        case 'unit_cost':     cmp = Number(a.unit_cost) - Number(b.unit_cost); break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return result;
  }, [items, isChef, myInventoryOutletId, search, manage, outletFilter, stockFilter, sortKey, sortDir, outlets]);

  const stats = useMemo(() => {
    const totalValue = visibleItems.reduce(
      (sum, i) => sum + Number(i.quantity) * Number(i.unit_cost),
      0
    );
    const lowStock = visibleItems.filter(
      (i) => Number(i.quantity) <= Number(i.reorder_level)
    ).length;
    return { count: visibleItems.length, totalValue, lowStock };
  }, [visibleItems]);

  const inventoryOutlets = useMemo(() => {
    const ids = new Set(items.map((i) => Number(i.outlet_id)));
    return outlets.filter((o) => ids.has(Number(o.id)));
  }, [items, outlets]);

  const hasActiveFilter = search || outletFilter !== 'all' || stockFilter !== 'all';

  const clearAllFilters = () => {
    setSearch('');
    setOutletFilter('all');
    setStockFilter('all');
  };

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
    if (!editing.name.trim()) return toast.error('Item name is required');
    setSaving(true);
    try {
      await api.patch(`/inventory/${editing.id}`, {
        name: editing.name.trim(),
        unit: editing.unit,
        portions_per_unit:
          editing.portions_per_unit != null && editing.portions_per_unit !== 0
            ? Number(editing.portions_per_unit)
            : null,
        portion_unit: editing.portion_unit || null,
        quantity: Number(editing.quantity),
        reorder_level: Number(editing.reorder_level),
        unit_cost: Number(editing.unit_cost),
      });
      toast.success('Item updated');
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
    if (!creating.name?.trim()) return toast.error('Item name is required');
    if (!creating.outlet_id) return toast.error('Pick an outlet');
    setSaving(true);
    try {
      await api.post('/inventory', {
        outlet_id: Number(creating.outlet_id),
        name: creating.name.trim(),
        unit: creating.unit || 'kg',
        portions_per_unit:
          creating.portions_per_unit != null && creating.portions_per_unit !== 0
            ? Number(creating.portions_per_unit)
            : null,
        portion_unit: creating.portion_unit || null,
        quantity: Number(creating.quantity ?? 0),
        reorder_level: Number(creating.reorder_level ?? 0),
        unit_cost: Number(creating.unit_cost ?? 0),
      });
      toast.success('Item added');
      setCreating(null);
      await load();
    } catch (e) {
      toast.error(getErr(e));
    } finally {
      setSaving(false);
    }
  };

  const saveAdjust = async () => {
    if (!adjusting) return;
    if (!adjustAmount || adjustAmount === 0) {
      return toast.error('Enter a non-zero amount to add or remove.');
    }
    setSaving(true);
    try {
      await api.post(`/inventory/${adjusting.id}/adjust`, {
        delta: adjustAmount,
        reason: adjustReason || null,
      });
      toast.success(
        adjustAmount > 0
          ? `Added ${num(Math.abs(adjustAmount))} ${adjusting.unit}`
          : `Removed ${num(Math.abs(adjustAmount))} ${adjusting.unit}`
      );
      setAdjusting(null);
      setAdjustAmount(0);
      setAdjustReason('');
      await load();
    } catch (e) {
      toast.error(getErr(e));
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (item: InventoryItem) =>
    setConfirm({
      title: `Delete "${item.name}"?`,
      message:
        'This will permanently remove the item from inventory. Any menu pricing linked to it may also be affected.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/inventory/${item.id}`);
          toast.success('Item deleted');
          await load();
        } catch (e) {
          toast.error(getErr(e));
        }
      },
    });

  const openCreateModal = () => {
    const defaultOutletId =
      myInventoryOutlet?.id ??
      outlets.find((o) => FOOD_OUTLET_TYPES.includes(o.type))?.id ??
      outlets[0]?.id ??
      0;
    setCreating({
      outlet_id: defaultOutletId,
      name: '',
      unit: 'kg',
      portions_per_unit: null,
      portion_unit: 'portion',
      quantity: 0,
      reorder_level: 0,
      unit_cost: 0,
    });
  };

  const openAdjust = (item: InventoryItem) => {
    setAdjusting({ ...item });
    setAdjustAmount(0);
    setAdjustReason('');
  };

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Inventory"
        subtitle={
          manage
            ? 'Manage stock, unit costs, portion yields and reorder thresholds'
            : 'Raw materials and current stock levels for your outlet'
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
                <span className="hidden sm:inline">Add Item</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
          </div>
        }
      />

      {/* Context banner */}
      {isChef && myOutlet && (
        <div className="card mb-4 !py-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <div className="flex items-center gap-2 text-slate-700">
              <Store className="h-4 w-4 text-sky-500 shrink-0" />
              <span>You are working at <strong>{myOutlet.name}</strong></span>
            </div>

            {myInventoryOutletId !== Number(myOutlet.id) && myInventoryOutlet && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Users className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>
                  Viewing <strong className="text-slate-700">{myInventoryOutlet.name}</strong>
                  {' '}shared stock pool
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stats strip — 2 cols on mobile */}
      <div className={`grid gap-3 mb-4 ${
        canSeeMoney ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'
      }`}>
        <div className="card !p-3 sm:!p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">
                Items
              </div>
              <div className="mt-1 text-base sm:text-2xl font-bold text-slate-800 tabular-nums">
                {stats.count}
              </div>
            </div>
            <div className="grid h-8 w-8 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
              <Package className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
        </div>

        {canSeeMoney && (
          <div className="card !p-3 sm:!p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">
                  Stock Value
                </div>
                <div className="mt-1 text-base sm:text-2xl font-bold text-emerald-700 tabular-nums break-words leading-tight">
                  {money(stats.totalValue)}
                </div>
              </div>
              <div className="grid h-8 w-8 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </div>
          </div>
        )}

        <div className="card !p-3 sm:!p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">
                Reorder
              </div>
              <div className="mt-1 text-base sm:text-2xl font-bold text-amber-600 tabular-nums">
                {stats.lowStock}
              </div>
            </div>
            <div className="grid h-8 w-8 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
              <AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="card mb-4 !p-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              className="input pl-10 pr-10"
              placeholder="Search by item name…"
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

          {/* Sort — compact on mobile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ArrowUpDown className="h-4 w-4 text-slate-400 hidden sm:block" />
            <select
              className="input !py-2 !w-auto text-[12px]"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
            >
              <option value="name">Name</option>
              <option value="quantity">Stock</option>
              <option value="reorder_level">Reorder level</option>
              {canSeeMoney && <option value="unit_cost">Unit cost</option>}
            </select>
            <button
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              className="btn-outline btn-sm shrink-0"
              title={sortDir === 'asc' ? 'Ascending' : 'Descending'}
            >
              {sortDir === 'asc' ? '↑' : '↓'}
            </button>
          </div>

          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}
          >
            <Filter className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
            {(outletFilter !== 'all' || stockFilter !== 'all') && (
              <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />
            )}
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
            {manage && (
              <div>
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
            <div>
              <label className="label">Stock status</label>
              <select
                className="input"
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as StockFilter)}
              >
                <option value="all">All items</option>
                <option value="low">Needs reorder</option>
                <option value="ok">Healthy stock</option>
              </select>
            </div>
          </div>
        )}

        {hasActiveFilter && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing <strong>{stats.count}</strong> of {items.length} items
            </span>
            <button
              onClick={clearAllFilters}
              className="text-sky-600 hover:text-sky-700 font-semibold"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         DESKTOP TABLE
         ══════════════════════════════════════════════════════════════ */}
      <div className="hidden md:block card overflow-hidden !p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                {manage && <th>Outlet</th>}
                <th className="text-right">Stock</th>
                <th className="text-right">Portions / Unit</th>
                <th className="text-right">Available Portions</th>
                {canSeeMoney && <th className="text-right">Unit Cost</th>}
                {canSeeMoney && <th className="text-right">Stock Value</th>}
                <th>Status</th>
                {manage && <th className="text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((i) => {
                const stockValue = Number(i.quantity) * Number(i.unit_cost);
                const low = Number(i.quantity) <= Number(i.reorder_level);
                return (
                  <tr key={i.id}>
                    <td className="font-semibold">{i.name}</td>
                    {manage && <td>{outletName(i.outlet_id)}</td>}
                    <td className="text-right">
                      {num(i.quantity)} {i.unit}
                    </td>
                    <td className="text-right text-xs text-slate-500">
                      {i.portions_per_unit
                        ? `${i.portions_per_unit} ${i.portion_unit || 'portion'}/${i.unit}`
                        : '—'}
                    </td>
                    <td className="text-right font-semibold text-brand-700">
                      {i.total_portions != null
                        ? num(i.total_portions)
                        : i.portions_per_unit
                          ? num(Number(i.quantity) * Number(i.portions_per_unit))
                          : '—'}
                    </td>
                    {canSeeMoney && <td className="text-right">{money(i.unit_cost)}</td>}
                    {canSeeMoney && (
                      <td className="text-right font-semibold">{money(stockValue)}</td>
                    )}
                    <td>
                      {low ? (
                        <span className="badge-red inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Reorder
                        </span>
                      ) : (
                        <span className="badge-green">OK</span>
                      )}
                    </td>
                    {manage && (
                      <td className="text-right">
                        <div className="flex justify-end gap-2 flex-wrap">
                          <button
                            onClick={() => openAdjust(i)}
                            className="btn-primary btn-sm"
                            title="Adjust stock"
                          >
                            <TrendingUp className="h-3 w-3" /> Adjust
                          </button>
                          <button
                            onClick={() => setEditing({ ...i })}
                            className="btn-outline btn-sm"
                            title="Edit item"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => requestDelete(i)}
                            className="btn-danger btn-sm"
                            title="Delete item"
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
                    <Package className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    {items.length
                      ? 'No items match the current filters.'
                      : 'No inventory items yet.'}
                    {manage && !items.length && (
                      <div className="mt-2">
                        <button
                          onClick={openCreateModal}
                          className="text-sky-600 hover:text-sky-700 underline font-semibold"
                        >
                          Add the first item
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
        {visibleItems.map((i) => {
          const stockValue = Number(i.quantity) * Number(i.unit_cost);
          const low = Number(i.quantity) <= Number(i.reorder_level);
          const portions = i.total_portions != null
            ? i.total_portions
            : i.portions_per_unit
              ? Number(i.quantity) * Number(i.portions_per_unit)
              : null;

          return (
            <div key={i.id} className="card !p-0 overflow-hidden">
              {/* Header */}
              <div className="flex items-start gap-3 p-3.5">
                <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                  low ? 'bg-amber-50 text-amber-600 ring-amber-100'
                      : 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                }`}>
                  <Package className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold text-slate-900 leading-snug">
                    {i.name}
                  </div>
                  {manage && (
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                      {outletName(i.outlet_id)}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {i.portions_per_unit
                      ? `${i.portions_per_unit} ${i.portion_unit || 'portion'}/${i.unit}`
                      : 'No portion yield set'}
                  </div>
                </div>
                <div className="shrink-0">
                  {low ? (
                    <span className="badge-red inline-flex items-center gap-1 text-[9px]">
                      <AlertTriangle className="h-2.5 w-2.5" /> Reorder
                    </span>
                  ) : (
                    <span className="badge-green text-[9px]">OK</span>
                  )}
                </div>
              </div>

              {/* Amounts grid */}
              <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
                <div className="px-3 py-2.5">
                  <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                    Stock
                  </div>
                  <div className="text-[13px] font-bold text-slate-800 mt-0.5 tabular-nums">
                    {num(i.quantity)} {i.unit}
                  </div>
                  {portions != null && (
                    <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                      ≈ {num(portions)} {i.portion_unit || 'portions'}
                    </div>
                  )}
                </div>
                {canSeeMoney ? (
                  <div className="px-3 py-2.5 text-right">
                    <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                      Stock Value
                    </div>
                    <div className="text-[13px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {money(stockValue)}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                      {money(i.unit_cost)}/{i.unit}
                    </div>
                  </div>
                ) : (
                  <div className="px-3 py-2.5 text-right">
                    <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                      Reorder at
                    </div>
                    <div className="text-[13px] font-bold text-slate-800 mt-0.5 tabular-nums">
                      {num(i.reorder_level)} {i.unit}
                    </div>
                  </div>
                )}
              </div>

              {/* Actions */}
              {manage ? (
                <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                  <button
                    onClick={() => openAdjust(i)}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-sky-600 active:bg-sky-700 transition"
                  >
                    <TrendingUp className="h-3.5 w-3.5" /> Adjust
                  </button>
                  <button
                    onClick={() => setEditing({ ...i })}
                    className="flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition shrink-0"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => requestDelete(i)}
                    className="flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 active:bg-red-100 transition shrink-0"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
                  <div className="px-3 py-2.5">
                    <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                      Reorder Level
                    </div>
                    <div className="text-[12px] font-semibold text-slate-700 mt-0.5 tabular-nums">
                      {num(i.reorder_level)} {i.unit}
                    </div>
                  </div>
                  <div className="px-3 py-2.5 text-right">
                    <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                      Status
                    </div>
                    <div className={`text-[12px] font-bold mt-0.5 ${
                      low ? 'text-amber-700' : 'text-emerald-700'
                    }`}>
                      {low ? 'Needs reorder' : 'Healthy'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {!visibleItems.length && !loading && (
          <div className="card py-14 text-center text-slate-400">
            <Package className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <div className="text-[12px] font-semibold text-slate-600">
              {items.length
                ? 'No items match the current filters.'
                : 'No inventory items yet.'}
            </div>
            {manage && !items.length && (
              <button onClick={openCreateModal} className="btn-primary mt-4 inline-flex">
                <Plus className="h-4 w-4" /> Add first item
              </button>
            )}
          </div>
        )}

        {loading && !items.length && (
          <div className="card py-14 text-center">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
            <div className="text-[12px] text-slate-500 mt-2">Loading inventory…</div>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════
         EDIT MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Edit Inventory Item"
        maxWidth="max-w-2xl"
      >
        {editing && (
          <div className="space-y-4">
            {/* Sharing info */}
            <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
              <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
                Owned by
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-800">
                {outletName(editing.outlet_id)}
              </div>
              {sharingOutletsFor(editing.outlet_id).length > 0 ? (
                <div className="mt-2 pt-2 border-t border-slate-200 flex items-start gap-2">
                  <Users className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-emerald-700">Shared with:</span>{' '}
                    {sharingOutletsFor(editing.outlet_id).map((o) => o.name).join(', ')}
                  </div>
                </div>
              ) : (
                <div className="mt-2 pt-2 border-t border-slate-200 flex items-start gap-2">
                  <Lock className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <div className="text-xs text-slate-500">
                    Not shared — only visible to <strong>{outletName(editing.outlet_id)}</strong>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Item Name</label>
                <input
                  className="input"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Unit</label>
                <input
                  className="input"
                  placeholder="kg, L, pcs"
                  value={editing.unit}
                  onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                />
              </div>
            </div>

            <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-800 ring-1 ring-sky-100">
              <strong>Portion yield:</strong> how many portions you get from 1 unit. e.g. 1 kg beef → 4 portions → enter <code>4</code>. Leave blank if portions = units.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Portions per Unit</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  placeholder="e.g. 4"
                  value={editing.portions_per_unit ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      portions_per_unit: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
              <div>
                <label className="label">Portion Label</label>
                <input
                  className="input"
                  placeholder="portion / piece / plate"
                  value={editing.portion_unit ?? ''}
                  onChange={(e) => setEditing({ ...editing, portion_unit: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div>
                <label className="label">Quantity on Hand</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={editing.quantity}
                  onChange={(e) =>
                    setEditing({ ...editing, quantity: Number(e.target.value) || 0 })
                  }
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Use <strong>Adjust</strong> for day-to-day changes.
                </p>
              </div>
              <div>
                <label className="label">Reorder Level</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={editing.reorder_level}
                  onChange={(e) =>
                    setEditing({ ...editing, reorder_level: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div>
                <label className="label">Unit Cost (MWK)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={editing.unit_cost}
                  onChange={(e) =>
                    setEditing({ ...editing, unit_cost: Number(e.target.value) || 0 })
                  }
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditing(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={saveEdit} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Changes'}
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
        title="Add Inventory Item"
        maxWidth="max-w-2xl"
      >
        {creating && (
          <div className="space-y-4">
            <div>
              <label className="label">Outlet</label>
              <select
                className="input"
                value={creating.outlet_id ?? 0}
                onChange={(e) =>
                  setCreating({ ...creating, outlet_id: Number(e.target.value) })
                }
              >
                {outlets
                  .filter((o) => FOOD_OUTLET_TYPES.includes(o.type))
                  .map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Choose which outlet owns this stock.
              </p>
            </div>

            {/* Sharing preview */}
            {creating.outlet_id ? (
              <div
                className={`rounded-xl p-3 ring-1 flex items-start gap-2 ${
                  sharingOutletsFor(creating.outlet_id).length > 0
                    ? 'bg-emerald-50 ring-emerald-100'
                    : 'bg-slate-50 ring-slate-100'
                }`}
              >
                {sharingOutletsFor(creating.outlet_id).length > 0 ? (
                  <>
                    <Users className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <div className="font-semibold text-emerald-800">Shared stock</div>
                      <div className="text-emerald-700 mt-0.5">
                        This item will be visible to:{' '}
                        <strong>{outletName(creating.outlet_id)}</strong>
                        {sharingOutletsFor(creating.outlet_id).map((o) => (
                          <span key={o.id}>
                            {', '}<strong>{o.name}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <div className="font-semibold text-slate-700">Not shared</div>
                      <div className="text-slate-600 mt-0.5">
                        This item will only be visible to{' '}
                        <strong>{outletName(creating.outlet_id)}</strong>.
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100 flex items-start gap-2">
                <Info className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                <span className="text-xs text-slate-500">
                  Pick an outlet to see which other outlets will share this stock.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Item Name</label>
                <input
                  className="input"
                  placeholder="e.g. Beef"
                  autoFocus
                  value={creating.name ?? ''}
                  onChange={(e) => setCreating({ ...creating, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Unit</label>
                <input
                  className="input"
                  placeholder="kg, L, pcs"
                  value={creating.unit ?? 'kg'}
                  onChange={(e) => setCreating({ ...creating, unit: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Portions per Unit (optional)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  placeholder="e.g. 4"
                  value={creating.portions_per_unit ?? ''}
                  onChange={(e) =>
                    setCreating({
                      ...creating,
                      portions_per_unit: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
              <div>
                <label className="label">Portion Label</label>
                <input
                  className="input"
                  placeholder="portion / piece"
                  value={creating.portion_unit ?? ''}
                  onChange={(e) => setCreating({ ...creating, portion_unit: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div>
                <label className="label">Opening Quantity</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={creating.quantity ?? 0}
                  onChange={(e) =>
                    setCreating({ ...creating, quantity: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div>
                <label className="label">Reorder Level</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={creating.reorder_level ?? 0}
                  onChange={(e) =>
                    setCreating({ ...creating, reorder_level: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div>
                <label className="label">Unit Cost (MWK)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={creating.unit_cost ?? 0}
                  onChange={(e) =>
                    setCreating({ ...creating, unit_cost: Number(e.target.value) || 0 })
                  }
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setCreating(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={saveNew} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add Item'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         ADJUST STOCK MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!adjusting}
        onClose={() => {
          setAdjusting(null);
          setAdjustAmount(0);
          setAdjustReason('');
        }}
        title="Adjust Stock"
        maxWidth="max-w-lg"
      >
        {adjusting && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
              <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
                {adjusting.name}
              </div>
              <div className="mt-1 text-sm text-slate-700">
                Current stock:{' '}
                <strong className="tabular-nums">
                  {num(adjusting.quantity)} {adjusting.unit}
                </strong>
              </div>
            </div>

            <div>
              <label className="label">
                Amount to add or remove ({adjusting.unit})
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustAmount((v) => -Math.abs(v || 0))}
                  className={`flex-1 rounded-xl border-2 px-3 py-3 text-[12px] sm:text-sm font-semibold transition flex items-center justify-center gap-1 ${
                    adjustAmount < 0
                      ? 'border-red-400 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-red-300'
                  }`}
                >
                  <TrendingDown className="h-4 w-4" /> Remove
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustAmount((v) => Math.abs(v || 0))}
                  className={`flex-1 rounded-xl border-2 px-3 py-3 text-[12px] sm:text-sm font-semibold transition flex items-center justify-center gap-1 ${
                    adjustAmount > 0
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <TrendingUp className="h-4 w-4" /> Add
                </button>
              </div>
              <input
                type="number"
                step="0.01"
                min={0}
                inputMode="decimal"
                className="input mt-3 text-right tabular-nums"
                placeholder="e.g. 5"
                value={Math.abs(adjustAmount) || ''}
                onChange={(e) => {
                  const v = Math.abs(Number(e.target.value) || 0);
                  setAdjustAmount(adjustAmount < 0 ? -v : v);
                }}
              />
              <div className="mt-2 text-sm text-slate-600">
                New stock will be:{' '}
                <strong
                  className={`tabular-nums ${
                    Number(adjusting.quantity) + adjustAmount < 0
                      ? 'text-red-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {num(Number(adjusting.quantity) + adjustAmount)} {adjusting.unit}
                </strong>
              </div>
            </div>

            <div>
              <label className="label">Reason (optional)</label>
              <input
                className="input"
                placeholder="e.g. Received from supplier"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => {
                  setAdjusting(null);
                  setAdjustAmount(0);
                  setAdjustReason('');
                }}
                className="btn-outline w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                onClick={saveAdjust}
                disabled={
                  saving ||
                  !adjustAmount ||
                  Number(adjusting.quantity) + adjustAmount < 0
                }
                className="btn-primary w-full sm:w-auto"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Apply Adjustment'}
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