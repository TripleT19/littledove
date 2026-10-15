'use client';

import { useState } from 'react';
import { api, getErr } from '@/lib/api';
import { Modal } from '@/components/Modal';
import { toast } from 'sonner';
import {
  Loader2, Pencil, Image as ImageIcon, Trash2, Star,
  Plus, X, Upload, Home,
} from 'lucide-react';

interface Props {
  hostels: any[];
  onReload: () => void;
}

export function HostelsTab({ hostels, onReload }: Props) {
  const [editing, setEditing] = useState<any | null>(null);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        {hostels.map((h) => (
          <div key={h.id} className="card !p-4">
            <div className="flex items-start gap-4">
              <div className="relative h-24 w-32 shrink-0 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200">
                {h.hero_image ? (
                  <img src={h.hero_image} alt={h.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center text-slate-300">
                    <Home className="h-8 w-8" />
                  </div>
                )}
                <div className="absolute bottom-1 right-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  {h.images?.length ?? 0} photo{(h.images?.length ?? 0) === 1 ? '' : 's'}
                </div>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-slate-900 truncate">{h.name}</div>
                    <div className="text-[11px] text-slate-500 capitalize">
                      {h.gender} · {h.outlet_name ?? 'No outlet'}
                    </div>
                    {h.slug && (
                      <code className="text-[10px] text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded mt-1 inline-block">
                        /hostels/{h.slug}
                      </code>
                    )}
                  </div>
                  <button
                    onClick={() => setEditing(h)}
                    className="btn-outline btn-sm shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {!h.description && (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 px-2 py-0.5 rounded">
                      Missing description
                    </span>
                  )}
                  {!h.hero_image && (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 px-2 py-0.5 rounded">
                      No cover photo
                    </span>
                  )}
                  {h.is_featured && (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded inline-flex items-center gap-1">
                      <Star className="h-2.5 w-2.5 fill-emerald-600" /> Featured
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}

        {!hostels.length && (
          <div className="card col-span-full py-14 text-center text-slate-400">
            <Home className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <div className="text-sm font-semibold text-slate-600">No hostels yet</div>
            <p className="text-[12px] mt-1">Create one from the Hostel Management page first.</p>
          </div>
        )}
      </div>

      <HostelEditModal
        hostel={editing}
        onClose={() => setEditing(null)}
        onSaved={() => { onReload(); }}
      />
    </>
  );
}

/* ── Edit modal ───────────────────────────────────────────── */

function HostelEditModal({
  hostel, onClose, onSaved,
}: {
  hostel: any | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<any>(hostel);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Reset form whenever a new hostel is opened
  if (hostel && form?.id !== hostel.id) setForm(hostel);
  if (!hostel || !form) return null;

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        slug:             form.slug || undefined,
        tagline:          form.tagline,
        description:      form.description,
        long_description: form.long_description,
        amenities:        form.amenities,
        included_items:   form.included_items,
        house_rules:      form.house_rules,
        nearby_places:    form.nearby_places,
        meta_title:       form.meta_title,
        meta_description: form.meta_description,
        is_featured:      form.is_featured,
        sort_order:       form.sort_order,
      };
      await api.patch(`/website-content/hostels/${form.id}`, payload);
      toast.success('Saved');
      onSaved();
    } catch (e) { toast.error(getErr(e, 'Failed to save')); }
    finally { setSaving(false); }
  };

  const uploadImage = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const { data } = await api.post(
        `/website-content/hostels/${form.id}/images`,
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      setForm((f: any) => ({ ...f, images: [...(f.images || []), data.image] }));
      toast.success('Image uploaded');
      onSaved();
    } catch (e) { toast.error(getErr(e, 'Upload failed')); }
    finally { setUploading(false); }
  };

  const deleteImage = async (imageId: number) => {
    if (!confirm('Delete this image?')) return;
    try {
      await api.delete(`/website-content/hostels/${form.id}/images/${imageId}`);
      setForm((f: any) => ({ ...f, images: f.images.filter((i: any) => i.id !== imageId) }));
      toast.success('Deleted');
      onSaved();
    } catch (e) { toast.error(getErr(e)); }
  };

  const setCover = async (imageId: number) => {
    try {
      await api.patch(`/website-content/hostels/${form.id}/images/${imageId}`, { is_cover: true });
      setForm((f: any) => ({
        ...f,
        images: f.images.map((i: any) => ({ ...i, is_cover: i.id === imageId })),
      }));
      toast.success('Cover updated');
      onSaved();
    } catch (e) { toast.error(getErr(e)); }
  };

  return (
    <Modal open={!!hostel} onClose={onClose} title={`Edit — ${hostel.name}`} maxWidth="max-w-3xl">
      <div className="space-y-6 max-h-[70vh] overflow-y-auto pr-1">

        {/* Basic info */}
        <Section title="Basic info">
          <Field label="URL slug">
            <input
              className="input"
              value={form.slug ?? ''}
              placeholder="boys-hostel-laws-campus"
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
            />
          </Field>

          <Field label="Tagline">
            <input
              className="input"
              placeholder="Safe, modern, walking distance"
              value={form.tagline ?? ''}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            />
          </Field>

          <Field label="Short description (shown in cards)">
            <textarea
              rows={3}
              className="input resize-none"
              value={form.description ?? ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>

          <Field label="Long description (shown on the detail page)">
            <textarea
              rows={5}
              className="input"
              value={form.long_description ?? ''}
              onChange={(e) => setForm({ ...form, long_description: e.target.value })}
            />
          </Field>
        </Section>

        {/* Amenities */}
        <ListEditor
          title="Amenities"
          hint="Things the hostel has, e.g. Wi-Fi, Backup Water, 24/7 Security"
          items={form.amenities ?? []}
          onChange={(v) => setForm({ ...form, amenities: v })}
          placeholder="Add amenity…"
        />

        {/* What's included */}
        <ListEditor
          title="What's included"
          hint="What the price covers, e.g. Bed, Mattress, Wardrobe, Water & Electricity"
          items={form.included_items ?? []}
          onChange={(v) => setForm({ ...form, included_items: v })}
          placeholder="Add included item…"
        />

        {/* House rules */}
        <ListEditor
          title="House rules"
          hint="One rule per line"
          items={form.house_rules ?? []}
          onChange={(v) => setForm({ ...form, house_rules: v })}
          placeholder="Add rule…"
        />

        {/* Nearby places */}
        <ListEditor
          title="Nearby places"
          hint="e.g. 5 min walk to lecture halls, 2 min to dining hall"
          items={form.nearby_places ?? []}
          onChange={(v) => setForm({ ...form, nearby_places: v })}
          placeholder="Add place…"
        />

        {/* Photos */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Photos ({form.images?.length ?? 0})
            </div>
            <label className="btn-outline btn-sm cursor-pointer">
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0])}
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(form.images ?? []).map((img: any) => (
              <div key={img.id} className="relative group aspect-square rounded-lg overflow-hidden ring-1 ring-slate-200">
                <img src={img.url} alt="" className="h-full w-full object-cover" />
                {img.is_cover && (
                  <div className="absolute top-1 left-1 rounded bg-emerald-500 text-white text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5">
                    Cover
                  </div>
                )}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/60 transition flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100">
                  {!img.is_cover && (
                    <button
                      onClick={() => setCover(img.id)}
                      className="grid h-8 w-8 place-items-center rounded-lg bg-white text-emerald-600 hover:bg-emerald-50"
                      title="Set as cover"
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={() => deleteImage(img.id)}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-white text-red-600 hover:bg-red-50"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            {(form.images?.length ?? 0) === 0 && (
              <div className="col-span-3 py-8 text-center text-slate-400 text-[12px] border-2 border-dashed border-slate-200 rounded-xl">
                <ImageIcon className="h-6 w-6 mx-auto mb-1.5 text-slate-300" />
                No photos yet. Upload at least one — the first becomes the cover.
              </div>
            )}
          </div>
        </div>

        {/* SEO + flags */}
        <Section title="SEO & visibility">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Meta title">
              <input
                className="input"
                value={form.meta_title ?? ''}
                onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
              />
            </Field>
            <Field label="Sort order">
              <input
                type="number" min={0} className="input tabular-nums"
                value={form.sort_order ?? 0}
                onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 0 })}
              />
            </Field>
          </div>
          <Field label="Meta description">
            <textarea
              rows={2}
              className="input resize-none"
              value={form.meta_description ?? ''}
              onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300"
              checked={!!form.is_featured}
              onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
            />
            <span className="text-[12px] font-semibold text-slate-700">
              Feature on the homepage
            </span>
          </label>
        </Section>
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

/* ── Small helpers ────────────────────────────────────────── */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">{title}</div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

function ListEditor({
  title, hint, items, onChange, placeholder,
}: {
  title: string;
  hint?: string;
  items: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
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
        <input
          className="input"
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <button onClick={add} className="btn-outline shrink-0">
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {items.map((it, idx) => (
          <span
            key={idx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-700"
          >
            {it}
            <button
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="text-slate-400 hover:text-red-600"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {!items.length && (
          <span className="text-[11px] text-slate-400 italic">None yet</span>
        )}
      </div>
    </div>
  );
}