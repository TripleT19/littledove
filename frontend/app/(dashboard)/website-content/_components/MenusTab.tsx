'use client';

import { useEffect, useState } from 'react';
import { api, getErr } from '@/lib/api';
import { Modal } from '@/components/Modal';
import { toast } from 'sonner';
import {
  Loader2, Plus, Trash2, Pencil, Eye, EyeOff, Upload, X, Star,
} from 'lucide-react';
import { fmtMoney } from '@/lib/dates';

export function MenusTab({ outlets, onReload }: { outlets: any[]; onReload: () => void }) {
  const [selectedOutlet, setSelectedOutlet] = useState<number | null>(outlets[0]?.id ?? null);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingCategory, setEditingCategory] = useState<any | null>(null);
  const [editingItem, setEditingItem] = useState<any | null>(null);

  useEffect(() => {
    if (!outlets.length) return;
    if (!selectedOutlet) setSelectedOutlet(outlets[0].id);
  }, [outlets, selectedOutlet]);

  const load = async () => {
    if (!selectedOutlet) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/website-content/outlets/${selectedOutlet}/menu`);
      setCategories(Array.isArray(data) ? data : []);
    } catch (e) { toast.error(getErr(e)); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [selectedOutlet]);

  const saveCategory = async () => {
    if (!editingCategory || !selectedOutlet) return;
    try {
      if (editingCategory.id) {
        await api.patch(`/website-content/categories/${editingCategory.id}`, editingCategory);
      } else {
        await api.post(`/website-content/outlets/${selectedOutlet}/categories`, editingCategory);
      }
      toast.success('Saved');
      setEditingCategory(null);
      await load();
      onReload();
    } catch (e) { toast.error(getErr(e)); }
  };

  const deleteCategory = async (id: number) => {
    if (!confirm('Delete this category? All items inside will be un-categorised.')) return;
    try {
      await api.delete(`/website-content/categories/${id}`);
      toast.success('Category deleted');
      await load();
    } catch (e) { toast.error(getErr(e)); }
  };

  const saveItem = async () => {
    if (!editingItem || !selectedOutlet) return;
    try {
      if (editingItem.id) {
        await api.patch(`/website-content/menu-items/${editingItem.id}`, editingItem);
      } else {
        await api.post(`/website-content/outlets/${selectedOutlet}/menu-items`, editingItem);
      }
      toast.success('Saved');
      setEditingItem(null);
      await load();
    } catch (e) { toast.error(getErr(e)); }
  };

  const deleteItem = async (id: number) => {
    if (!confirm('Delete this menu item?')) return;
    try {
      await api.delete(`/website-content/menu-items/${id}`);
      toast.success('Deleted');
      await load();
    } catch (e) { toast.error(getErr(e)); }
  };

  if (!outlets.length) {
    return <div className="card p-10 text-center text-slate-400">Create an outlet first.</div>;
  }

  return (
    <>
      <div className="card !p-3 mb-4">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-[12px] font-semibold text-slate-600">Outlet:</label>
          <select
            className="input !py-2 !w-auto"
            value={selectedOutlet ?? ''}
            onChange={(e) => setSelectedOutlet(Number(e.target.value))}
          >
            {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <div className="ml-auto flex gap-2">
            <button onClick={() => setEditingCategory({ name: '', description: '', is_visible: true })}
              className="btn-outline btn-sm">
              <Plus className="h-3.5 w-3.5" /> Category
            </button>
            <button onClick={() => setEditingItem({
              name: '', description: '', price: 0, menu_category_id: null,
              is_available: true, is_featured: false,
            })} className="btn-primary btn-sm">
              <Plus className="h-3.5 w-3.5" /> Item
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card py-14 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-sky-500 mx-auto" />
        </div>
      ) : !categories.length ? (
        <div className="card py-14 text-center text-slate-400">
          <p className="text-sm">No categories yet — click "Category" to start.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {categories.map((cat) => (
            <div key={cat.id} className="card !p-0 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="text-[13px] font-bold text-slate-900 truncate">{cat.name}</div>
                  {!cat.is_visible && (
                    <span className="text-[9px] font-bold uppercase tracking-wider bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                      Hidden
                    </span>
                  )}
                  <span className="text-[10px] text-slate-500">
                    · {cat.menu_items?.length ?? 0} item{(cat.menu_items?.length ?? 0) === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setEditingCategory(cat)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-slate-100 text-slate-500">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => deleteCategory(cat.id)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-red-50 text-red-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {(cat.menu_items ?? []).map((item: any) => (
                  <div key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-semibold text-slate-800">{item.name}</span>
                        {item.is_featured && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
                        {!item.is_available && (
                          <span className="text-[9px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded">
                            Unavailable
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <div className="text-[11px] text-slate-500 truncate">{item.description}</div>
                      )}
                    </div>
                    <div className="text-[13px] font-bold text-emerald-700 tabular-nums shrink-0">
                      {fmtMoney(item.price)}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => setEditingItem(item)}
                        className="grid h-7 w-7 place-items-center rounded-lg hover:bg-slate-100 text-slate-500">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => deleteItem(item.id)}
                        className="grid h-7 w-7 place-items-center rounded-lg hover:bg-red-50 text-red-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {!(cat.menu_items?.length) && (
                  <div className="px-4 py-6 text-center text-slate-400 text-[12px]">
                    No items in this category yet.
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Category modal */}
      <Modal open={!!editingCategory} onClose={() => setEditingCategory(null)}
        title={editingCategory?.id ? 'Edit Category' : 'New Category'} maxWidth="max-w-md">
        {editingCategory && (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input className="input" autoFocus value={editingCategory.name}
                onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                placeholder="Breakfast, Mains, Drinks…" />
            </div>
            <div>
              <label className="label">Description</label>
              <input className="input" value={editingCategory.description ?? ''}
                onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300"
                checked={!!editingCategory.is_visible}
                onChange={(e) => setEditingCategory({ ...editingCategory, is_visible: e.target.checked })} />
              <span className="text-[12px] font-semibold text-slate-700">Visible on website</span>
            </label>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setEditingCategory(null)} className="btn-outline">Cancel</button>
              <button onClick={saveCategory} className="btn-primary">Save</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Item modal */}
      <Modal open={!!editingItem} onClose={() => setEditingItem(null)}
        title={editingItem?.id ? 'Edit Menu Item' : 'New Menu Item'} maxWidth="max-w-lg">
        {editingItem && (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input className="input" autoFocus value={editingItem.name}
                onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea rows={2} className="input resize-none" value={editingItem.description ?? ''}
                onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Price (MWK)</label>
                <input type="number" min={0} className="input tabular-nums" value={editingItem.price}
                  onChange={(e) => setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })} />
              </div>
              <div>
                <label className="label">Category</label>
                <select className="input" value={editingItem.menu_category_id ?? ''}
                  onChange={(e) => setEditingItem({
                    ...editingItem,
                    menu_category_id: e.target.value ? Number(e.target.value) : null,
                  })}>
                  <option value="">— No category —</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300"
                  checked={!!editingItem.is_available}
                  onChange={(e) => setEditingItem({ ...editingItem, is_available: e.target.checked })} />
                <span className="text-[12px] font-semibold text-slate-700">Available</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300"
                  checked={!!editingItem.is_featured}
                  onChange={(e) => setEditingItem({ ...editingItem, is_featured: e.target.checked })} />
                <span className="text-[12px] font-semibold text-slate-700">Featured</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setEditingItem(null)} className="btn-outline">Cancel</button>
              <button onClick={saveItem} className="btn-primary">Save</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}