/* ══════════════════════════════════════════════════════════════════════
   LITTLE DOVE — Date & Number Formatting
   ─────────────────────────────────────────────────────────────────────
   All helpers are deterministic and locale-fixed so server and client
   renders never mismatch during hydration.
   ══════════════════════════════════════════════════════════════════════ */

/* ──────────────────────────────────────────────────────────────────
   DATE FORMATTING
   ────────────────────────────────────────────────────────────────── */

/**
 * Format an ISO date string (or Date) for display.
 * Always outputs like "11 Oct 2026" — deterministic across servers.
 */
export const fmtDate = (iso: string | Date | null | undefined): string => {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Format a date + time for display.
 * Always outputs like "11 Oct 2026, 18:31".
 */
export const fmtDateTime = (iso: string | Date | null | undefined): string => {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

/**
 * Format a time only — "18:31".
 */
export const fmtTime = (iso: string | Date | null | undefined): string => {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

/**
 * Today's date as YYYY-MM-DD in the user's LOCAL timezone.
 * ⚠️ Only call inside useEffect (client-only).
 */
export const todayLocal = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * Current timestamp (client-only). Use inside useEffect.
 */
export const now = (): Date => new Date();

/* ──────────────────────────────────────────────────────────────────
   NUMBER FORMATTING
   Always use the US locale so thousands separators match everywhere.
   Prevents the "1,66,000 vs 166,000" bug.
   ────────────────────────────────────────────────────────────────── */

/**
 * Format a number with thousand separators.
 *   166000  →  "166,000"
 *   1234.56 →  "1,234.56"
 */
export const fmtNum = (n: number | string | null | undefined): string => {
  const v = Number(n ?? 0);
  if (isNaN(v)) return '0';
  return v.toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
};

/**
 * Format as integer — no decimals.
 *   166000.9 → "166,001"
 */
export const fmtInt = (n: number | string | null | undefined): string => {
  const v = Number(n ?? 0);
  if (isNaN(v)) return '0';
  return Math.round(v).toLocaleString('en-US');
};

/**
 * Format a monetary value in MWK.
 *   166000 → "MWK 166,000"
 */
export const fmtMoney = (n: number | string | null | undefined): string => {
  const v = Number(n ?? 0);
  if (isNaN(v)) return 'MWK 0';
  return 'MWK ' + v.toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
};

/**
 * Short money — for compact displays.
 *   1_500_000 → "MWK 1.5M"
 *   220_000   → "MWK 220K"
 *   850       → "MWK 850"
 */
export const fmtMoneyShort = (n: number | string | null | undefined): string => {
  const v = Number(n ?? 0);
  if (isNaN(v)) return 'MWK 0';
  if (v >= 1_000_000) return `MWK ${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000)     return `MWK ${(v / 1_000).toFixed(0)}K`;
  return `MWK ${v.toLocaleString('en-US')}`;
};

/* ──────────────────────────────────────────────────────────────────
   MISC HELPERS
   ────────────────────────────────────────────────────────────────── */

/**
 * Relative date — "today", "yesterday", "3 days ago", or the formatted date.
 * Only use inside useEffect (depends on current time).
 */
export const fmtRelativeDate = (iso: string | Date | null | undefined): string => {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (isNaN(d.getTime())) return '—';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);

  const diff = Math.round((today.getTime() - target.getTime()) / 86400000);

  if (diff === 0)  return 'Today';
  if (diff === 1)  return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  if (diff > 1 && diff < 30) return `${diff} days ago`;
  if (diff < -1 && diff > -30) return `In ${Math.abs(diff)} days`;
  return fmtDate(d);
};

/**
 * True if the given date string starts with today's YYYY-MM-DD.
 */
export const isToday = (iso: string | null | undefined): boolean => {
  if (!iso) return false;
  return iso.slice(0, 10) === todayLocal();
};

/**
 * Initials from a full name — "John Mbewe" → "JM".
 */
export const initials = (fullName: string | null | undefined): string => {
  if (!fullName) return '?';
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
};

/**
 * Title-case a slug — "full_board" → "Full Board".
 */
export const titleCase = (s: string | null | undefined): string => {
  if (!s) return '';
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

/* ──────────────────────────────────────────────────────────────────
   OUTLET LABEL
   Never returns "Outlet #NaN". Falls back to "—" when the id is
   null, undefined, empty, or not a valid number.
   ────────────────────────────────────────────────────────────────── */
export const outletLabel = (
  id: number | string | null | undefined,
  outlets: Array<{ id: number | string; name: string }>,
  fallbackName?: string | null
): string => {
  if (fallbackName) return fallbackName;
  if (id == null || id === '') return '—';
  const n = Number(id);
  if (!Number.isFinite(n)) return '—';
  const found = outlets.find((o) => Number(o.id) === n);
  return found?.name || `Outlet #${n}`;
};