'use client';

import { useEffect, useState } from 'react';
import { api, getErr } from '@/lib/api';
import { toast } from 'sonner';
import { Loader2, Save } from 'lucide-react';

const FIELDS: Array<{ key: string; label: string; hint?: string; multiline?: boolean }> = [
  { key: 'site_name',              label: 'Site name',           hint: 'Shown in the header' },
  { key: 'site_tagline',           label: 'Tagline' },
  { key: 'hero_title',             label: 'Homepage hero title' },
  { key: 'hero_subtitle',          label: 'Homepage hero subtitle', multiline: true },
  { key: 'contact_phone',          label: 'Contact phone' },
  { key: 'contact_email',          label: 'Contact email' },
  { key: 'whatsapp_number',        label: 'WhatsApp number',     hint: 'Digits only, incl. country code (265991234567)' },
  { key: 'facebook_url',           label: 'Facebook URL' },
  { key: 'instagram_url',          label: 'Instagram URL' },
  { key: 'about_intro',            label: 'About — intro',        multiline: true },
  { key: 'about_story',            label: 'About — story',        multiline: true },
];

export function SettingsTab({
  settings, onReload,
}: { settings: Record<string, string>; onReload: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { setForm({ ...settings }); }, [settings]);

  const save = async () => {
    setSaving(true);
    try {
      await api.post('/website-content/settings', { settings: form });
      toast.success('Settings saved');
      onReload();
    } catch (e) { toast.error(getErr(e)); }
    finally { setSaving(false); }
  };

  return (
    <div className="card !p-6">
      <div className="space-y-4 max-w-2xl">
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label className="label">{f.label}</label>
            {f.multiline ? (
              <textarea rows={3} className="input resize-none"
                value={form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            ) : (
              <input className="input"
                value={form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            )}
            {f.hint && <div className="text-[10.5px] text-slate-500 mt-1">{f.hint}</div>}
          </div>
        ))}

        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <button onClick={save} disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}