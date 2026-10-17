'use client';

import { useState } from 'react';
import { api, getErr } from '@/lib/api';
import { Modal } from '@/components/Modal';
import { toast } from 'sonner';
import {
  Loader2, Pencil, Upload, Trash2, Store, Clock, Plus, X,
  Bike, Package, MapPin, CheckCircle2, XCircle, Pencil as PencilIcon,
} from 'lucide-react';
import { fmtMoney, cn } from '@/lib/utils';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/* ══════════════════════════════════════════════════════════════
   OUTLETS TAB
   ══════════════════════════════════════════════════════════════ */

export function OutletsTab({ outlets, onReload }: { outlets: any[]; onReload: () => void }) {
  const [editing, setEditing] = useState<any | null>(null);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        {outlets.map((o) => (
          <div key={o.id} className="card !p-4">
            <div className="flex items-start gap-4">
              <div className="relative h-24 w-32 shrink-0 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200">
                {o.hero_image ? (
                  <img src={o.hero_image} alt={o.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center text-slate-300">
                    <Store className="h-8 w-8" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-slate-900 truncate">{o.name}</div>
                    <div className="text-[11px] text-slate-500 capitalize">
                      {o.type} · {o.campus ?? '—'}
                    </div>
                    {o.slug && (
                      <code className="text-[10px] text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded mt-1 inline-block">
                        /restaurants/{o.slug}
                      </code>
                    )}
                  </div>
                  <button onClick={() => setEditing(o)} className="btn-outline btn-sm shrink-0">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {!o.description && (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 px-2 py-0.5 rounded">
                      Missing description
                    </span>
                  )}
                  {(o.opening_hours?.length ?? 0) === 0 && (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 px-2 py-0.5 rounded">
                      No hours set
                    </span>
                  )}
                  {/* Delivery status badge */}
                  {o.delivery_enabled ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 px-2 py-0.5 text-[10px] font-bold">
                      <CheckCircle2 className="h-3 w-3" />
                      Delivery · {o.delivery_locations?.filter((l: any) => l.is_active).length ?? 0} loc
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-500 px-2 py-0.5 text-[10px] font-bold">
                      <XCircle className="h-3 w-3" /> Delivery off
                    </span>
                  )}
                  {o.takeaway_box_fee > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-100 px-2 py-0.5 text-[10px] font-bold">
                      <Package className="h-3 w-3" /> Box +{fmtMoney(o.takeaway_box_fee)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <OutletEditModal outlet={editing} onClose={() => setEditing(null)} onSaved={onReload} />
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   EDIT MODAL — includes Delivery & Packaging
   ══════════════════════════════════════════════════════════════ */

function OutletEditModal({
  outlet, onClose, onSaved,
}: { outlet: any | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<any>(outlet);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'hero' | 'gallery' | null>(null);

  /* Delivery locations local state (synced from form when modal opens) */
  const [locations, setLocations] = useState<any[]>([]);
  const [newLocName, setNewLocName] = useState('');
  const [newLocFee, setNewLocFee] = useState<number | ''>('');
  const [locBusy, setLocBusy] = useState(false);

  /* Inline editing of a location */
  const [editingLocId, setEditingLocId] = useState<number | null>(null);
  const [editLocName, setEditLocName] = useState('');
  const [editLocFee, setEditLocFee] = useState<number | ''>('');

  /* Reset state when a new outlet is opened */
  if (outlet && form?.id !== outlet.id) {
    const hours = outlet.opening_hours?.length
      ? outlet.opening_hours
      : DAYS.map((day) => ({ day, open: '08:00', close: '20:00', closed: false }));

    setForm({
      ...outlet,
      opening_hours: hours,
      delivery_enabled: outlet.delivery_enabled ?? false,
      takeaway_box_fee: outlet.takeaway_box_fee ?? 0,
      allow_own_container: outlet.allow_own_container ?? true,
    });
    setLocations(outlet.delivery_locations ?? []);
    setNewLocName('');
    setNewLocFee('');
    setEditingLocId(null);
  }

  if (!outlet || !form) return null;

  /* ── Save main form (includes delivery flags) ────────── */
  const save = async () => {
    setSaving(true);
    try {
      await api.patch(`/website-content/outlets/${form.id}`, {
        slug:             form.slug || undefined,
        tagline:          form.tagline,
        description:      form.description,
        long_description: form.long_description,
        opening_hours:    form.opening_hours,
        features:         form.features,
        phone:            form.phone,
        email:            form.email,
        map_embed_url:    form.map_embed_url,
        meta_title:       form.meta_title,
        meta_description: form.meta_description,
        is_published:     form.is_published,
        delivery_enabled: form.delivery_enabled,
        takeaway_box_fee: Number(form.takeaway_box_fee) || 0,
        allow_own_container: form.allow_own_container,
      });
      toast.success('Saved');
      onSaved();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save'));
    } finally {
      setSaving(false);
    }
  };

  /* ── Delivery location CRUD ──────────────────────────── */
  const addLocation = async () => {
    if (!newLocName.trim() || newLocFee === '') return;
    setLocBusy(true);
    try {
      const { data } = await api.post(
        `/website-content/outlets/${form.id}/delivery-locations`,
        { name: newLocName.trim(), fee: Number(newLocFee) },
      );
      setLocations((prev) => [...prev, data]);
      setNewLocName('');
      setNewLocFee('');
      toast.success('Location added');
    } catch (e) {
      toast.error(getErr(e, 'Failed to add location'));
    } finally {
      setLocBusy(false);
    }
  };

  const startEditLoc = (loc: any) => {
    setEditingLocId(loc.id);
    setEditLocName(loc.name);
    setEditLocFee(loc.fee);
  };

  const cancelEditLoc = () => {
    setEditingLocId(null);
    setEditLocName('');
    setEditLocFee('');
  };

  const saveEditLoc = async (locId: number) => {
    if (!editLocName.trim() || editLocFee === '') return;
    setLocBusy(true);
    try {
      const { data } = await api.patch(
        `/website-content/delivery-locations/${locId}`,
        { name: editLocName.trim(), fee: Number(editLocFee) },
      );
      setLocations((prev) =>
        prev.map((l) => (l.id === locId ? { ...l, ...data } : l)),
      );
      cancelEditLoc();
      toast.success('Location updated');
    } catch (e) {
      toast.error(getErr(e, 'Failed to update location'));
    } finally {
      setLocBusy(false);
    }
  };

  const toggleLocActive = async (loc: any) => {
    setLocBusy(true);
    try {
      const { data } = await api.patch(
        `/website-content/delivery-locations/${loc.id}`,
        { is_active: !loc.is_active },
      );
      setLocations((prev) =>
        prev.map((l) => (l.id === loc.id ? { ...l, ...data } : l)),
      );
    } catch (e) {
      toast.error(getErr(e, 'Failed to update'));
    } finally {
      setLocBusy(false);
    }
  };

  const deleteLocation = async (locId: number) => {
    if (!confirm('Remove this delivery location?')) return;
    setLocBusy(true);
    try {
      await api.delete(`/website-content/delivery-locations/${locId}`);
      setLocations((prev) => prev.filter((l) => l.id !== locId));
      toast.success('Location removed');
    } catch (e) {
      toast.error(getErr(e, 'Failed to remove location'));
    } finally {
      setLocBusy(false);
    }
  };

  /* ── Image handlers (unchanged) ──────────────────────── */
  const uploadHero = async (file: File) => {
    setUploading('hero');
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('role', 'hero');
      const { data } = await api.post(`/website-content/outlets/${form.id}/image`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm({ ...form, hero_image: data.url });
      toast.success('Cover updated');
      onSaved();
    } catch (e) {
      toast.error(getErr(e));
    } finally {
      setUploading(null);
    }
  };

  const uploadGallery = async (file: File) => {
    setUploading('gallery');
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('role', 'gallery');
      const { data } = await api.post(`/website-content/outlets/${form.id}/image`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm({ ...form, gallery: data.gallery });
      toast.success('Image added');
      onSaved();
    } catch (e) {
      toast.error(getErr(e));
    } finally {
      setUploading(null);
    }
  };

  const deleteGallery = async (url: string) => {
    if (!confirm('Delete this image?')) return;
    try {
      const { data } = await api.post(`/website-content/outlets/${form.id}/gallery/delete`, { url });
      setForm({ ...form, gallery: data.gallery });
      toast.success('Deleted');
      onSaved();
    } catch (e) {
      toast.error(getErr(e));
    }
  };

  const updateDay = (idx: number, patch: any) => {
    const hours = [...(form.opening_hours ?? [])];
    hours[idx] = { ...hours[idx], ...patch };
    setForm({ ...form, opening_hours: hours });
  };

  return (
    <Modal open={!!outlet} onClose={onClose} title={`Edit — ${outlet.name}`} maxWidth="max-w-3xl">
      <div className="space-y-6 max-h-[70vh] overflow-y-auto pr-1">

        {/* ── Cover photo (unchanged) ─────────────────── */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Cover photo
          </div>
          <div className="flex items-start gap-3">
            <div className="relative h-28 w-40 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200 shrink-0">
              {form.hero_image ? (
                <img src={form.hero_image} className="h-full w-full object-cover" alt="" />
              ) : (
                <div className="grid h-full w-full place-items-center text-slate-300">
                  <Store className="h-8 w-8" />
                </div>
              )}
            </div>
            <label className="btn-outline btn-sm cursor-pointer shrink-0">
              {uploading === 'hero' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {form.hero_image ? 'Replace' : 'Upload'}
              <input type="file" accept="image/*" className="hidden"
                onChange={(e) => e.target.files?.[0] && uploadHero(e.target.files[0])} />
            </label>
          </div>
        </div>

        {/* ── Basic info (unchanged) ───────────────────── */}
        <div className="space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Basic info</div>

          <div>
            <label className="label">URL slug</label>
            <input className="input" value={form.slug ?? ''}
              placeholder="laws-restaurant"
              onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>

          <div>
            <label className="label">Tagline</label>
            <input className="input" value={form.tagline ?? ''}
              placeholder="Full-service dining at Laws Campus"
              onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
          </div>

          <div>
            <label className="label">Short description</label>
            <textarea rows={3} className="input resize-none"
              value={form.description ?? ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div>
            <label className="label">Long description</label>
            <textarea rows={5} className="input"
              value={form.long_description ?? ''}
              onChange={(e) => setForm({ ...form, long_description: e.target.value })} />
          </div>
        </div>

        {/* ══════════════════════════════════════════════════
           DELIVERY & PACKAGING
           ══════════════════════════════════════════════════ */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
              <Bike className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-slate-900">Delivery &amp; packaging</div>
              <div className="text-[10.5px] text-slate-500">
                Shown on the public checkout page
              </div>
            </div>
          </div>

          {/* Packaging fee + own container */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Takeaway box fee (MWK)</label>
              <input
                type="number"
                min={0}
                step={50}
                className="input tabular-nums"
                value={form.takeaway_box_fee ?? 0}
                onChange={(e) => setForm({ ...form, takeaway_box_fee: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300"
                  checked={!!form.allow_own_container}
                  onChange={(e) => setForm({ ...form, allow_own_container: e.target.checked })}
                />
                <span className="text-[12px] font-semibold text-slate-700">
                  Allow own container
                </span>
              </label>
            </div>
          </div>

          {/* Delivery on/off */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300"
              checked={!!form.delivery_enabled}
              onChange={(e) => setForm({ ...form, delivery_enabled: e.target.checked })}
            />
            <span className="text-[12px] font-semibold text-slate-700">
              Enable delivery for this outlet
            </span>
          </label>

          {/* Locations — only when delivery is enabled */}
          {form.delivery_enabled && (
            <div className="pt-3 border-t border-slate-200">
              <div className="flex items-center gap-2 mb-2">
                <MapPin className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Delivery locations
                </span>
              </div>

              {locations.length === 0 ? (
                <div className="text-[12px] text-slate-500 italic py-2">
                  No locations yet — add at least one for customers to choose.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden mb-3">
                  {locations.map((loc) => (
                    <div key={loc.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      {editingLocId === loc.id ? (
                        <>
                          <div className="flex-1 grid sm:grid-cols-[1fr_120px] gap-2">
                            <input
                              className="input !py-1.5 !text-[12px]"
                              value={editLocName}
                              onChange={(e) => setEditLocName(e.target.value)}
                            />
                            <input
                              type="number" min={0} step={50}
                              className="input !py-1.5 !text-[12px] tabular-nums"
                              value={editLocFee}
                              onChange={(e) => setEditLocFee(e.target.value === '' ? '' : Number(e.target.value))}
                            />
                          </div>
                          <button onClick={() => saveEditLoc(loc.id)} disabled={locBusy}
                            className="btn-primary btn-sm">Save</button>
                          <button onClick={cancelEditLoc} className="btn-ghost btn-sm">Cancel</button>
                        </>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className={cn(
                              'text-[12.5px] font-bold truncate',
                              loc.is_active ? 'text-slate-800' : 'text-slate-400 line-through',
                            )}>
                              {loc.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 tabular-nums">
                              {fmtMoney(loc.fee)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button onClick={() => startEditLoc(loc)} className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100">
                              <PencilIcon className="h-3.5 w-3.5" />
                            </button>
                            <button onClick={() => toggleLocActive(loc)} disabled={locBusy}
                              className={cn(
                                'text-[10px] font-bold px-1.5 py-0.5 rounded border',
                                loc.is_active
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-white text-slate-500',
                              )}>
                              {loc.is_active ? 'Active' : 'Hidden'}
                            </button>
                            <button onClick={() => deleteLocation(loc.id)} disabled={locBusy}
                              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Add new location */}
              <div className="grid sm:grid-cols-[1fr_110px_auto] gap-2">
                <input
                  className="input !py-1.5 !text-[12px]"
                  placeholder="e.g. Main campus"
                  value={newLocName}
                  onChange={(e) => setNewLocName(e.target.value)}
                />
                <input
                  type="number" min={0} step={50}
                  className="input !py-1.5 !text-[12px] tabular-nums"
                  placeholder="Fee"
                  value={newLocFee}
                  onChange={(e) => setNewLocFee(e.target.value === '' ? '' : Number(e.target.value))}
                />
                <button onClick={addLocation} disabled={locBusy || !newLocName.trim() || newLocFee === ''}
                  className="btn-primary btn-sm">
                  {locBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  Add
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── Opening hours (unchanged) ────────────────── */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            <Clock className="inline h-3 w-3 mr-1" /> Opening hours
          </div>
          <div className="space-y-1.5">
            {(form.opening_hours ?? []).map((h: any, i: number) => (
              <div key={h.day} className="flex items-center gap-2">
                <span className="w-24 text-[12px] font-semibold text-slate-700 shrink-0">{h.day}</span>
                <label className="flex items-center gap-1.5 shrink-0">
                  <input type="checkbox" className="h-3.5 w-3.5 rounded border-slate-300"
                    checked={!h.closed}
                    onChange={(e) => updateDay(i, { closed: !e.target.checked })} />
                  <span className="text-[11px] text-slate-500">Open</span>
                </label>
                <input type="time" className="input !py-1.5 !px-2 !text-[12px]"
                  disabled={h.closed}
                  value={h.open ?? ''}
                  onChange={(e) => updateDay(i, { open: e.target.value })} />
                <span className="text-slate-400 text-[11px] shrink-0">to</span>
                <input type="time" className="input !py-1.5 !px-2 !text-[12px]"
                  disabled={h.closed}
                  value={h.close ?? ''}
                  onChange={(e) => updateDay(i, { close: e.target.value })} />
              </div>
            ))}
          </div>
        </div>

        {/* ── Features (unchanged) ──────────────────────── */}
        <ListEditor
          title="Features"
          hint="What makes this outlet special — e.g. Outdoor seating, Dine-in, Takeaway"
          items={form.features ?? []}
          onChange={(v) => setForm({ ...form, features: v })}
          placeholder="Add feature…"
        />

        {/* ── Contact (unchanged) ──────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Phone</label>
            <input className="input" value={form.phone ?? ''}
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="label">Email</label>
            <input type="email" className="input" value={form.email ?? ''}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
        </div>

        {/* ── Gallery (unchanged) ──────────────────────── */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Gallery ({form.gallery?.length ?? 0})
            </div>
            <label className="btn-outline btn-sm cursor-pointer">
              {uploading === 'gallery' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              Add
              <input type="file" accept="image/*" className="hidden"
                onChange={(e) => e.target.files?.[0] && uploadGallery(e.target.files[0])} />
            </label>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(form.gallery ?? []).map((g: any) => (
              <div key={g.url} className="relative group aspect-square rounded-lg overflow-hidden ring-1 ring-slate-200">
                <img src={g.url} className="h-full w-full object-cover" alt="" />
                <button
                  onClick={() => deleteGallery(g.url)}
                  className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-md bg-white/90 text-red-600 opacity-0 group-hover:opacity-100 transition"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* ── SEO (unchanged) ──────────────────────────── */}
        <div className="space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">SEO &amp; visibility</div>
          <div>
            <label className="label">Meta title</label>
            <input className="input" value={form.meta_title ?? ''}
              onChange={(e) => setForm({ ...form, meta_title: e.target.value })} />
          </div>
          <div>
            <label className="label">Meta description</label>
            <textarea rows={2} className="input resize-none"
              value={form.meta_description ?? ''}
              onChange={(e) => setForm({ ...form, meta_description: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300"
              checked={!!form.is_published}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })} />
            <span className="text-[12px] font-semibold text-slate-700">
              Publish on the website
            </span>
          </label>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 mt-4 border-t border-slate-100">
        <button onClick={onClose} className="btn-outline">Close</button>
        <button onClick={save} disabled={saving} className="btn-primary">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Changes'}
        </button>
      </div>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════════
   LIST EDITOR (unchanged)
   ══════════════════════════════════════════════════════════════ */

function ListEditor({
  title, hint, items, onChange, placeholder,
}: {
  title: string; hint?: string; items: string[];
  onChange: (v: string[]) => void; placeholder: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...items, v]);
    setDraft('');
  };
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{title}</div>
      {hint && <div className="text-[10.5px] text-slate-500 mb-2">{hint}</div>}
      <div className="flex gap-2 mb-2">
        <input className="input" placeholder={placeholder}
          value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button onClick={add} className="btn-outline shrink-0"><Plus className="h-4 w-4" /></button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it, idx) => (
          <span key={idx} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-700">
            {it}
            <button onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="text-slate-400 hover:text-red-600">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {!items.length && <span className="text-[11px] text-slate-400 italic">None yet</span>}
      </div>
    </div>
  );
}