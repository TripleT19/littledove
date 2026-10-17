'use client';

import { useEffect, useState, useMemo } from 'react';
import { api, getErr } from '@/lib/api';
import { Modal } from '@/components/Modal';
import { toast } from 'sonner';
import {
  Loader2, Plus, Trash2, Pencil, Star, Utensils, Package,
  ChevronRight, X, Sparkles, Layers, CircleDollarSign,
} from 'lucide-react';
import { fmtMoney } from '@/lib/dates';
import { cn } from '@/lib/utils';

/* ══════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════ */

interface MenuItemDraft {
  id?: number;
  name: string;
  description: string;
  price: number;
  menu_category_id: number | null;
  is_available: boolean;
  is_featured: boolean;
}

interface CategoryDraft {
  id?: number;
  name: string;
  description: string;
  is_visible: boolean;
}

interface BulkRow {
  name: string;
  description: string;
  price: number;
}

/* ══════════════════════════════════════════════════════════════
   CONSTANTS + HELPERS
   ══════════════════════════════════════════════════════════════ */

const EMPTY_ITEM: MenuItemDraft = {
  name: '',
  description: '',
  price: 0,
  menu_category_id: null,
  is_available: true,
  is_featured: false,
};

const EMPTY_CATEGORY: CategoryDraft = {
  name: '',
  description: '',
  is_visible: true,
};

const str = (v: unknown): string => (v == null ? '' : String(v));
const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function normalizeItem(raw: any): MenuItemDraft {
  return {
    id: raw?.id,
    name: str(raw?.name),
    description: str(raw?.description),
    price: num(raw?.price),
    menu_category_id:
      raw?.menu_category_id != null ? Number(raw.menu_category_id) : null,
    is_available: raw?.is_available !== false,
    is_featured: !!raw?.is_featured,
  };
}

function normalizeCategory(raw: any): CategoryDraft {
  return {
    id: raw?.id,
    name: str(raw?.name),
    description: str(raw?.description),
    is_visible: raw?.is_visible !== false,
  };
}

/* ══════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ══════════════════════════════════════════════════════════════ */

export function MenusTab({
  outlets,
  onReload,
}: {
  outlets: any[];
  onReload: () => void;
}) {
  const [selectedOutlet, setSelectedOutlet] = useState<number | null>(
    outlets[0]?.id ?? null,
  );
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editingCategory, setEditingCategory] = useState<CategoryDraft | null>(null);
  const [editingItem, setEditingItem] = useState<MenuItemDraft | null>(null);

  /* Bulk add */
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCategoryId, setBulkCategoryId] = useState<number | null>(null);
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([
    { name: '', description: '', price: 0 },
    { name: '', description: '', price: 0 },
    { name: '', description: '', price: 0 },
  ]);

  /* Keep selectedOutlet in sync */
  useEffect(() => {
    if (!outlets.length) {
      setSelectedOutlet(null);
      return;
    }
    if (!selectedOutlet || !outlets.some((o) => o.id === selectedOutlet)) {
      setSelectedOutlet(outlets[0].id);
    }
  }, [outlets, selectedOutlet]);

  /* Load menu */
  const load = async () => {
    if (!selectedOutlet) {
      setCategories([]);
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.get(
        `/website-content/outlets/${selectedOutlet}/menu`,
      );
      setCategories(Array.isArray(data) ? data : []);
    } catch (e) {
      toast.error(getErr(e, 'Failed to load menu'));
      setCategories([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOutlet]);

  /* Stats */
  const stats = useMemo(() => {
    const items = categories.flatMap((c) =>
      Array.isArray(c.menu_items) ? c.menu_items : [],
    );
    return {
      categories: categories.length,
      items: items.length,
      available: items.filter((i) => i.is_available).length,
      avgPrice: items.length
        ? items.reduce((s, i) => s + num(i.price), 0) / items.length
        : 0,
    };
  }, [categories]);

  /* ── Category handlers ──────────────────────────────── */

  const openNewCategory = () => setEditingCategory({ ...EMPTY_CATEGORY });
  const openEditCategory = (cat: any) => setEditingCategory(normalizeCategory(cat));

  const saveCategory = async () => {
    if (!editingCategory || !selectedOutlet) return;

    const payload = {
      name: editingCategory.name.trim(),
      description: editingCategory.description.trim() || null,
      is_visible: editingCategory.is_visible,
    };

    if (!payload.name) {
      toast.error('Category name is required');
      return;
    }

    setSaving(true);
    try {
      if (editingCategory.id) {
        await api.patch(`/website-content/categories/${editingCategory.id}`, payload);
      } else {
        await api.post(
          `/website-content/outlets/${selectedOutlet}/categories`,
          payload,
        );
      }
      toast.success('Saved');
      setEditingCategory(null);
      await load();
      onReload();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save category'));
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (id: number) => {
    if (!confirm('Delete this category? Its items will be un-categorised.')) return;
    try {
      await api.delete(`/website-content/categories/${id}`);
      toast.success('Category deleted');
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to delete category'));
    }
  };

  /* ── Item handlers ──────────────────────────────────── */

  const openNewItem = (categoryId?: number) =>
    setEditingItem({
      ...EMPTY_ITEM,
      menu_category_id: categoryId ?? null,
    });

  const openEditItem = (item: any) => setEditingItem(normalizeItem(item));

  const saveItem = async () => {
    if (!editingItem || !selectedOutlet) return;

    const payload = {
      name: editingItem.name.trim() || null,
      description: editingItem.description.trim() || null,
      price: editingItem.price,
      menu_category_id: editingItem.menu_category_id,
      is_available: editingItem.is_available,
      is_featured: editingItem.is_featured,
    };

    if (!payload.name) {
      toast.error('Menu item needs a name');
      return;
    }

    setSaving(true);
    try {
      if (editingItem.id) {
        await api.patch(`/website-content/menu-items/${editingItem.id}`, payload);
      } else {
        await api.post(
          `/website-content/outlets/${selectedOutlet}/menu-items`,
          payload,
        );
      }
      toast.success('Saved');
      setEditingItem(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save menu item'));
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (id: number) => {
    if (!confirm('Delete this menu item?')) return;
    try {
      await api.delete(`/website-content/menu-items/${id}`);
      toast.success('Deleted');
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to delete item'));
    }
  };

  /* ── Bulk handlers ──────────────────────────────────── */

  const openBulk = (categoryId: number | null = null) => {
    setBulkCategoryId(categoryId);
    setBulkRows([
      { name: '', description: '', price: 0 },
      { name: '', description: '', price: 0 },
      { name: '', description: '', price: 0 },
    ]);
    setBulkOpen(true);
  };

  const updateBulkRow = (idx: number, patch: Partial<BulkRow>) =>
    setBulkRows((rows) => rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  const addBulkRow = () =>
    setBulkRows((rows) => [...rows, { name: '', description: '', price: 0 }]);

  const removeBulkRow = (idx: number) =>
    setBulkRows((rows) => (rows.length <= 1 ? rows : rows.filter((_, i) => i !== idx)));

  const bulkFilled = bulkRows.filter((r) => r.name.trim().length > 0);

  const saveBulk = async () => {
    if (!selectedOutlet) return;
    if (bulkFilled.length === 0) {
      toast.error('Add at least one item with a name');
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.post(
        `/website-content/outlets/${selectedOutlet}/menu-items/bulk`,
        {
          items: bulkFilled.map((r) => ({
            name: r.name.trim(),
            description: r.description.trim() || null,
            price: num(r.price),
            menu_category_id: bulkCategoryId,
            is_available: true,
            is_featured: false,
          })),
        },
      );
      toast.success(data?.message ?? `${bulkFilled.length} item(s) created`);
      setBulkOpen(false);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save items'));
    } finally {
      setSaving(false);
    }
  };

  /* ── Early return ───────────────────────────────────── */

  if (!outlets.length) {
    return (
      <div className="card p-10 text-center text-slate-400">
        <Utensils className="h-8 w-8 mx-auto mb-2 text-slate-300" />
        <div className="text-sm font-semibold text-slate-600">
          Create an outlet first
        </div>
        <p className="text-[12px] mt-1">
          Outlets can be created under the Restaurants tab.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* ══ OUTLET SELECTOR + TOOLBAR ══════════════════════════ */}
      <div className="card !p-3 sm:!p-4 mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Outlet select */}
          <div className="flex-1 min-w-0">
            <label className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1 block">
              Outlet
            </label>
            <select
              className="input !py-2.5"
              value={selectedOutlet ?? ''}
              onChange={(e) =>
                setSelectedOutlet(e.target.value ? Number(e.target.value) : null)
              }
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {str(o.name)}
                </option>
              ))}
            </select>
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 shrink-0">
            <button
              onClick={openNewCategory}
              className="btn-outline btn-sm flex-1 sm:flex-none"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Category</span>
              <span className="sm:hidden">Cat</span>
            </button>
            <button
              onClick={() => openBulk()}
              className="btn-accent btn-sm flex-1 sm:flex-none"
              title="Add multiple items at once"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Bulk Add</span>
              <span className="sm:hidden">Bulk</span>
            </button>
            <button
              onClick={() => openNewItem()}
              className="btn-primary btn-sm flex-1 sm:flex-none"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Single</span>
              <span className="sm:hidden">1</span>
            </button>
          </div>
        </div>

        {/* Stats strip — mobile-friendly grid */}
        {categories.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-slate-100">
            <StatMini label="Categories" value={str(stats.categories)} />
            <StatMini label="Items" value={str(stats.items)} />
            <StatMini
              label="Available"
              value={str(stats.available)}
              tone={stats.available === stats.items ? 'emerald' : 'amber'}
            />
            <StatMini
              label="Avg price"
              value={fmtMoney(stats.avgPrice)}
              tone="emerald"
            />
          </div>
        )}
      </div>

      {/* ══ MENU LIST ══════════════════════════════════════════ */}
      {loading ? (
        <LoadingState />
      ) : categories.length === 0 ? (
        <EmptyState onAddCategory={openNewCategory} onBulk={() => openBulk()} />
      ) : (
        <div className="space-y-3 sm:space-y-4">
          {categories.map((cat) => {
            const visible = cat?.is_visible !== false;
            const items = Array.isArray(cat?.menu_items) ? cat.menu_items : [];

            return (
              <div
                key={cat.id}
                className="card !p-0 overflow-hidden shadow-card"
              >
                {/* Category header — mobile-optimized */}
                <div className="px-3 sm:px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={cn(
                        'grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl text-white shadow-sm',
                        visible
                          ? 'bg-gradient-to-br from-sky-500 to-emerald-500'
                          : 'bg-slate-300',
                      )}
                    >
                      <Utensils className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="text-[14px] sm:text-[15px] font-bold text-slate-900 truncate">
                          {str(cat.name)}
                        </div>
                        {!visible && (
                          <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                            Hidden
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">
                        {items.length} item{items.length === 1 ? '' : 's'}
                        {items.length > 0 &&
                          ` · ${items.filter((i: any) => i.is_available).length} available`}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <IconBtn
                        onClick={() => openBulk(cat.id)}
                        icon={Layers}
                        tone="sky"
                        title="Add multiple items"
                      />
                      <IconBtn
                        onClick={() => openNewItem(cat.id)}
                        icon={Plus}
                        tone="sky"
                        title="Add item"
                      />
                      <IconBtn
                        onClick={() => openEditCategory(cat)}
                        icon={Pencil}
                        tone="slate"
                        title="Edit category"
                      />
                      <IconBtn
                        onClick={() => deleteCategory(cat.id)}
                        icon={Trash2}
                        tone="red"
                        title="Delete category"
                      />
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="divide-y divide-slate-100">
                  {items.map((item: any) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      onEdit={() => openEditItem(item)}
                      onDelete={() => deleteItem(item.id)}
                    />
                  ))}

                  {items.length === 0 && (
                    <div className="px-4 py-6 text-center text-slate-400 text-[12px]">
                      No items yet.{' '}
                      <button
                        onClick={() => openBulk(cat.id)}
                        className="text-sky-700 font-bold hover:underline"
                      >
                        Add some
                      </button>
                    </div>
                  )}
                </div>

                {/* Footer — quick add row */}
                <button
                  onClick={() => openBulk(cat.id)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 text-[12px] font-bold text-sky-700 bg-sky-50/60 hover:bg-sky-100/80 active:bg-sky-100 transition border-t border-sky-100"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Add multiple items to {str(cat.name)}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ══ SINGLE CATEGORY MODAL ══════════════════════════════ */}
      <Modal
        open={!!editingCategory}
        onClose={() => setEditingCategory(null)}
        title={editingCategory?.id ? 'Edit Category' : 'New Category'}
        maxWidth="max-w-md"
      >
        {editingCategory && (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input
                className="input"
                autoFocus
                value={editingCategory.name}
                onChange={(e) =>
                  setEditingCategory({ ...editingCategory, name: e.target.value })
                }
                placeholder="Breakfast, Mains, Drinks…"
              />
            </div>

            <div>
              <label className="label">Description</label>
              <input
                className="input"
                value={editingCategory.description}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    description: e.target.value,
                  })
                }
                placeholder="Optional"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300"
                checked={editingCategory.is_visible}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    is_visible: e.target.checked,
                  })
                }
              />
              <span className="text-[12px] font-semibold text-slate-700">
                Visible on website
              </span>
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setEditingCategory(null)}
                className="btn-outline w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                onClick={saveCategory}
                disabled={saving}
                className="btn-primary w-full sm:w-auto"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══ SINGLE ITEM MODAL ══════════════════════════════════ */}
      <Modal
        open={!!editingItem}
        onClose={() => setEditingItem(null)}
        title={editingItem?.id ? 'Edit Menu Item' : 'New Menu Item'}
        maxWidth="max-w-lg"
      >
        {editingItem && (
          <div className="space-y-4">
            <div>
              <label className="label">Name *</label>
              <input
                className="input"
                autoFocus
                value={editingItem.name}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, name: e.target.value })
                }
                placeholder="e.g. Chicken Curry"
              />
            </div>

            <div>
              <label className="label">Description</label>
              <textarea
                rows={2}
                className="input resize-none"
                value={editingItem.description}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, description: e.target.value })
                }
                placeholder="Short description shown under the item name"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Price (MWK)</label>
                <input
                  type="number"
                  min={0}
                  className="input tabular-nums"
                  value={editingItem.price}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, price: num(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="label">Category</label>
                <select
                  className="input"
                  value={editingItem.menu_category_id ?? ''}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      menu_category_id: e.target.value
                        ? Number(e.target.value)
                        : null,
                    })
                  }
                >
                  <option value="">— None —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {str(c.name)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <ToggleRow
                checked={editingItem.is_available}
                onChange={(v) =>
                  setEditingItem({ ...editingItem, is_available: v })
                }
                label="Available"
              />
              <ToggleRow
                checked={editingItem.is_featured}
                onChange={(v) =>
                  setEditingItem({ ...editingItem, is_featured: v })
                }
                label="Featured"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setEditingItem(null)}
                className="btn-outline w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                onClick={saveItem}
                disabled={saving}
                className="btn-primary w-full sm:w-auto"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══ BULK ADD MODAL ═════════════════════════════════════ */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Add Multiple Items"
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          {/* Explainer */}
          <div className="rounded-2xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-100 p-3 sm:p-4 flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-100 shadow-sm">
              <Layers className="h-4 w-4" />
            </div>
            <div className="text-[12px] text-slate-700 leading-relaxed">
              Enter as many items as you need. Rows without a{' '}
              <strong className="text-slate-900">name</strong> are ignored.
              All items go into the same category.
            </div>
          </div>

          {/* Category picker */}
          <div>
            <label className="label">Category for these items</label>
            <select
              className="input"
              value={bulkCategoryId ?? ''}
              onChange={(e) =>
                setBulkCategoryId(e.target.value ? Number(e.target.value) : null)
              }
            >
              <option value="">— No category (uncategorised) —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {str(c.name)}
                </option>
              ))}
            </select>
          </div>

          {/* Rows */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 bg-slate-50 border-b border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Items ({bulkRows.length})
              </span>
              <span className="text-[10px] text-slate-500">
                {bulkFilled.length} ready
              </span>
            </div>

            <div className="divide-y divide-slate-100 max-h-[55vh] overflow-y-auto">
              {bulkRows.map((row, idx) => (
                <div key={idx} className="p-3 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Item {idx + 1}
                    </span>
                    <button
                      onClick={() => removeBulkRow(idx)}
                      disabled={bulkRows.length === 1}
                      className="grid h-7 w-7 place-items-center rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <input
                    className="input"
                    placeholder="Name (e.g. Chicken Curry)"
                    value={row.name}
                    onChange={(e) =>
                      updateBulkRow(idx, { name: e.target.value })
                    }
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-2">
                    <input
                      className="input"
                      placeholder="Description (optional)"
                      value={row.description}
                      onChange={(e) =>
                        updateBulkRow(idx, { description: e.target.value })
                      }
                    />
                    <input
                      type="number"
                      min={0}
                      className="input tabular-nums"
                      placeholder="Price"
                      value={row.price || ''}
                      onChange={(e) =>
                        updateBulkRow(idx, { price: num(e.target.value) })
                      }
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={addBulkRow}
              className="w-full flex items-center justify-center gap-2 py-3 text-[12px] font-bold text-sky-700 bg-sky-50/50 hover:bg-sky-100 transition border-t border-slate-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add another row
            </button>
          </div>

          {/* Preview */}
          {bulkFilled.length > 0 && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 sm:p-4">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Will create
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bulkFilled.slice(0, 8).map((r, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700"
                  >
                    {r.name}
                    {r.price > 0 && (
                      <span className="text-emerald-700">
                        · {fmtMoney(r.price)}
                      </span>
                    )}
                  </span>
                ))}
                {bulkFilled.length > 8 && (
                  <span className="inline-flex items-center rounded-lg bg-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600">
                    +{bulkFilled.length - 8} more
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              onClick={() => setBulkOpen(false)}
              className="btn-outline w-full sm:w-auto"
            >
              Cancel
            </button>
            <button
              onClick={saveBulk}
              disabled={saving || bulkFilled.length === 0}
              className="btn-primary w-full sm:w-auto disabled:opacity-40"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Layers className="h-4 w-4" />
              )}
              Create {bulkFilled.length || ''} item
              {bulkFilled.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ══════════════════════════════════════════════════════════════ */

function StatMini({
  label,
  value,
  tone = 'slate',
}: {
  label: string;
  value: string;
  tone?: 'slate' | 'emerald' | 'amber';
}) {
  const toneCls = {
    slate:   'text-slate-800',
    emerald: 'text-emerald-700',
    amber:   'text-amber-700',
  }[tone];

  return (
    <div className="rounded-xl bg-slate-50/80 px-2.5 py-2">
      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold truncate">
        {label}
      </div>
      <div
        className={cn(
          'text-[13px] font-bold mt-0.5 tabular-nums truncate',
          toneCls,
        )}
      >
        {value}
      </div>
    </div>
  );
}

function IconBtn({
  onClick,
  icon: Icon,
  tone = 'slate',
  title,
}: {
  onClick: () => void;
  icon: React.ElementType;
  tone?: 'slate' | 'sky' | 'red';
  title: string;
}) {
  const tones = {
    slate: 'text-slate-500 hover:bg-slate-100 hover:text-slate-700',
    sky:   'text-sky-600 hover:bg-sky-50 hover:text-sky-700',
    red:   'text-red-500 hover:bg-red-50 hover:text-red-600',
  };
  return (
    <button
      onClick={onClick}
      className={cn(
        'grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-lg transition active:scale-95',
        tones[tone],
      )}
      title={title}
      aria-label={title}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

function ToggleRow({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-slate-300"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="text-[12px] font-semibold text-slate-700">{label}</span>
    </label>
  );
}

function ItemRow({
  item,
  onEdit,
  onDelete,
}: {
  item: any;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const name = str(item.name) || '(unnamed)';
  const description = str(item.description);
  const featured = !!item.is_featured;
  const available = item.is_available !== false;

  return (
    <div
      className={cn(
        'flex items-center gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 transition',
        !available && 'bg-slate-50/60',
      )}
    >
      {/* Availability dot */}
      <div
        className={cn(
          'h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0 rounded-full',
          available ? 'bg-emerald-500' : 'bg-rose-400',
        )}
        title={available ? 'Available' : 'Unavailable'}
      />

      {/* Name + description */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={cn(
              'text-[13px] sm:text-[14px] font-semibold truncate',
              available ? 'text-slate-800' : 'text-slate-500 line-through',
            )}
          >
            {name}
          </span>
          {featured && (
            <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
          )}
        </div>
        {description && (
          <div className="text-[11px] text-slate-500 truncate mt-0.5">
            {description}
          </div>
        )}
      </div>

      {/* Price */}
      <div className="text-[13px] sm:text-[14px] font-bold text-emerald-700 tabular-nums shrink-0 whitespace-nowrap">
        {fmtMoney(num(item.price))}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-0.5 shrink-0">
        <IconBtn onClick={onEdit} icon={Pencil} tone="slate" title="Edit" />
        <IconBtn onClick={onDelete} icon={Trash2} tone="red" title="Delete" />
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="card !p-4 flex items-center gap-3 animate-pulse"
        >
          <div className="h-10 w-10 rounded-xl bg-slate-200" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-32 rounded bg-slate-200" />
            <div className="h-2 w-48 rounded bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  onAddCategory,
  onBulk,
}: {
  onAddCategory: () => void;
  onBulk: () => void;
}) {
  return (
    <div className="card py-14 px-6 text-center">
      <div className="grid h-14 w-14 mx-auto place-items-center rounded-2xl bg-gradient-to-br from-sky-100 to-emerald-100 text-sky-600">
        <Utensils className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-[15px] font-bold text-slate-900">
        No menu categories yet
      </h3>
      <p className="mt-2 text-[12px] text-slate-600 max-w-sm mx-auto leading-relaxed">
        Start by creating a category like &quot;Breakfast&quot; or
        &quot;Mains&quot;, then add items to it. Or jump straight in and add a
        batch of items.
      </p>
      <div className="mt-5 flex flex-col sm:flex-row gap-2 justify-center">
        <button onClick={onAddCategory} className="btn-primary">
          <Plus className="h-4 w-4" />
          Create first category
        </button>
        <button onClick={onBulk} className="btn-outline">
          <Layers className="h-4 w-4" />
          Add bulk items
        </button>
      </div>
    </div>
  );
}