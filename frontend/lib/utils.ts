/* Dependency-free version of cn — no external packages required. */
type ClassValue = string | number | bigint | boolean | null | undefined | ClassValue[];

const flatten = (input: ClassValue): string[] => {
  if (!input) return [];
  if (Array.isArray(input)) return input.flatMap(flatten);
  if (typeof input === 'string' || typeof input === 'number' || typeof input === 'bigint') {
    return [String(input)];
  }
  return [];
};

export const cn = (...inputs: ClassValue[]): string =>
  inputs.flatMap(flatten).filter(Boolean).join(' ');

/* ══════════════════════════════════════════════════════════════════════
   NUMBER & MONEY
   ──────────────────────────────────────────────────────────────────────
   Always `en-US` — browser ICU support for `en-MW` is inconsistent and
   silently falls back to `en-IN` on some systems, producing "1,80,000".
   ══════════════════════════════════════════════════════════════════════ */

const NUMBER_FMT = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const NUMBER_FMT_FULL = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Plain number with Western grouping: 180000 → "180,000" */
export const fmtAmount = (n: number | null | undefined): string =>
  n === null || n === undefined ? '—' : NUMBER_FMT.format(Number(n));

/** Currency prefix: "MWK 180,000" */
export const fmtMoney = (
  n: number | null | undefined,
  currency: string = 'MWK',
): string =>
  n === null || n === undefined ? '—' : `${currency} ${fmtAmount(n)}`;

/** Currency suffix: "180,000 MWK" */
export const fmtMoneySuffix = (
  n: number | null | undefined,
  currency: string = 'MWK',
): string =>
  n === null || n === undefined ? '—' : `${fmtAmount(n)} ${currency}`;

/** With cents: "MWK 180,000.00" */
export const fmtMoneyFull = (
  n: number | null | undefined,
  currency: string = 'MWK',
): string =>
  n === null || n === undefined
    ? '—'
    : `${currency} ${NUMBER_FMT_FULL.format(Number(n))}`;

/** Plain integer with grouping: 1234 → "1,234" */
export const fmtNum = (n: number | null | undefined): string =>
  n === null || n === undefined ? '—' : NUMBER_FMT.format(Number(n));

/* ══════════════════════════════════════════════════════════════════════
   DATES
   ══════════════════════════════════════════════════════════════════════ */

const toDate = (value: string | Date | null | undefined): Date | null => {
  if (!value) return null;
  const d = typeof value === 'string' ? new Date(value) : value;
  return isNaN(d.getTime()) ? null : d;
};

/**
 * "14 Oct 2026"
 *   opts.includeYear = false → "14 Oct"
 *   opts.long        = true  → "14 October 2026"
 */
export const fmtDate = (
  value: string | Date | null | undefined,
  opts: { includeYear?: boolean; long?: boolean } = {},
): string => {
  const d = toDate(value);
  if (!d) return '—';
  const { includeYear = true, long = false } = opts;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: long ? 'long' : 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
};

/** "Sat, 14 Oct 2026" */
export const fmtDateLong = (value: string | Date | null | undefined): string => {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/** "October 2026" */
export const fmtMonth = (value: string | Date | null | undefined): string => {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};

/** "2 hours ago" · "in 3 hours" · "just now" */
export const fmtRelative = (value: string | Date | null | undefined): string => {
  const d = toDate(value);
  if (!d) return '—';

  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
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
  let v    = diffSec;
  for (let i = 1; i < units.length; i++) {
    if (abs >= units[i][0]) {
      unit = units[i][1];
      v    = diffSec / units[i][0];
    }
  }

  const n      = Math.round(v);
  const plural = Math.abs(n) === 1 ? '' : 's';
  return diffSec < 0
    ? `${Math.abs(n)} ${unit}${plural} ago`
    : `in ${n} ${unit}${plural}`;
};

/** Countdown: "3h 24m" · "Expired" */
export const fmtCountdown = (
  until: string | Date | null | undefined,
): string => {
  if (!until) return '—';
  const d = typeof until === 'string' ? new Date(until) : until;
  if (isNaN(d.getTime())) return '—';

  const diffMs = d.getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';

  const hours = Math.floor(diffMs / 3_600_000);
  const mins  = Math.floor((diffMs % 3_600_000) / 60_000);
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
};

/* ══════════════════════════════════════════════════════════════════════
   PHONE
   ══════════════════════════════════════════════════════════════════════ */

/** "+265 991 234 567" → "+265991234567" */
export const cleanPhone = (phone: string | null | undefined): string =>
  phone ? phone.replace(/[^\d+]/g, '') : '';

/* ══════════════════════════════════════════════════════════════════════
   GENDER
   ══════════════════════════════════════════════════════════════════════ */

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

/* ══════════════════════════════════════════════════════════════════════
   STRINGS
   ══════════════════════════════════════════════════════════════════════ */

export const titleCase = (s: string): string =>
  s.replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());

export const truncate = (s: string, n = 120): string =>
  s.length > n ? s.slice(0, n).trimEnd() + '…' : s;

export const slugify = (s: string): string =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');