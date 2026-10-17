import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));

/* ══════════════════════════════════════════════════════════════
   MONEY & NUMBER FORMATTING
   ──────────────────────────────────────────────────────────────
   Always use `en-US` for grouping — never `en-MW`.

   Why: `Intl.NumberFormat` / `toLocaleString('en-MW')` depends on
   the browser's ICU dataset. Many browsers don't ship `en-MW`,
   so the call silently falls back to a default locale — which on
   some systems is `en-IN` and produces Indian grouping:

       180000  →  "1,80,000"   ❌  (Indian grouping)
       180000  →  "180,000"    ✅  (Western grouping)

   `en-US` is present in every ICU build and always produces
   Western grouping. Use it for all numeric formatting.
   ══════════════════════════════════════════════════════════════ */

const NUMBER_FMT = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const NUMBER_FMT_FULL = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Plain number with Western grouping.
 *   180000   → "180,000"
 *   1234567  → "1,234,567"
 *   1234.5   → "1,234.5"
 */
export const fmtAmount = (n: number | null | undefined): string =>
  n == null ? '—' : NUMBER_FMT.format(Number(n));

/**
 * Currency PREFIX format — "MWK 180,000".
 * Backward-compatible with the old `fmtMoney`.
 */
export const fmtMoney = (
  n: number | null | undefined,
  currency: string = 'MWK',
): string => (n == null ? '—' : `${currency} ${fmtAmount(n)}`);

/**
 * Currency SUFFIX format — "180,000 MWK".
 * Use this for booking status, receipts, and anywhere the amount
 * should lead (matches how prices are written on the site).
 */
export const fmtMoneySuffix = (
  n: number | null | undefined,
  currency: string = 'MWK',
): string => (n == null ? '—' : `${fmtAmount(n)} ${currency}`);

/**
 * With cents — "MWK 180,000.00".
 */
export const fmtMoneyFull = (
  n: number | null | undefined,
  currency: string = 'MWK',
): string =>
  n == null
    ? '—'
    : `${currency} ${NUMBER_FMT_FULL.format(Number(n))}`;

/**
 * Plain integer — "1,234".
 */
export const fmtNum = (n: number | null | undefined): string =>
  n == null ? '—' : NUMBER_FMT.format(Number(n));

/* ══════════════════════════════════════════════════════════════
   DATE FORMATTERS
   ══════════════════════════════════════════════════════════════ */

/**
 * "14 Oct 2026"  (or "14 Oct" if includeYear is false)
 * Accepts ISO strings, Date, null.
 */
export const fmtDate = (
  value: string | Date | null | undefined,
  opts: { includeYear?: boolean; long?: boolean } = {},
): string => {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (isNaN(d.getTime())) return '—';

  const { includeYear = true, long = false } = opts;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: long ? 'long' : 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
};

/**
 * "Sat, 14 Oct 2026"
 */
export const fmtDateLong = (value: string | Date | null | undefined): string => {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * "October 2026"
 */
export const fmtMonth = (value: string | Date | null | undefined): string => {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};

/**
 * "2 hours ago", "in 3 hours", "just now"
 */
export const fmtRelative = (value: string | Date | null | undefined): string => {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (isNaN(d.getTime())) return '—';

  const diffMs  = d.getTime() - Date.now();
  const diffSec = Math.round(diffMs / 1000);
  const abs     = Math.abs(diffSec);

  if (abs < 45) return 'just now';

  const units: Array<[number, string]> = [
    [60, 'second'],
    [3600, 'minute'],
    [86400, 'hour'],
    [604800, 'day'],
    [2592000, 'week'],
    [31536000, 'month'],
  ];

  let unit = 'second';
  let value_ = diffSec;
  for (let i = 1; i < units.length; i++) {
    if (abs >= units[i][0]) {
      unit = units[i][1];
      value_ = diffSec / units[i][0];
    }
  }

  const n = Math.round(value_);
  const plural = Math.abs(n) === 1 ? '' : 's';
  return diffSec < 0
    ? `${Math.abs(n)} ${unit}${plural} ago`
    : `in ${n} ${unit}${plural}`;
};

/**
 * "3h 24m" — great for countdowns
 */
export const fmtCountdown = (until: string | Date | null | undefined): string => {
  if (!until) return '—';
  const d = typeof until === 'string' ? new Date(until) : until;
  const diffMs = d.getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';

  const hours = Math.floor(diffMs / 3600000);
  const mins  = Math.floor((diffMs % 3600000) / 60000);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
};

/**
 * WhatsApp-friendly phone — +265 991 234 567 → +265991234567
 */
export const cleanPhone = (phone: string | null | undefined) =>
  phone ? phone.replace(/[^\d+]/g, '') : '';

/* ══════════════════════════════════════════════════════════════
   GENDER HELPERS
   ══════════════════════════════════════════════════════════════ */

export const GENDER_LABEL: Record<string, string> = {
  male:   'Boys Only',
  female: 'Girls Only',
  mixed:  'Mixed · Executive',
};

export const GENDER_TONE: Record<string, string> = {
  male:   'bg-sky-50 text-sky-700 ring-sky-100',
  female: 'bg-pink-50 text-pink-700 ring-pink-100',
  mixed:  'bg-emerald-50 text-emerald-700 ring-emerald-100',
};

/* ══════════════════════════════════════════════════════════════
   MISC
   ══════════════════════════════════════════════════════════════ */

export const titleCase = (s: string) =>
  s.replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());

export const truncate = (s: string, n = 120) =>
  s.length > n ? s.slice(0, n).trimEnd() + '…' : s;

export const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');