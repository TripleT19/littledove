
'use client';

import { useEffect, useState } from 'react';
import {
  Save,
  Loader2,
  AlertCircle,
  Settings2,
  CheckCircle2,
  Power,
  Timer,
  MessageCircle,
  Coins,
  ShieldCheck,
  Globe,
  RefreshCw,
} from 'lucide-react';

import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

type PaymentSettings = {
  online_payments_enabled: string;
  min_payment_months: string;
  min_payment_absolute: string;
  max_payment_months: string;
  payment_proof_whatsapp: string;
  booking_expiry_days: string;
  admin_notification_email: string;
};

const DEFAULT_SETTINGS: PaymentSettings = {
  online_payments_enabled: '1',
  min_payment_months: '2',
  min_payment_absolute: '0',
  max_payment_months: '4',
  payment_proof_whatsapp: '',
  booking_expiry_days: '7',
  admin_notification_email: '',
};

export default function PaymentSettingsPage() {
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  // Load payment settings from the backend.
  const load = async () => {
    setLoading(true);
    setError('');
    setSaved(false);

    try {
      const response = await api.get('/admin/settings');

      const data = response.data ?? {};

      setSettings({
        online_payments_enabled:
          String(data.online_payments_enabled ?? DEFAULT_SETTINGS.online_payments_enabled),

        min_payment_months:
          String(data.min_payment_months ?? DEFAULT_SETTINGS.min_payment_months),

        min_payment_absolute:
          String(data.min_payment_absolute ?? DEFAULT_SETTINGS.min_payment_absolute),

        max_payment_months:
          String(data.max_payment_months ?? DEFAULT_SETTINGS.max_payment_months),

        payment_proof_whatsapp:
          String(data.payment_proof_whatsapp ?? DEFAULT_SETTINGS.payment_proof_whatsapp),

        booking_expiry_days:
          String(data.booking_expiry_days ?? DEFAULT_SETTINGS.booking_expiry_days),

        admin_notification_email:
          String(data.admin_notification_email ?? DEFAULT_SETTINGS.admin_notification_email),
      });
    } catch (err: any) {
      setError(
        err?.response?.data?.error ??
        err?.response?.data?.message ??
        err?.message ??
        'Failed to load payment settings. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Update one setting.
  const updateSetting = (key: keyof PaymentSettings, value: string) => {
    setSettings((current) =>
      current ? { ...current, [key]: value } : current
    );

    setSaved(false);
  };

  // Validate and save all settings.
  async function save() {
    if (!settings || saving) return;

    setError('');
    setSaved(false);

    const minMonths = Number(settings.min_payment_months);
    const minAbsolute = Number(settings.min_payment_absolute);
    const maxMonths = Number(settings.max_payment_months);
    const expiryDays = Number(settings.booking_expiry_days);

    if (!Number.isFinite(minMonths) || minMonths < 0.25 || minMonths > 12) {
      setError('Minimum payment months must be between 0.25 and 12.');
      return;
    }

    if (!Number.isFinite(minAbsolute) || minAbsolute < 0) {
      setError('Absolute minimum payment cannot be negative.');
      return;
    }

    if (!Number.isFinite(maxMonths) || maxMonths < 0.5 || maxMonths > 12) {
      setError('Maximum payment months must be between 0.5 and 12.');
      return;
    }

    if (maxMonths < minMonths && minAbsolute <= 0) {
      setError(
        'Maximum payment months cannot be less than minimum payment months.'
      );
      return;
    }

    if (!Number.isInteger(expiryDays) || expiryDays < 1 || expiryDays > 60) {
      setError('Booking expiry must be between 1 and 60 days.');
      return;
    }

    const email = settings.admin_notification_email.trim();

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid admin notification email address.');
      return;
    }

    setSaving(true);

    try {
      const response = await api.patch('/admin/settings', {
        online_payments_enabled:
          settings.online_payments_enabled === '1',

        min_payment_months: settings.min_payment_months,
        min_payment_absolute: settings.min_payment_absolute,
        max_payment_months: settings.max_payment_months,
        payment_proof_whatsapp: settings.payment_proof_whatsapp.trim(),
        booking_expiry_days: settings.booking_expiry_days,

        // Important: this field must be included in the save request.
        admin_notification_email: email,
      });

      const data = response.data?.settings ?? settings;

      setSettings({
        online_payments_enabled: String(data.online_payments_enabled ?? '1'),
        min_payment_months: String(data.min_payment_months ?? '2'),
        min_payment_absolute: String(data.min_payment_absolute ?? '0'),
        max_payment_months: String(data.max_payment_months ?? '4'),
        payment_proof_whatsapp: String(data.payment_proof_whatsapp ?? ''),
        booking_expiry_days: String(data.booking_expiry_days ?? '7'),
        admin_notification_email: String(data.admin_notification_email ?? ''),
      });

      setSaved(true);
    } catch (err: any) {
      setError(
        err?.response?.data?.error ??
        err?.response?.data?.message ??
        'Unable to save payment settings. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="p-10 text-center">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />
        <p className="mt-3 text-sm text-slate-500">
          Loading payment settings…
        </p>
      </div>
    );
  }

  if (error && !settings) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />

        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Could not load settings
        </h2>

        <p className="mt-2 break-words text-sm leading-relaxed text-slate-600">
          {error}
        </p>

        <button
          type="button"
          onClick={load}
          className="btn-primary mt-5 inline-flex"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  if (!settings) return null;

  const onlineOn = settings.online_payments_enabled === '1';

  const minimumMonths = Number(settings.min_payment_months) || 2;
  const absoluteMinimum = Number(settings.min_payment_absolute) || 0;
  const maximumMonths = Number(settings.max_payment_months) || 4;

  const exampleMinimum =
    absoluteMinimum > 0
      ? absoluteMinimum
      : Math.round(100000 * minimumMonths);

  const exampleMaximum = Math.round(100000 * maximumMonths);

  return (
    <div className="mx-auto max-w-3xl space-y-6">

      {/* Page heading */}
      <div className="flex items-start gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
          <Settings2 className="h-5 w-5" />
        </div>

        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Payment Settings
          </h1>

          <p className="mt-0.5 text-sm text-slate-500">
            Control how hostel bookings are paid for, including online payments,
            minimum deposits and manual receipt confirmation.
          </p>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* Online payment settings */}
      <div className="card p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Power
                className={cn(
                  'h-4 w-4',
                  onlineOn ? 'text-emerald-600' : 'text-slate-400'
                )}
              />

              <h2 className="font-bold text-slate-900">
                Online payments (PayChangu)
              </h2>
            </div>

            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
              <strong>When ON:</strong> customers pay online and receive
              payment confirmation after successful verification.
              <br />

              <strong>When OFF:</strong> customers make a booking, upload
              payment proof and wait for an administrator to confirm.
              Bookings expire after {settings.booking_expiry_days} days.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              updateSetting(
                'online_payments_enabled',
                onlineOn ? '0' : '1'
              )
            }
            role="switch"
            aria-checked={onlineOn}
            aria-label="Enable online payments"
            className={cn(
              'relative mt-1 inline-flex h-7 w-12 shrink-0 rounded-full transition',
              onlineOn ? 'bg-emerald-500' : 'bg-slate-300'
            )}
          >
            <span
              className={cn(
                'mt-1 inline-block h-5 w-5 transform rounded-full bg-white shadow transition',
                onlineOn ? 'translate-x-6' : 'translate-x-1'
              )}
            />
          </button>
        </div>

        {!onlineOn && (
          <div className="mt-4 flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />

            <div className="text-[12px] leading-relaxed text-amber-900">
              <strong>Manual payment mode is active.</strong>
              Customers will upload their payment receipts and wait for
              administrator confirmation. Ensure the WhatsApp contact and
              notification email below are correct.
            </div>
          </div>
        )}
      </div>

      {/* Minimum and maximum payment */}
      <div className="card space-y-5 p-5">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-sky-600" />

          <h2 className="font-bold text-slate-900">
            Payment amount limits
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">

          {/* Minimum months */}
          <div>
            <label className="label">
              Minimum payment (months)
            </label>

            <input
              type="number"
              step="0.25"
              min="0.25"
              max="12"
              className="input"
              value={settings.min_payment_months}
              onChange={(e) =>
                updateSetting('min_payment_months', e.target.value)
              }
            />

            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Default is <strong>2 months</strong>. Set to{' '}
              <code>1</code> for one month or <code>0.5</code> for half a
              month. This applies when the absolute minimum below is set to
              <code> 0</code>.
            </p>
          </div>

          {/* Absolute minimum */}
          <div>
            <label className="label">
              Absolute minimum (MWK)
            </label>

            <input
              type="number"
              min="0"
              step="1000"
              className="input"
              value={settings.min_payment_absolute}
              onChange={(e) =>
                updateSetting('min_payment_absolute', e.target.value)
              }
            />

            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Enter a fixed minimum payment amount. If greater than zero,
              this overrides the months-based minimum. Set to{' '}
              <code>0</code> to disable.
            </p>
          </div>

          {/* Maximum months */}
          <div>
            <label className="label">
              Maximum payment (months)
            </label>

            <input
              type="number"
              step="0.25"
              min="0.5"
              max="12"
              className="input"
              value={settings.max_payment_months}
              onChange={(e) =>
                updateSetting('max_payment_months', e.target.value)
              }
            />

            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Maximum number of months customers can pay for in one
              transaction. A common value is 4 months.
            </p>
          </div>
        </div>

        {/* Example */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[12px] leading-relaxed text-slate-700">
          <strong>Example using a room costing MWK 100,000 per month:</strong>

          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div>
              Minimum payment:
              <strong className="ml-1 text-emerald-700">
                MWK {exampleMinimum.toLocaleString()}
              </strong>
            </div>

            <div>
              Maximum payment:
              <strong className="ml-1 text-emerald-700">
                MWK {exampleMaximum.toLocaleString()}
              </strong>
            </div>
          </div>

          <p className="mt-2 text-[11px] text-slate-500">
            The actual amounts are calculated using the selected room's
            monthly rate.
          </p>
        </div>
      </div>

      {/* Manual payment settings */}
      <div className="card space-y-5 p-5">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-emerald-600" />

          <h2 className="font-bold text-slate-900">
            Manual receipt settings
          </h2>
        </div>

        {/* WhatsApp */}
        <div>
          <label className="label">
            <MessageCircle className="mr-1 inline h-3 w-3" />
            WhatsApp number for payment proof
          </label>

          <input
            type="text"
            className="input"
            placeholder="+265 9XX XXX XXX"
            value={settings.payment_proof_whatsapp}
            onChange={(e) =>
              updateSetting('payment_proof_whatsapp', e.target.value)
            }
          />

          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Customers will be instructed to send payment proof to this
            number. It can also appear in booking confirmation messages.
          </p>
        </div>

        {/* Booking expiry */}
        <div>
          <label className="label">
            <Timer className="mr-1 inline h-3 w-3" />
            Booking expiry (days)
          </label>

          <input
            type="number"
            min="1"
            max="60"
            step="1"
            className="input"
            value={settings.booking_expiry_days}
            onChange={(e) =>
              updateSetting('booking_expiry_days', e.target.value)
            }
          />

          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Number of days a manual booking remains valid before automatic
            expiry if it has not been confirmed. The backend must also
            implement the expiry process.
          </p>
        </div>

        {/* Admin notification email */}
        <div>
          <label className="label">
            <Globe className="mr-1 inline h-3 w-3" />
            Admin notification email
          </label>

          <input
            type="email"
            className="input"
            placeholder="admin@littledoveinvestment.com"
            value={settings.admin_notification_email}
            onChange={(e) =>
              updateSetting('admin_notification_email', e.target.value)
            }
          />

          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            This email address receives a notification when a customer
            uploads a payment receipt. Leave blank to disable email
            notifications.
          </p>
        </div>
      </div>

      {/* Save controls */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className={cn(
            'btn-primary !px-6 !py-3',
            saving && 'cursor-not-allowed opacity-70'
          )}
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save settings
            </>
          )}
        </button>

        {saved && (
          <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Settings saved successfully
          </div>
        )}

        <button
          type="button"
          onClick={load}
          disabled={saving || loading}
          className="btn-outline ml-auto !px-4 !py-3"
        >
          <RefreshCw className="h-4 w-4" />
          Reload
        </button>
      </div>
    </div>
  );
}
