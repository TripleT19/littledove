'use client';

import { useEffect, useState, useCallback } from 'react';
import { api, getErr } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Plus, Trash2, Pencil, Save, ArrowUp, ArrowDown, FileText,
} from 'lucide-react';

interface HostelRule {
  id: string;
  title: string;
  body: string;
}

export default function HostelRulesPage() {
  const [rules, setRules] = useState<HostelRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<HostelRule | null>(null);
  const [isNew, setIsNew] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/public/admin/settings');
      const raw = data?.hostel_rules ?? '[]';
      let parsed: HostelRule[] = [];
      try {
        const json = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(json)) parsed = json.map((r: any, i: number) => ({
          id: String(r.id ?? `r${Date.now()}_${i}`),
          title: String(r.title ?? ''),
          body: String(r.body ?? ''),
        }));
      } catch { /* ignore */ }
      setRules(parsed);
    } catch (e) {
      toast.error(getErr(e, 'Failed to load rules'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async (nextRules: HostelRule[]) => {
    setSaving(true);
    try {
      await api.patch('/public/admin/settings', {
        hostel_rules: JSON.stringify(nextRules),
      });
      setRules(nextRules);
      toast.success('Rules saved');
      return true;
    } catch (e) {
      toast.error(getErr(e, 'Failed to save rules'));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openNew = () => {
    setEditing({ id: `r${Date.now()}`, title: '', body: '' });
    setIsNew(true);
  };

  const openEdit = (rule: HostelRule) => {
    setEditing({ ...rule });
    setIsNew(false);
  };

  const submitEdit = async () => {
    if (!editing) return;
    if (!editing.title.trim()) return toast.error('Title is required');
    if (!editing.body.trim()) return toast.error('Body is required');

    const next = isNew
      ? [...rules, editing]
      : rules.map((r) => (r.id === editing.id ? editing : r));

    const ok = await save(next);
    if (ok) setEditing(null);
  };

  const remove = async (id: string) => {
    const next = rules.filter((r) => r.id !== id);
    await save(next);
  };

  const move = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= rules.length) return;
    const next = [...rules];
    [next[index], next[target]] = [next[target], next[index]];
    await save(next);
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Hostel Rules"
        subtitle="Rules customers must accept before paying for a hostel booking"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button onClick={openNew} className="btn-accent">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Rule</span>
              <span className="sm:hidden">Add</span>
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="card py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-slate-400" />
        </div>
      ) : rules.length === 0 ? (
        <div className="card py-16 text-center text-slate-400">
          <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          <div className="text-[13px] font-semibold text-slate-600">No rules configured yet</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Customers will be able to pay without accepting rules until at least one rule is added.
          </p>
          <button onClick={openNew} className="btn-primary mt-4 inline-flex">
            <Plus className="h-4 w-4" /> Add first rule
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((rule, idx) => (
            <div key={rule.id} className="card !p-0 overflow-hidden">
              <div className="flex items-start gap-3 p-4">
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100 font-bold text-[12px]">
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-bold text-slate-900">{rule.title}</div>
                  <div className="mt-1 text-[12px] text-slate-600 whitespace-pre-wrap">{rule.body}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => move(idx, -1)} disabled={idx === 0 || saving}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    title="Move up">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => move(idx, 1)} disabled={idx === rules.length - 1 || saving}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    title="Move down">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => openEdit(rule)}
                    className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50"
                    title="Edit">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => remove(rule.id)} disabled={saving}
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-30"
                    title="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!editing}
        onClose={() => !saving && setEditing(null)}
        title={isNew ? 'Add Rule' : 'Edit Rule'}
        maxWidth="max-w-2xl"
      >
        {editing && (
          <div className="space-y-4">
            <div>
              <label className="label">Title <span className="text-red-500">*</span></label>
              <input
                className="input"
                placeholder="e.g. Quiet Hours"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Rule Description <span className="text-red-500">*</span></label>
              <textarea
                className="input min-h-[140px]"
                placeholder="Describe the rule in detail…"
                value={editing.body}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditing(null)} disabled={saving} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={submitEdit} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {isNew ? 'Add Rule' : 'Save Changes'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}