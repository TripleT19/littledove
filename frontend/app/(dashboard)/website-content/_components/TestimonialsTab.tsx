'use client';

import { useState } from 'react';
import { api, getErr } from '@/lib/api';
import { Modal } from '@/components/Modal';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Eye, EyeOff, Loader2, Quote } from 'lucide-react';

export function TestimonialsTab({
  testimonials, onReload,
}: { testimonials: any[]; onReload: () => void }) {
  const [editing, setEditing] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.id) {
        await api.patch(`/website-content/testimonials/${editing.id}`, editing);
      } else {
        await api.post('/website-content/testimonials', editing);
      }
      toast.success('Saved');
      setEditing(null);
      onReload();
    } catch (e) { toast.error(getErr(e)); }
    finally { setSaving(false); }
  };

  const remove = async (id: number) => {
    if (!confirm('Delete this testimonial?')) return;
    try {
      await api.delete(`/website-content/testimonials/${id}`);
      toast.success('Deleted');
      onReload();
    } catch (e) { toast.error(getErr(e)); }
  };

  const togglePublish = async (t: any) => {
    try {
      await api.patch(`/website-content/testimonials/${t.id}`, { is_published: !t.is_published });
      onReload();
    } catch (e) { toast.error(getErr(e)); }
  };

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button onClick={() => setEditing({ name: '', role: '', quote: '', is_published: true })}
          className="btn-primary">
          <Plus className="h-4 w-4" /> New Testimonial
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {testimonials.map((t) => (
          <div key={t.id} className="card !p-4">
            <div className="flex items-start justify-between gap-2 mb-3">
              <Quote className="h-4 w-4 text-sky-400" />
              <div className="flex items-center gap-1">
                <button onClick={() => togglePublish(t)}
                  className="grid h-7 w-7 place-items-center rounded-lg hover:bg-slate-100 text-slate-500"
                  title={t.is_published ? 'Hide' : 'Publish'}>
                  {t.is_published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button onClick={() => setEditing(t)}
                  className="grid h-7 w-7 place-items-center rounded-lg hover:bg-slate-100 text-slate-500">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => remove(t.id)}
                  className="grid h-7 w-7 place-items-center rounded-lg hover:bg-red-50 text-red-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <p className="text-[13px] text-slate-700 leading-relaxed">"{t.quote}"</p>
            <div className="mt-3 pt-3 border-t border-slate-100">
              <div className="text-[12px] font-bold text-slate-900">{t.name}</div>
              {t.role && <div className="text-[11px] text-slate-500">{t.role}</div>}
            </div>
            {!t.is_published && (
              <div className="mt-2 text-[9px] font-bold uppercase tracking-wider bg-slate-100 text-slate-500 px-2 py-0.5 rounded inline-block">
                Draft
              </div>
            )}
          </div>
        ))}
        {!testimonials.length && (
          <div className="card col-span-full py-14 text-center text-slate-400">
            <Quote className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <p className="text-sm">No testimonials yet</p>
          </div>
        )}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Testimonial' : 'New Testimonial'} maxWidth="max-w-lg">
        {editing && (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input className="input" autoFocus value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Role (optional)</label>
              <input className="input" value={editing.role ?? ''}
                placeholder="Law Student, UNILIA"
                onChange={(e) => setEditing({ ...editing, role: e.target.value })} />
            </div>
            <div>
              <label className="label">Quote</label>
              <textarea rows={4} className="input" value={editing.quote}
                onChange={(e) => setEditing({ ...editing, quote: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300"
                checked={!!editing.is_published}
                onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })} />
              <span className="text-[12px] font-semibold text-slate-700">Published</span>
            </label>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setEditing(null)} className="btn-outline">Cancel</button>
              <button onClick={save} disabled={saving} className="btn-primary">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}