'use client';

import { useState, useEffect } from 'react';
import { Save, Loader2, AlertCircle } from 'lucide-react';

export default function PaymentSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch('/api/admin/settings', { credentials: 'include' })
      .then((r) => r.json())
      .then(setSettings)
      .catch(() => setError('Failed to load settings.'));
  }, []);

  async function save() {
    if (!settings) return;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          online_payments_enabled: settings.online_payments_enabled === '1',
          min_payment_months:      settings.min_payment_months,
          min_payment_absolute:    settings.min_payment_absolute,
          max_payment_months:      settings.max_payment_months,
          payment_proof_whatsapp:  settings.payment_proof_whatsapp,
          booking_expiry_days:     settings.booking_expiry_days,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      const data = await res.json();
      setSettings(data.settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!settings) {
    return (
      <div className="p-10 text-center">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-900">
        Payment Settings
      </h1>

      {error && (
        <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {/* Online payments toggle */}
      <div className="card p-5">
        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="font-bold text-slate-900">
              Online payments (PayChangu)
            </div>
            <div className="text-sm text-slate-600 mt-1">
              When ON, users pay online and confirm instantly.
              When OFF, users book the room and upload a receipt — admin must confirm.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettings({
              ...settings,
              online_payments_enabled: settings.online_payments_enabled === '1' ? '0' : '1',
            })}
            className={`relative inline-flex h-7 w-12 rounded-full transition ${
              settings.online_payments_enabled === '1' ? 'bg-emerald-500' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white transition transform ${
                settings.online_payments_enabled === '1' ? 'translate-x-6' : 'translate-x-1'
              } mt-1`}
            />
          </button>
        </label>
      </div>

      {/* Min payment override */}
      <div className="card p-5 space-y-4">
        <h2 className="font-bold text-slate-900">Minimum payment override</h2>

        <div>
          <label className="label">Minimum payment (months)</label>
          <input
            type="number"
            step="0.25"
            min="0.25"
            max="12"
            className="input"
            value={settings.min_payment_months}
            onChange={(e) => setSettings({ ...settings, min_payment_months: e.target.value })}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Default is 2 months. Set to 1 to allow single-month payments, or 0.5 for half-month.
          </p>
        </div>

        <div>
          <label className="label">Absolute minimum (MWK) — optional override</label>
          <input
            type="number"
            min="0"
            className="input"
            value={settings.min_payment_absolute}
            onChange={(e) => setSettings({ ...settings, min_payment_absolute: e.target.value })}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            If &gt; 0, this overrides the months-based minimum with a fixed MWK amount.
          </p>
        </div>

        <div>
          <label className="label">Maximum payment (months)</label>
          <input
            type="number"
            step="0.25"
            min="0.5"
            max="12"
            className="input"
            value={settings.max_payment_months}
            onChange={(e) => setSettings({ ...settings, max_payment_months: e.target.value })}
          />
        </div>
      </div>

      {/* Manual flow settings */}
      <div className="card p-5 space-y-4">
        <h2 className="font-bold text-slate-900">Manual flow</h2>

        <div>
          <label className="label">WhatsApp number for payment proof</label>
          <input
            type="text"
            className="input"
            placeholder="+265 9XX XXX XXX"
            value={settings.payment_proof_whatsapp}
            onChange={(e) => setSettings({ ...settings, payment_proof_whatsapp: e.target.value })}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Users will be told to send their proof of payment to this number.
          </p>
        </div>

        <div>
          <label className="label">Booking expiry (days)</label>
          <input
            type="number"
            min="1"
            max="60"
            className="input"
            value={settings.booking_expiry_days}
            onChange={(e) => setSettings({ ...settings, booking_expiry_days: e.target.value })}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            If not confirmed by admin within this time, the booking will be auto-cancelled
            and the room freed. A reminder is emailed 24h before expiry.
          </p>
        </div>
      </div>

      {/* Save */}
      <button
        onClick={save}
        disabled={saving}
        className="btn-primary w-full !py-3.5"
      >
        {saving ? (
          <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
        ) : (
          <><Save className="h-4 w-4" /> Save settings</>
        )}
      </button>

      {saved && (
        <div className="text-center text-[13px] text-emerald-700 font-semibold">
          ✓ Settings saved
        </div>
      )}
    </div>
  );
}