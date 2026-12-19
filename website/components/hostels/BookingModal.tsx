'use client';

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ElementType,
  type ReactNode,
} from 'react';

import { createPortal } from 'react-dom';

import {
  X,
  Loader2,
  AlertCircle,
  Clock,
  Mail,
  CalendarDays,
  GraduationCap,
  CreditCard,
  Lock,
  ShieldCheck,
  Sparkles,
  KeyRound,
  RefreshCw,
  ArrowRight,
  BedDouble,
  User,
  Phone,
  Coins,
  Upload,
  MessageCircle,
  FileCheck,
  Timer,
  FileText,
  Download,
  Copy,
  Check,
  Wallet,
  Landmark,
  Smartphone,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

import Link from 'next/link';

import {
  submitHostelBooking,
  initiateBookingPayment,
  uploadPaymentProof,
  getPublicSettings,
} from '@/lib/api';

import { cn, fmtMoney } from '@/lib/utils';

import type {
  HostelRoom,
  BookingResponse,
  HostelBookingPaymentMethod,
} from '@/lib/types';

/* ============================================================
   API BASE
   ============================================================ */

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/public'
).replace(/\/$/, '');

/* ============================================================
   PROPS AND TYPES
   ============================================================ */

interface Props {
  open: boolean;
  onClose: () => void;
  hostelSlug: string;
  hostelName: string;
  rooms: HostelRoom[];
  preselectedRoomId?: number | null;
  hostelGender?: string;
}

type State =
  | 'loading'
  | 'form'
  | 'creating'
  | 'redirecting'
  | 'reserved_online'
  | 'reserved_manual'
  | 'uploading'
  | 'receipt_uploaded';

interface HostelRule {
  id: string;
  title: string;
  body: string;
}

interface PaymentDetails {
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_icon: string;
  airtel_money_number: string;
  airtel_money_name: string;
  airtel_icon: string;
  mpamba_number: string;
  mpamba_name: string;
  mpamba_icon: string;
}

interface SiteInfo {
  name: string;
  email: string;
  phone: string;
  logo: string;
}

interface Settings {
  online: boolean;
  gatewayConfigured: boolean;
  minMonths: number;
  minAbsolute: number;
  maxMonths: number;
  whatsapp: string;
  expiryDays: number;
  rules: HostelRule[];
  details: PaymentDetails;
  paymentStartDate: string;
  site: SiteInfo;
}

const FALLBACK_SETTINGS: Settings = {
  online: true,
  gatewayConfigured: false,
  minMonths: 1,
  minAbsolute: 0,
  maxMonths: 4,
  whatsapp: '',
  expiryDays: 7,
  rules: [],
  details: {
    bank_name: '',
    bank_account_name: '',
    bank_account_number: '',
    bank_icon: '',
    airtel_money_number: '',
    airtel_money_name: '',
    airtel_icon: '',
    mpamba_number: '',
    mpamba_name: '',
    mpamba_icon: '',
  },
  paymentStartDate: '',
  site: {
    name: 'Little Dove Investments',
    email: '',
    phone: '',
    logo: '',
  },
};

/* ============================================================
   SETTINGS PARSING
   ============================================================ */

function parseNumber(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parsePositiveNumber(value: unknown, fallback: number): number {
  const parsed = parseNumber(value, fallback);
  return parsed > 0 ? parsed : fallback;
}

function parseNonNegativeNumber(value: unknown, fallback: number): number {
  const parsed = parseNumber(value, fallback);
  return parsed >= 0 ? parsed : fallback;
}

function parseBool(value: unknown, fallback = false): boolean {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined) return false;
  const s = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'enabled'].includes(s)) return true;
  if (['0', 'false', 'no', 'off', 'disabled', ''].includes(s)) return false;
  return fallback;
}

function parseRules(raw: any): HostelRule[] {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) {
      return parsed.map((r: any, i: number) => ({
        id: String(r.id ?? `r${i}`),
        title: String(r.title ?? ''),
        body: String(r.body ?? ''),
      }));
    }
  } catch { /* ignore */ }
  return [];
}

function firstString(...values: unknown[]): string {
  for (const v of values) {
    if (v === undefined || v === null) continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return '';
}

function parseSettings(raw: any): Settings {
  const minMonths = parsePositiveNumber(
    raw?.min_payment_months,
    FALLBACK_SETTINGS.minMonths,
  );

  const maxMonths = Math.max(
    minMonths,
    parsePositiveNumber(raw?.max_payment_months, FALLBACK_SETTINGS.maxMonths),
  );

  const adminOnline       = parseBool(raw?.online_payments_enabled, FALLBACK_SETTINGS.online);
  const gatewayConfigured = parseBool(raw?.payments_gateway_configured, false);

  const siteRaw = raw?.site ?? {};

  return {
    online: adminOnline,
    gatewayConfigured,
    minMonths,
    minAbsolute: parseNonNegativeNumber(
      raw?.min_payment_absolute,
      FALLBACK_SETTINGS.minAbsolute,
    ),
    maxMonths,
    whatsapp: String(raw?.payment_proof_whatsapp ?? FALLBACK_SETTINGS.whatsapp),
    expiryDays: Math.max(
      1,
      Math.floor(
        parsePositiveNumber(raw?.booking_expiry_days, FALLBACK_SETTINGS.expiryDays),
      ),
    ),
    rules: parseRules(raw?.hostel_rules),
    details: {
      bank_name:           String(raw?.payment_bank_name ?? ''),
      bank_account_name:   String(raw?.payment_bank_account_name ?? ''),
      bank_account_number: String(raw?.payment_bank_account_number ?? ''),
      bank_icon:           String(raw?.payment_bank_icon ?? ''),
      airtel_money_number: String(raw?.payment_airtel_money_number ?? ''),
      airtel_money_name:   String(raw?.payment_airtel_money_name ?? ''),
      airtel_icon:         String(raw?.payment_airtel_money_icon ?? ''),
      mpamba_number:       String(raw?.payment_mpamba_number ?? ''),
      mpamba_name:         String(raw?.payment_mpamba_name ?? ''),
      mpamba_icon:         String(raw?.payment_mpamba_icon ?? ''),
    },
    paymentStartDate: String(raw?.hostel_payment_start_date ?? '').trim(),
    site: {
      name: firstString(
        raw?.site_name,
        raw?.brand_name,
        raw?.company_name,
        siteRaw?.name,
        'Little Dove Investments',
      ),
      email: firstString(
        raw?.site_email,
        raw?.contact_email,
        raw?.email,
        siteRaw?.email,
        '',
      ),
      phone: firstString(
        raw?.site_phone,
        raw?.contact_phone,
        raw?.phone,
        siteRaw?.phone,
        '',
      ),
      logo: firstString(
        raw?.site_logo,
        raw?.logo_url,
        raw?.logo,
        siteRaw?.logo,
        siteRaw?.logo_url,
        '',
      ),
    },
  };
}

function hasAnyDetails(d: PaymentDetails): boolean {
  return !!(d.bank_account_number || d.airtel_money_number || d.mpamba_number);
}

/* ============================================================
   ICON URL RESOLVER
   ============================================================ */

function resolveIconUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (/^data:/i.test(url)) return url;
  const root = API_BASE.replace(/\/api\/public\/?$/, '');
  return `${root}${url.startsWith('/') ? '' : '/'}${url}`;
}

/* ============================================================
   HOSTEL GENDER NORMALISER
   ============================================================ */

function normaliseHostelGender(raw: unknown): 'male' | 'female' | 'mixed' | '' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';

  const norm = s.replace(/[_\-\s]+/g, '');

  const femaleNorms = [
    'female', 'females', 'f',
    'girl', 'girls',
    'girlsonly', 'girlonly',
    'onlygirl', 'onlygirls',
    'femaleonly', 'onlyfemale',
    'woman', 'women',
  ];
  if (femaleNorms.includes(norm)) return 'female';

  const maleNorms = [
    'male', 'males', 'm',
    'boy', 'boys',
    'boysonly', 'boyonly',
    'onlyboy', 'onlyboys',
    'maleonly', 'onlymale',
    'man', 'men',
  ];
  if (maleNorms.includes(norm)) return 'male';

  const mixedNorms = [
    'mixed', 'any', 'both',
    'coed', 'coeducational',
    'all', 'allgenders',
    'anygender', 'anygenders',
    'unisex',
  ];
  if (mixedNorms.includes(norm)) return 'mixed';

  if (/\b(female|girls?|women?)\b/i.test(s)) return 'female';
  if (/\b(male|boys?|men?)\b/i.test(s)) return 'male';
  if (/\b(mixed|any|both|unisex|coed)\b/i.test(s)) return 'mixed';

  return '';
}

function genderDisplayLabel(key: 'male' | 'female' | 'mixed' | ''): string {
  if (key === 'male') return 'Boys Only';
  if (key === 'female') return 'Girls Only';
  if (key === 'mixed') return 'Mixed';
  return 'Students of any gender';
}

function genderSentenceText(key: 'male' | 'female' | 'mixed' | ''): string {
  if (key === 'male') return 'boys only';
  if (key === 'female') return 'girls only';
  return 'students of any gender';
}

function genderBadgeClasses(key: 'male' | 'female' | 'mixed' | ''): string {
  if (key === 'female') return 'bg-rose-100 text-rose-700 ring-1 ring-rose-200';
  if (key === 'male') return 'bg-sky-100 text-sky-700 ring-1 ring-sky-200';
  return 'bg-slate-100 text-slate-700 ring-1 ring-slate-200';
}

/* ============================================================
   DATE HELPERS
   ============================================================ */

function formatPaymentStartDate(iso: string): string {
  if (!iso) return '';
  try {
    const parts = iso.split('-').map(Number);
    if (parts.length < 2 || !parts[0] || !parts[1]) return iso;
    const [y, m, d] = parts;
    const date = new Date(y, m - 1, d || 1);
    if (Number.isNaN(date.getTime())) return iso;
    if (d && d > 1) {
      return date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    return date.toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

/* ============================================================
   AMOUNT HELPERS
   ============================================================ */

function normaliseAmount(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  const cleaned = String(value ?? '').replace(/,/g, '').replace(/[^\d.-]/g, '').trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function calculateMinimum(rate: number, settings: Settings): number {
  return Math.round(Math.max(rate * settings.minMonths, settings.minAbsolute));
}

function calculateMaximum(rate: number, settings: Settings): number {
  return Math.round(rate * Math.max(settings.maxMonths, settings.minMonths));
}

function getMinimumPaymentMessage(minAmount: number, settings: Settings): string {
  const monthLabel = settings.minMonths === 1 ? 'month' : 'months';
  return `The minimum payment is ${fmtMoney(minAmount)} (at least ${settings.minMonths} ${monthLabel}).`;
}

function getMaximumPaymentMessage(maxAmount: number): string {
  return `The maximum payment allowed by the administrator is ${fmtMoney(maxAmount)}.`;
}

function getBookingErrorMessage(
  err: any,
  minAmount: number,
  maxAmount: number,
  settings: Settings,
): string {
  const data = err?.response?.data;

  const backendMessage =
    data?.errors?.payment_amount?.[0] ??
    data?.errors?.paymentAmount?.[0] ??
    data?.error ??
    data?.message ??
    err?.message ??
    '';

  const message = String(backendMessage);

  if (
    /minimum payment|minimum.*amount|payment.*minimum|at least.*payment/i.test(message)
  ) {
    return getMinimumPaymentMessage(minAmount, settings);
  }
  if (/maximum payment|maximum.*amount|payment.*maximum/i.test(message)) {
    return getMaximumPaymentMessage(maxAmount);
  }
  return message || 'Something went wrong. Please try again.';
}

/* ============================================================
   WHATSAPP + RULES DOWNLOAD
   ============================================================ */

function createWhatsAppUrl(message: string, phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function buildRulesHtml(
  rules: HostelRule[],
  hostelName: string,
  site: SiteInfo,
): string {
  const escape = (s: string) =>
    s.replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
    );

  const safeHostel  = escape(hostelName);
  const safeSite    = escape(site.name || 'Little Dove Investments');
  const safeEmail   = escape(site.email || '');
  const safePhone   = escape(site.phone || '');
  const logoUrl     = site.logo ? resolveIconUrl(site.logo) : '';
  const safeLogo    = escape(logoUrl);
  const year        = new Date().getFullYear();

  const logoHtml = safeLogo
    ? `<img src="${safeLogo}" alt="${safeSite}" class="logo" />`
    : `<div class="logo-fallback">${safeSite.charAt(0).toUpperCase()}</div>`;

  const contactBits = [
    safePhone ? `<span class="contact-bit"><span class="dot">☎</span> ${safePhone}</span>` : '',
    safeEmail ? `<span class="contact-bit"><span class="dot">✉</span> ${safeEmail}</span>` : '',
  ].filter(Boolean).join('<span class="sep">·</span>');

  const footerBits = [
    safePhone ? safePhone : '',
    safeEmail ? safeEmail : '',
  ].filter(Boolean).join(' · ');

  const rulesHtml = rules
    .map(
      (r, i) =>
        `<section class="rule"><h2><span class="num">${i + 1}.</span> ${escape(r.title)}</h2><p>${escape(r.body)}</p></section>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Hostel Rules — ${safeHostel}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      max-width: 820px; margin: 40px auto; padding: 0 24px 40px;
      color: #0f172a; line-height: 1.65; background: #ffffff;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .doc-header {
      display: flex; align-items: center; justify-content: space-between;
      gap: 16px; flex-wrap: wrap;
      padding-bottom: 20px; margin-bottom: 28px;
      border-bottom: 3px solid #0ea5e9;
    }
    .brand { display: flex; align-items: center; gap: 14px; }
    .logo {
      height: 56px; width: 56px; object-fit: contain;
      border-radius: 12px; background: #f1f5f9; padding: 6px;
      border: 1px solid #e2e8f0;
    }
    .logo-fallback {
      display: grid; place-items: center;
      height: 56px; width: 56px; border-radius: 12px;
      background: linear-gradient(135deg, #0ea5e9, #10b981);
      color: #ffffff; font-weight: 800; font-size: 22px;
    }
    .brand-text .brand-name {
      font-size: 18px; font-weight: 800; color: #0f172a;
      letter-spacing: -0.01em;
    }
    .brand-text .brand-tagline {
      font-size: 10.5px; font-weight: 700; color: #0ea5e9;
      text-transform: uppercase; letter-spacing: 0.18em; margin-top: 3px;
    }
    .brand-contact {
      font-size: 12px; color: #475569; text-align: right; line-height: 1.9;
      display: flex; flex-direction: column; align-items: flex-end;
    }
    .contact-bit { white-space: nowrap; }
    .dot { color: #0ea5e9; font-weight: 700; }
    .sep { color: #cbd5e1; margin: 0 6px; }
    h1 {
      font-size: 24px; font-weight: 800; margin: 0 0 6px;
      letter-spacing: -0.02em; color: #0f172a;
    }
    .meta {
      color: #64748b; font-size: 12.5px; margin-bottom: 26px;
      padding: 10px 14px; border-radius: 10px;
      background: #f8fafc; border: 1px solid #e2e8f0;
    }
    .rule {
      padding: 14px 0; border-bottom: 1px solid #f1f5f9;
    }
    .rule:last-child { border-bottom: none; }
    .rule h2 {
      font-size: 15px; font-weight: 700; margin: 0 0 6px; color: #0f172a;
      display: flex; align-items: baseline; gap: 8px;
    }
    .rule .num {
      color: #0ea5e9; font-weight: 800; font-variant-numeric: tabular-nums;
    }
    .rule p {
      margin: 0; white-space: pre-wrap; color: #334155; font-size: 13.5px;
    }
    footer {
      margin-top: 34px; padding-top: 16px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px; color: #94a3b8; text-align: center; line-height: 1.8;
    }
    footer strong { color: #475569; }
    @media print {
      body { margin: 0; padding: 18px 22px; max-width: none; }
      .doc-header { break-inside: avoid; }
      .rule { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div class="brand">
      ${logoHtml}
      <div class="brand-text">
        <div class="brand-name">${safeSite}</div>
        <div class="brand-tagline">Hostel Rules</div>
      </div>
    </div>
    <div class="brand-contact">
      ${contactBits || '<span class="contact-bit">Hostel Rules Document</span>'}
    </div>
  </header>

  <main>
    <h1>Hostel Rules — ${safeHostel}</h1>
    <div class="meta">
      These rules apply to ${safeHostel}. Please read them carefully before booking.
    </div>
    ${rulesHtml}
  </main>

  <footer>
    <div><strong>${safeSite}</strong> · ${year}</div>
    <div>${footerBits || ''}</div>
  </footer>
</body>
</html>`;
}

function downloadRulesDocument(
  rules: HostelRule[],
  hostelName: string,
  site: SiteInfo,
) {
  if (rules.length === 0) return;
  const html = buildRulesHtml(rules, hostelName, site);
  const w = window.open('', '_blank');
  if (!w) {
    alert('Please allow pop-ups to download the rules.');
    return;
  }
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 400);
}

/* ============================================================
   MAIN BOOKING MODAL
   ============================================================ */

export function BookingModal({
  open,
  onClose,
  hostelSlug,
  hostelName,
  rooms,
  preselectedRoomId,
  hostelGender = '',
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState('');
  const [booking, setBooking] = useState<BookingResponse | null>(null);
  const [settings, setSettings] = useState<Settings>(FALLBACK_SETTINGS);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | ''>('');

  const [genderConfirmed, setGenderConfirmed] = useState(false);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [viewRules, setViewRules] = useState(false);
  const [showPaymentOptions, setShowPaymentOptions] = useState(false);

  const genderKey = normaliseHostelGender(hostelGender);

  const availableRooms = useMemo(
    () => rooms.filter((room) => room.available_beds > 0),
    [rooms],
  );

  const selectedRoom =
    availableRooms.find((room) => room.id === roomId) ?? availableRooms[0];

  const rate = selectedRoom?.price_per_month ?? 0;
  const minAmount = calculateMinimum(rate, settings);
  const maxAmount = calculateMaximum(rate, settings);
  const amountNum = normaliseAmount(amount);

  const fullMonths = rate > 0 ? Math.floor(amountNum / rate) : 0;
  const partialRemainder =
    rate > 0 ? Math.max(0, round2(amountNum - fullMonths * rate)) : 0;
  const hasPartial = partialRemainder > 0.009;
  const lastMonthBalance = hasPartial && rate > 0 ? round2(rate - partialRemainder) : 0;

  const hasPaymentDetails = hasAnyDetails(settings.details);

  const effectiveOnline = settings.online && settings.gatewayConfigured;
  const onlineBlocked   = settings.online && !settings.gatewayConfigured;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function loadSettings() {
      setState('loading');
      setError('');
      setBooking(null);
      setSettings(FALLBACK_SETTINGS);
      setGenderConfirmed(false);
      setRulesAccepted(false);
      setViewRules(false);
      setShowPaymentOptions(false);

      setRoomId(preselectedRoomId ?? availableRooms[0]?.id ?? null);
      setAmount('');

      try {
        const raw = await getPublicSettings();
        if (cancelled) return;
        setSettings(parseSettings(raw));
      } catch (err) {
        console.error('Could not load public payment settings:', err);
        if (!cancelled) setSettings(FALLBACK_SETTINGS);
      } finally {
        if (!cancelled) setState('form');
      }
    }

    loadSettings();

    return () => {
      cancelled = true;
    };
  }, [open, preselectedRoomId, availableRooms]);

  useEffect(() => {
    if (!selectedRoom) return;

    const minimum = calculateMinimum(selectedRoom.price_per_month, settings);
    const maximum = calculateMaximum(selectedRoom.price_per_month, settings);

    setAmount((current) => {
      if (current === '') return minimum;
      const currentAmount = normaliseAmount(current);
      if (currentAmount < minimum || currentAmount > maximum) return minimum;
      return current;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedRoom?.id,
    selectedRoom?.price_per_month,
    settings.minMonths,
    settings.minAbsolute,
    settings.maxMonths,
  ]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showPaymentOptions) {
          setShowPaymentOptions(false);
          return;
        }
        if (viewRules) {
          setViewRules(false);
          return;
        }
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, viewRules, showPaymentOptions]);

  /* ==========================================================
     SUBMIT BOOKING
     ========================================================== */

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (!selectedRoom) {
      setError('No rooms available right now.');
      return;
    }

    const enteredAmount = normaliseAmount(amount);
    const minimumAmount = normaliseAmount(minAmount);
    const maximumAmount = normaliseAmount(maxAmount);

    if (!Number.isFinite(enteredAmount) || enteredAmount <= 0) {
      setError('Please enter a valid payment amount.');
      return;
    }

    if (enteredAmount < minimumAmount) {
      setError(getMinimumPaymentMessage(minimumAmount, settings));
      return;
    }

    if (enteredAmount > maximumAmount) {
      setError(getMaximumPaymentMessage(maximumAmount));
      return;
    }

    if (!genderConfirmed) {
      setError('Please confirm that this hostel matches your gender before proceeding.');
      return;
    }

    if (settings.rules.length > 0 && !rulesAccepted) {
      setError('Please confirm that you have read and agree to the hostel rules before proceeding.');
      return;
    }

    setState('creating');

    const formData = new FormData(event.currentTarget);

    const paymentMethod: HostelBookingPaymentMethod = effectiveOnline
      ? 'online'
      : 'manual';

    try {
      const res = await submitHostelBooking({
        full_name: String(formData.get('full_name') ?? '').trim(),
        email: String(formData.get('email') ?? '').trim(),
        phone: String(formData.get('phone') ?? '').trim(),
        hostel_slug: hostelSlug,
        room_id: selectedRoom.id,
        check_in: String(formData.get('check_in') ?? '').trim() || undefined,
        payment_amount: enteredAmount,
        payment_method: paymentMethod,
        message: String(formData.get('message') ?? '').trim() || undefined,
        _hp: String(formData.get('_hp') ?? ''),
      });

      setBooking(res);

      try {
        await fetch(
          `${API_BASE}/hostel-bookings/${encodeURIComponent(res.access_token)}/accept-rules`,
          { method: 'POST' },
        );
      } catch { /* non-fatal */ }

      const method = res.payment_method ?? paymentMethod;

      if (method === 'manual' || !res.checkout_available) {
        setState('reserved_manual');
        return;
      }

      setState('redirecting');

      const { checkout_url } = await initiateBookingPayment(res.id);

      if (!checkout_url) {
        throw new Error('The payment provider did not return a checkout link.');
      }

      window.location.href = checkout_url;
    } catch (err: any) {
      setState('form');
      setError(getBookingErrorMessage(err, minimumAmount, maximumAmount, settings));
    }
  }

  async function handlePayNow() {
    if (!booking?.id) return;

    setState('redirecting');
    setError('');

    try {
      const { checkout_url } = await initiateBookingPayment(booking.id);

      if (!checkout_url) {
        throw new Error('The payment provider did not return a checkout link.');
      }

      window.location.href = checkout_url;
    } catch (err: any) {
      setState('reserved_online');
      setError(
        err?.response?.data?.error ??
          err?.response?.data?.message ??
          err?.message ??
          'Could not start payment. Please try again.',
      );
    }
  }

  async function handleUpload(file: File, note: string) {
    if (!booking?.access_token) return;

    setState('uploading');
    setError('');

    try {
      await uploadPaymentProof(booking.access_token, file, note);
      setState('receipt_uploaded');
    } catch (err: any) {
      setState('reserved_manual');
      setError(
        err?.response?.data?.error ??
          err?.response?.data?.message ??
          err?.message ??
          'Upload failed. Please try again.',
      );
    }
  }

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-stretch sm:items-center justify-center p-0 sm:p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Reserve a bed at ${hostelName}`}
        className="relative w-full max-w-5xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-full sm:max-h-[92vh]"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-slate-100 bg-white/95 backdrop-blur z-10">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.18em] text-sky-700 font-bold">
              Reserve a bed
            </div>
            <div className="text-[15px] font-extrabold text-slate-900 truncate">
              {hostelName}
            </div>
            {genderKey && (
              <span
                className={cn(
                  'mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider',
                  genderBadgeClasses(genderKey),
                )}
              >
                <User className="h-2.5 w-2.5" />
                {genderDisplayLabel(genderKey)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasPaymentDetails && (
              <button
                type="button"
                onClick={() => setShowPaymentOptions(true)}
                title="View payment account details"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
              >
                <Landmark className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Payment options</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 transition"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {state === 'loading' && <LoadingPanel />}
          {state === 'redirecting' && <RedirectingPanel />}

          {state === 'reserved_online' && booking && (
            <ReservedOnlinePanel
              booking={booking}
              onPay={handlePayNow}
              error={error}
              paymentStartDate={settings.paymentStartDate}
              onShowPaymentOptions={
                hasPaymentDetails ? () => setShowPaymentOptions(true) : undefined
              }
            />
          )}

          {(state === 'reserved_manual' ||
            state === 'uploading' ||
            state === 'receipt_uploaded') &&
            booking && (
              <ReservedManualPanel
                booking={booking}
                state={state}
                error={error}
                whatsapp={settings.whatsapp}
                expiryDays={settings.expiryDays}
                details={settings.details}
                paymentStartDate={settings.paymentStartDate}
                gatewayMissing={onlineBlocked}
                onUpload={handleUpload}
                onShowPaymentOptions={
                  hasPaymentDetails ? () => setShowPaymentOptions(true) : undefined
                }
              />
            )}

          {(state === 'form' || state === 'creating') && (
            <FormPanel
              rooms={availableRooms}
              selectedRoom={selectedRoom}
              onRoomChange={setRoomId}
              amount={amount}
              setAmount={setAmount}
              minAmount={minAmount}
              maxAmount={maxAmount}
              rate={rate}
              minMonths={settings.minMonths}
              maxMonths={settings.maxMonths}
              fullMonths={fullMonths}
              hasPartial={hasPartial}
              partialRemainder={partialRemainder}
              lastMonthBalance={lastMonthBalance}
              error={error}
              submitting={state === 'creating'}
              onSubmit={handleSubmit}
              online={effectiveOnline}
              gatewayMissing={onlineBlocked}
              expiryDays={settings.expiryDays}
              rules={settings.rules}
              details={settings.details}
              paymentStartDate={settings.paymentStartDate}
              hostelGender={hostelGender}
              genderConfirmed={genderConfirmed}
              setGenderConfirmed={setGenderConfirmed}
              rulesAccepted={rulesAccepted}
              setRulesAccepted={setRulesAccepted}
              onViewRules={() => setViewRules(true)}
              onDownloadRules={() =>
                downloadRulesDocument(settings.rules, hostelName, settings.site)
              }
              onShowPaymentOptions={
                hasPaymentDetails ? () => setShowPaymentOptions(true) : undefined
              }
            />
          )}
        </div>
      </div>

      {/* Payment options modal */}
      {showPaymentOptions && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPaymentOptions(false);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-4">
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-slate-900">
                  Payment options
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Send your payment to any of these accounts
                </div>
              </div>
              <button
                onClick={() => setShowPaymentOptions(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-5 space-y-3">
              <p className="text-[12px] text-slate-600 leading-relaxed">
                Send the amount to any of the accounts below. After booking,
                you&apos;ll be able to upload the receipt from the status page —
                or pay online if that&apos;s enabled.
              </p>

              {settings.paymentStartDate && (
                <div className="rounded-lg bg-sky-50 border border-sky-100 p-3 text-[12px] text-sky-900 flex items-start gap-2">
                  <CalendarDays className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>
                    Payments begin on{' '}
                    <strong>{formatPaymentStartDate(settings.paymentStartDate)}</strong>.
                  </span>
                </div>
              )}

              <PaymentDetailsBlock details={settings.details} />
            </div>

            <div className="border-t border-slate-100 p-3 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setShowPaymentOptions(false)}
                className="btn-primary w-full !py-2.5 !text-[13px]"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rules modal */}
      {viewRules && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewRules(false);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b p-4">
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-slate-900 truncate">
                  Hostel Rules — {hostelName}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Please read before booking
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    downloadRulesDocument(settings.rules, hostelName, settings.site)
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" /> Print / Save as PDF
                </button>
                <button
                  onClick={() => setViewRules(false)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-5">
              {settings.rules.length === 0 ? (
                <div className="text-center text-slate-500 text-[13px] py-10">
                  No rules have been published.
                </div>
              ) : (
                <ol className="space-y-4">
                  {settings.rules.map((r, i) => (
                    <li key={r.id}>
                      <div className="text-[14px] font-bold text-slate-900">
                        {i + 1}. {r.title}
                      </div>
                      <p className="text-[13px] text-slate-700 mt-1 whitespace-pre-wrap leading-relaxed">
                        {r.body}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

/* ============================================================
   LOADING PANEL
   ============================================================ */

function LoadingPanel() {
  return (
    <div className="p-12 text-center">
      <Loader2 className="mx-auto h-8 w-8 animate-spin text-sky-500" />
      <p className="mt-4 text-sm text-slate-500">Preparing booking form…</p>
    </div>
  );
}

/* ============================================================
   FORM PANEL
   ============================================================ */

function FormPanel({
  rooms,
  selectedRoom,
  onRoomChange,
  amount,
  setAmount,
  minAmount,
  maxAmount,
  rate,
  minMonths,
  maxMonths,
  fullMonths,
  hasPartial,
  partialRemainder,
  lastMonthBalance,
  error,
  submitting,
  onSubmit,
  online,
  gatewayMissing,
  expiryDays,
  rules,
  details,
  paymentStartDate,
  hostelGender,
  genderConfirmed,
  setGenderConfirmed,
  rulesAccepted,
  setRulesAccepted,
  onViewRules,
  onDownloadRules,
  onShowPaymentOptions,
}: {
  rooms: HostelRoom[];
  selectedRoom?: HostelRoom;
  onRoomChange: (id: number) => void;
  amount: number | '';
  setAmount: (value: number | '') => void;
  minAmount: number;
  maxAmount: number;
  rate: number;
  minMonths: number;
  maxMonths: number;
  fullMonths: number;
  hasPartial: boolean;
  partialRemainder: number;
  lastMonthBalance: number;
  error: string;
  submitting: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  online: boolean;
  gatewayMissing: boolean;
  expiryDays: number;
  rules: HostelRule[];
  details: PaymentDetails;
  paymentStartDate: string;
  hostelGender: string;
  genderConfirmed: boolean;
  setGenderConfirmed: (v: boolean) => void;
  rulesAccepted: boolean;
  setRulesAccepted: (v: boolean) => void;
  onViewRules: () => void;
  onDownloadRules: () => void;
  onShowPaymentOptions?: () => void;
}) {
  const amountNum = normaliseAmount(amount);
  const hasEnteredAmount = amount !== '' && Number.isFinite(amountNum) && amountNum > 0;
  const minOk = hasEnteredAmount && amountNum >= minAmount;
  const maxOk = hasEnteredAmount && amountNum <= maxAmount;
  const validAmount = hasEnteredAmount && minOk && maxOk;
  const needsRules = rules.length > 0;

  const genderKey = normaliseHostelGender(hostelGender);
  const genderLabel = genderSentenceText(genderKey);
  const genderBadgeText = genderDisplayLabel(genderKey);

  const [showAccounts, setShowAccounts] = useState(false);
  const hasDetails = hasAnyDetails(details);
  const manualDetailsAvailable = !online && hasDetails;

  const [hasReadRules, setHasReadRules] = useState(false);

  const markRulesRead = () => {
    setHasReadRules(true);
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const minCheckInDate =
    paymentStartDate && paymentStartDate < todayIso
      ? paymentStartDate
      : todayIso;

  const canSubmit =
    validAmount &&
    !!selectedRoom &&
    genderConfirmed &&
    (!needsRules || (hasReadRules && rulesAccepted)) &&
    !submitting;

  const presets: number[] = [];
  if (rate > 0) {
    for (let months = 1; months <= Math.ceil(maxAmount / rate); months++) {
      const value = Math.round(rate * months);
      if (value >= minAmount && value <= maxAmount && value > 0) {
        presets.push(months);
      }
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid lg:grid-cols-5">
      <div className="lg:col-span-3 p-5 sm:p-7 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-100">
        <input
          type="text"
          name="_hp"
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field icon={User} label="Full Name" required>
            <input
              name="full_name"
              required
              className="input"
              placeholder="John Mbewe"
              disabled={submitting}
            />
          </Field>

          <Field icon={Phone} label="Phone" required>
            <input
              name="phone"
              required
              className="input"
              placeholder="+265 9XX XXX XXX"
              disabled={submitting}
            />
          </Field>
        </div>

        <Field icon={Mail} label="Email" hint="Receipt is sent here" required>
          <input
            name="email"
            type="email"
            required
            className="input"
            placeholder="you@example.com"
            disabled={submitting}
          />
        </Field>

        <div>
          <label className="label">Pick a room</label>

          {rooms.length === 0 ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-[13px] text-rose-700">
              No rooms available right now.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {rooms.map((room) => {
                const active = room.id === selectedRoom?.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => onRoomChange(room.id)}
                    disabled={submitting}
                    className={cn(
                      'flex items-center gap-3 text-left rounded-xl border-2 px-3 py-2.5 transition',
                      active
                        ? 'border-sky-500 bg-sky-50/60 ring-1 ring-sky-200'
                        : 'border-slate-200 hover:border-sky-300 hover:bg-slate-50',
                    )}
                  >
                    <div
                      className={cn(
                        'grid h-9 w-9 shrink-0 place-items-center rounded-lg font-extrabold text-[12px]',
                        active
                          ? 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white'
                          : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {room.room_number}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-bold text-slate-900 capitalize truncate">
                        {room.room_type}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {fmtMoney(room.price_per_month)}/mo ·{' '}
                        {room.available_beds} free
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="check_in" className="label">
              <CalendarDays className="inline h-3 w-3 mr-1" />
              Move-in date
              {paymentStartDate ? (
                <span className="text-slate-400 font-normal normal-case">
                  {' '}
                  — defaults to rent start
                </span>
              ) : (
                <span className="text-slate-400 font-normal normal-case">
                  {' '}
                  — optional
                </span>
              )}
            </label>

            <input
              id="check_in"
              name="check_in"
              type="date"
              defaultValue={paymentStartDate || ''}
              min={minCheckInDate}
              className="input"
              disabled={submitting}
            />

            {paymentStartDate && (
              <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                Rent starts{' '}
                <strong>{formatPaymentStartDate(paymentStartDate)}</strong> —
                the price is the same regardless of when you move in. Change
                this only if you&apos;ll actually move in on a different day.
              </p>
            )}
          </div>

          <div>
            <label className="label">
              <Coins className="inline h-3 w-3 mr-1" />
              Amount to pay (MWK)
            </label>

            <input
              type="number"
              inputMode="numeric"
              min={minAmount}
              max={maxAmount}
              step={1}
              required
              className={cn(
                'input tabular-nums',
                amount !== '' &&
                  amountNum > 0 &&
                  (!minOk || !maxOk) &&
                  'border-rose-300 focus:border-rose-400',
              )}
              placeholder={String(minAmount || 0)}
              value={amount}
              onChange={(event) => {
                const value = event.target.value;
                setAmount(value === '' ? '' : normaliseAmount(value));
              }}
              disabled={submitting || !selectedRoom}
            />

            <p className="mt-1 text-[11px] text-slate-500">
              Payment allowed: {fmtMoney(minAmount)} –{' '}
              {fmtMoney(maxAmount)}. Odd amounts get split across months.
            </p>

            {hasEnteredAmount && !minOk && (
              <p className="mt-1 text-[11px] text-rose-600">
                Minimum payment is {fmtMoney(minAmount)}.
              </p>
            )}

            {hasEnteredAmount && minOk && !maxOk && (
              <p className="mt-1 text-[11px] text-rose-600">
                Maximum payment is {fmtMoney(maxAmount)}.
              </p>
            )}

            {validAmount && (
              <p className="mt-1 text-[11px] text-emerald-600 font-semibold">
                <ShieldCheck className="inline h-3 w-3 mr-1" />
                Valid payment amount.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
          <div className="text-[12px] font-bold text-sky-900">
            Payment requirements
          </div>
          <p className="mt-1 text-[11px] text-sky-800 leading-relaxed">
            The minimum payment is {fmtMoney(minAmount)} (at least {minMonths}{' '}
            {minMonths === 1 ? 'month' : 'months'}). The maximum allowed payment
            is {fmtMoney(maxAmount)} ({Math.max(maxMonths, minMonths)}{' '}
            {Math.max(maxMonths, minMonths) === 1 ? 'month' : 'months'}).
          </p>

          {paymentStartDate && (
            <p className="mt-2 pt-2 border-t border-sky-100 text-[11px] text-sky-900 leading-relaxed inline-flex items-start gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>
                Payments begin on{' '}
                <strong>{formatPaymentStartDate(paymentStartDate)}</strong>.
              </span>
            </p>
          )}
        </div>

        {gatewayMissing && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex gap-3">
            <AlertCircle className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="text-[12px] text-amber-900 leading-relaxed">
              <strong>Online payment is enabled but not ready.</strong>{' '}
              The payment gateway key is missing on the server. Bookings
              will proceed through the offline review flow — reserve, then
              upload your receipt and an admin will confirm your bed.
            </div>
          </div>
        )}

        {presets.length > 0 && (
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-2">
              QUICK PAYMENT OPTIONS
            </div>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((months) => {
                const value = Math.round(rate * months);
                const active = amountNum === value;
                return (
                  <button
                    key={months}
                    type="button"
                    onClick={() => setAmount(value)}
                    disabled={submitting || !rate}
                    className={cn(
                      'text-[11px] font-bold px-2.5 py-1 rounded-lg border transition disabled:opacity-40',
                      active
                        ? 'bg-sky-500 text-white border-sky-500'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-sky-300',
                    )}
                  >
                    {months} mo · {fmtMoney(value)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {manualDetailsAvailable && (
          <section className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-slate-500" />
                <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                  Payment accounts
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAccounts((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
                >
                  {showAccounts ? (
                    <>Hide <ChevronUp className="h-3 w-3" /></>
                  ) : (
                    <>Show <ChevronDown className="h-3 w-3" /></>
                  )}
                </button>

                {onShowPaymentOptions && (
                  <button
                    type="button"
                    onClick={onShowPaymentOptions}
                    className="text-[11px] font-bold text-sky-700 hover:text-sky-800"
                  >
                    Enlarge
                  </button>
                )}
              </div>
            </div>

            {showAccounts ? (
              <div className="mt-3 space-y-3">
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  You&apos;ll send your payment to one of these accounts, then
                  upload the receipt after booking.
                </p>
                <PaymentDetailsBlock details={details} />
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-slate-600 leading-relaxed">
                Click <strong>Show</strong> to view the payment accounts
                you&apos;ll need to send your payment to.
              </p>
            )}
          </section>
        )}

        <section className="space-y-2.5">
          <div className="text-[11px] font-bold text-slate-500">
            REQUIRED CONFIRMATIONS
          </div>

          <div className="rounded-xl bg-white border border-slate-200 p-3 hover:border-sky-300 transition">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={genderConfirmed}
                onChange={(e) => setGenderConfirmed(e.target.checked)}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 shrink-0"
              />
              <span className="text-[13px] text-slate-700 leading-relaxed">
                <strong>This hostel is for {genderLabel}.</strong> I confirm that
                this matches my gender.
              </span>
            </label>

            <div className="mt-2.5 ml-7 flex items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider',
                  genderBadgeClasses(genderKey),
                )}
              >
                <User className="h-3 w-3" />
                Hostel gender: {genderBadgeText}
              </span>
            </div>
          </div>

          {needsRules ? (
            <div
              className={cn(
                'rounded-xl bg-white border p-3 transition',
                hasReadRules
                  ? 'border-slate-200 hover:border-sky-300'
                  : 'border-slate-200',
              )}
            >
              <label
                className={cn(
                  'flex items-start gap-3',
                  hasReadRules && !submitting
                    ? 'cursor-pointer'
                    : 'cursor-not-allowed',
                )}
              >
                <input
                  type="checkbox"
                  checked={rulesAccepted}
                  onChange={(e) => setRulesAccepted(e.target.checked)}
                  disabled={submitting || !hasReadRules}
                  className={cn(
                    'mt-0.5 h-4 w-4 rounded border-slate-300 shrink-0',
                    !hasReadRules && 'opacity-50',
                  )}
                />
                <span
                  className={cn(
                    'text-[13px] leading-relaxed',
                    hasReadRules ? 'text-slate-700' : 'text-slate-400',
                  )}
                >
                  <strong>
                    I have read and agree to follow the hostel rules.
                  </strong>
                  {!hasReadRules && (
                    <span className="block text-[11px] text-amber-700 mt-1 font-semibold">
                      Please open the rules below first — then you can tick this.
                    </span>
                  )}
                  <span className="mt-1.5 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        markRulesRead();
                        onViewRules();
                      }}
                      className="inline-flex items-center gap-1 text-[11.5px] font-bold text-sky-700 hover:text-sky-800"
                    >
                      <FileText className="h-3 w-3" /> View rules
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        markRulesRead();
                        onDownloadRules();
                      }}
                      className="inline-flex items-center gap-1 text-[11.5px] font-bold text-sky-700 hover:text-sky-800"
                    >
                      <Download className="h-3 w-3" /> Download / Print
                    </button>
                  </span>
                </span>
              </label>

              {!hasReadRules && (
                <div className="mt-2.5 ml-7 inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
                  <FileText className="h-2.5 w-2.5" />
                  Rules not yet viewed
                </div>
              )}
              {hasReadRules && (
                <div className="mt-2.5 ml-7 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  Rules viewed — you can tick now
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[12px] text-slate-600">
              No published rules — you can proceed directly.
            </div>
          )}
        </section>

        <div>
          <label className="label">Message (optional)</label>
          <textarea
            name="message"
            rows={2}
            className="input resize-none"
            placeholder="Any preferences?"
            disabled={submitting}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}
      </div>

      {/* Right summary */}
      <aside className="lg:col-span-2 bg-gradient-to-br from-slate-50 to-white p-5 sm:p-7 lg:sticky lg:top-0 h-fit">
        <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400 font-bold">
          Live summary
        </div>

        <div className="mt-3 rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          <SummaryLine
            icon={BedDouble}
            label="Room"
            value={
              selectedRoom
                ? `${selectedRoom.room_number} · ${selectedRoom.room_type}`
                : '—'
            }
          />
          <SummaryLine
            icon={Coins}
            label="Monthly rate"
            value={rate > 0 ? `${fmtMoney(rate)}/mo` : '—'}
          />
          {paymentStartDate && (
            <SummaryLine
              icon={CalendarDays}
              label="Payment starts"
              value={formatPaymentStartDate(paymentStartDate)}
            />
          )}
          <SummaryLine
            icon={Clock}
            label="Coverage"
            value={
              amountNum > 0 && rate > 0 ? (
                hasPartial ? (
                  <span>
                    <strong>
                      {fullMonths} full month{fullMonths === 1 ? '' : 's'}
                    </strong>
                    <br />
                    <span className="text-[11px] text-slate-500">
                      + {fmtMoney(partialRemainder)} of month {fullMonths + 1}
                    </span>
                    <br />
                    <span className="text-[11px] text-amber-600 font-semibold">
                      Balance {fmtMoney(lastMonthBalance)}
                    </span>
                  </span>
                ) : (
                  `${fullMonths} month${fullMonths === 1 ? '' : 's'}`
                )
              ) : (
                '—'
              )
            }
          />
        </div>

        <div className="mt-4 rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 p-4 text-white shadow-lg shadow-sky-500/20">
          <div className="text-[10px] uppercase tracking-widest font-bold opacity-90">
            You pay
          </div>
          <div className="mt-1 text-3xl font-extrabold tabular-nums">
            {amountNum > 0 ? fmtMoney(amountNum) : fmtMoney(minAmount || 0)}
          </div>
          <div className="mt-1 text-[11px] opacity-90">
            Min {fmtMoney(minAmount || 0)} · Max {fmtMoney(maxAmount || 0)}
          </div>
        </div>

        <ul className="mt-4 space-y-2 text-[12px] text-slate-600">
          {online ? (
            <>
              <li className="flex gap-2 items-start">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                Pay by Airtel Money, Mpamba, or card.
              </li>
              <li className="flex gap-2 items-start">
                <Clock className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                Room held while you complete payment.
              </li>
              <li className="flex gap-2 items-start">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                Receipt emailed and downloadable.
              </li>
            </>
          ) : (
            <>
              <li className="flex gap-2 items-start">
                <Upload className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                Pay offline, upload receipt, admin confirms.
              </li>
              <li className="flex gap-2 items-start">
                <Timer className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                Room held for {expiryDays} days pending confirmation.
              </li>
              <li className="flex gap-2 items-start">
                <MessageCircle className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                Send proof to admin via WhatsApp.
              </li>
            </>
          )}
        </ul>

        {onShowPaymentOptions && (
          <button
            type="button"
            onClick={onShowPaymentOptions}
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12px] font-bold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
          >
            <Landmark className="h-3.5 w-3.5" /> View payment accounts
          </button>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className={cn(
            'btn-primary w-full !py-3.5 !text-[14px] mt-5',
            !canSubmit && 'opacity-60',
          )}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Reserving…
            </>
          ) : online ? (
            <>
              <CreditCard className="h-4 w-4" /> Reserve &amp; Pay{' '}
              {amountNum > 0 ? fmtMoney(amountNum) : ''}
            </>
          ) : (
            <>
              <BedDouble className="h-4 w-4" /> Reserve room
            </>
          )}
        </button>

        <p className="mt-2 text-center text-[10.5px] text-slate-400">
          {online
            ? 'Secured by PayChangu · no card details stored'
            : 'Admin will confirm after you send proof of payment'}
        </p>
      </aside>
    </form>
  );
}

/* ============================================================
   REDIRECTING PANEL
   ============================================================ */

function RedirectingPanel() {
  return (
    <div className="p-12 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
      <h3 className="mt-5 text-xl font-extrabold text-slate-900">
        Redirecting to secure payment…
      </h3>
      <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
        You&apos;ll complete your payment on PayChangu via Airtel Money, Mpamba,
        or card.
      </p>
      <div className="mt-5 inline-flex items-center gap-2 text-[11px] text-slate-500">
        <Lock className="h-3 w-3 text-emerald-600" />
        Secure connection
      </div>
    </div>
  );
}

/* ============================================================
   RESERVED ONLINE PANEL
   ============================================================ */

function ReservedOnlinePanel({
  booking,
  onPay,
  error,
  paymentStartDate,
  onShowPaymentOptions,
}: {
  booking: BookingResponse;
  onPay: () => void;
  error: string;
  paymentStartDate: string;
  onShowPaymentOptions?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  return (
    <div className="p-5 sm:p-8 space-y-5">
      <div className="text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700">
          <Clock className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-xl font-extrabold text-slate-900">
          Room reserved!
        </h3>
        <p className="mt-2 text-sm text-slate-600">
          Complete payment to lock your bed. Held for{' '}
          <strong className="text-amber-800">~{booking.hours_left}h</strong>.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <SummaryLine
          icon={KeyRound}
          label="Booking code"
          value={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[15px] font-extrabold tracking-[0.15em] text-slate-900">
                {booking.booking_code}
              </span>
              <button
                type="button"
                onClick={copy}
                className="text-slate-400 hover:text-slate-700 text-[10px] font-bold uppercase tracking-wider"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          }
        />
        <SummaryLine
          icon={Coins}
          label="Amount due"
          value={
            <span className="text-[15px] font-extrabold text-emerald-700">
              {fmtMoney(booking.payment_amount ?? 0)}
            </span>
          }
        />
        {paymentStartDate && (
          <SummaryLine
            icon={CalendarDays}
            label="Payment starts"
            value={formatPaymentStartDate(paymentStartDate)}
          />
        )}
        {booking.semester?.name && (
          <SummaryLine
            icon={GraduationCap}
            label="Semester"
            value={
              <span>
                <strong className="text-slate-800">Current Semester</strong>
                <br />
                <span className="text-[11px] text-slate-500">
                  {booking.semester.start} — {booking.semester.end}
                </span>
              </span>
            }
          />
        )}
      </div>

      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 flex gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
          <Mail className="h-4 w-4" />
        </div>
        <div className="text-[12px] text-slate-700 leading-relaxed">
          We sent your booking code and payment link to your email.
        </div>
      </div>

      <button
        type="button"
        onClick={onPay}
        className="btn-primary w-full !py-3.5 !text-[14px]"
      >
        <CreditCard className="h-4 w-4" /> Pay Now to Confirm
      </button>

      {onShowPaymentOptions && (
        <button
          type="button"
          onClick={onShowPaymentOptions}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[12.5px] font-bold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
        >
          <Landmark className="h-3.5 w-3.5" /> View payment account numbers
        </button>
      )}

      <Link
        href={`/booking-status?token=${booking.access_token}`}
        className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-sky-700 hover:text-sky-800 py-1"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Pay later? Open your booking
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/* ============================================================
   RESERVED MANUAL PANEL
   ============================================================ */

function ReservedManualPanel({
  booking,
  state,
  error,
  whatsapp,
  expiryDays,
  details,
  paymentStartDate,
  gatewayMissing,
  onUpload,
  onShowPaymentOptions,
}: {
  booking: BookingResponse;
  state: 'reserved_manual' | 'uploading' | 'receipt_uploaded';
  error: string;
  whatsapp: string;
  expiryDays: number;
  details: PaymentDetails;
  paymentStartDate: string;
  gatewayMissing?: boolean;
  onUpload: (file: File, note: string) => void;
  onShowPaymentOptions?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [fileError, setFileError] = useState('');
  const [showAccounts, setShowAccounts] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  const whatsappMessage =
    `Hi, I've paid for booking ${booking.booking_code}. ` +
    `Amount: ${fmtMoney(booking.payment_amount ?? 0)}. ` +
    'Sending proof of payment now.';

  const waHref = createWhatsAppUrl(whatsappMessage, whatsapp);

  const isUploaded = state === 'receipt_uploaded';
  const isUploading = state === 'uploading';

  const showDetails = hasAnyDetails(details);

  return (
    <div className="p-5 sm:p-8 space-y-5">
      <div className="text-center">
        <div
          className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${
            isUploaded
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-amber-100 text-amber-700'
          }`}
        >
          {isUploaded ? (
            <FileCheck className="h-7 w-7" />
          ) : (
            <Clock className="h-7 w-7" />
          )}
        </div>
        <h3 className="mt-4 text-xl font-extrabold text-slate-900">
          {isUploaded
            ? 'Receipt received!'
            : 'Room reserved — payment pending'}
        </h3>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          {isUploaded
            ? "We've received your receipt. The admin will confirm your booking shortly."
            : 'Pay offline using the account details below, then upload your receipt to confirm your booking.'}
        </p>
      </div>

      {gatewayMissing && !isUploaded && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex gap-3">
          <AlertCircle className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
          <div className="text-[12px] text-amber-900 leading-relaxed">
            <strong>Online payment is enabled but not ready.</strong>{' '}
            The payment gateway key is missing on the server, so this
            booking will proceed through the offline review flow.
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <SummaryLine
          icon={KeyRound}
          label="Booking code"
          value={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[15px] font-extrabold tracking-[0.15em] text-slate-900">
                {booking.booking_code}
              </span>
              <button
                type="button"
                onClick={copy}
                className="text-slate-400 hover:text-slate-700 text-[10px] font-bold uppercase tracking-wider"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          }
        />
        <SummaryLine
          icon={Coins}
          label="Amount to pay"
          value={
            <span className="text-[15px] font-extrabold text-emerald-700">
              {fmtMoney(booking.payment_amount ?? 0)}
            </span>
          }
        />
        {paymentStartDate && (
          <SummaryLine
            icon={CalendarDays}
            label="Payment starts"
            value={formatPaymentStartDate(paymentStartDate)}
          />
        )}
      </div>

      {showDetails && (
        <section className="rounded-xl bg-slate-50 border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-slate-500" />
              <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                Payment accounts
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAccounts((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
              >
                {showAccounts ? (
                  <>Hide <ChevronUp className="h-3 w-3" /></>
                ) : (
                  <>Show <ChevronDown className="h-3 w-3" /></>
                )}
              </button>

              {onShowPaymentOptions && (
                <button
                  type="button"
                  onClick={onShowPaymentOptions}
                  className="text-[11px] font-bold text-sky-700 hover:text-sky-800"
                >
                  Enlarge
                </button>
              )}
            </div>
          </div>

          {showAccounts ? (
            <div className="mt-3">
              <PaymentDetailsBlock details={details} />
            </div>
          ) : (
            <p className="mt-2 text-[11px] text-slate-600 leading-relaxed">
              Click <strong>Show</strong> to view the accounts you should send
              your payment to.
            </p>
          )}
        </section>
      )}

      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex gap-3">
        <Timer className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-[12.5px] text-amber-900 leading-relaxed">
          <strong>Auto-cancellation after {expiryDays} days</strong> if not
          confirmed. The room will be released back to other students. A
          reminder email will be sent 24 hours before expiry.
        </div>
      </div>

      {waHref && !isUploaded && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex gap-3">
          <MessageCircle className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="text-[13px] font-bold text-emerald-900">
              Or send proof via WhatsApp
            </div>
            <p className="mt-1 text-[12px] text-emerald-800 leading-relaxed">
              Send your receipt screenshot/PDF to{' '}
              <strong>{whatsapp}</strong>, quoting code{' '}
              <strong>{booking.booking_code}</strong>.
            </p>
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-bold text-emerald-800 hover:text-emerald-900 underline"
            >
              Open WhatsApp
              <ArrowRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {!isUploaded && (
        <div className="space-y-3">
          <label className="block">
            <span className="label">Upload receipt</span>
            <div className="mt-1 flex items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 hover:border-sky-400 transition cursor-pointer">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                id="receipt-upload"
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  setFileError('');
                  if (!selected) {
                    setFile(null);
                    return;
                  }
                  if (selected.size > 5 * 1024 * 1024) {
                    setFile(null);
                    setFileError(
                      'The selected file is larger than 5 MB. Please choose a smaller file.',
                    );
                    event.target.value = '';
                    return;
                  }
                  setFile(selected);
                }}
                disabled={isUploading}
              />

              <label
                htmlFor="receipt-upload"
                className="cursor-pointer text-center"
              >
                <Upload className="mx-auto h-6 w-6 text-slate-400" />
                <div className="mt-1 text-[13px] font-semibold text-slate-700">
                  {file ? file.name : 'Click to select file'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  JPG, PNG, WEBP or PDF · max 5 MB
                </div>
              </label>
            </div>
          </label>

          {fileError && <p className="text-[12px] text-rose-600">{fileError}</p>}

          <div>
            <label className="label">Note (optional)</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Paid via Airtel Money at 14:32"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={isUploading}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (file) onUpload(file, note);
            }}
            disabled={isUploading || !file}
            className={cn(
              'btn-primary w-full !py-3.5 !text-[14px]',
              (isUploading || !file) && 'opacity-60',
            )}
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Uploading…
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" /> Upload receipt
              </>
            )}
          </button>
        </div>
      )}

      {isUploaded && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700" />
          <div className="mt-2 text-[14px] font-bold text-emerald-900">
            Receipt uploaded
          </div>
          <p className="mt-1 text-[12px] text-emerald-800">
            We&apos;ll notify you as soon as the admin confirms your payment.
          </p>
        </div>
      )}

      <Link
        href={`/booking-status?token=${booking.access_token}`}
        className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-sky-700 hover:text-sky-800 py-1"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Track your booking status
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/* ============================================================
   SHARED FIELD
   ============================================================ */

function Field({
  icon: Icon,
  label,
  hint,
  required,
  children,
}: {
  icon?: ElementType;
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="label">
        {Icon && <Icon className="inline h-3 w-3 mr-1" />}
        {label}
        {required && ' *'}
        {hint && (
          <span className="text-slate-400 font-normal normal-case">
            {' '}
            — {hint}
          </span>
        )}
      </label>
      {children}
    </div>
  );
}

/* ============================================================
   SHARED SUMMARY LINE
   ============================================================ */

function SummaryLine({
  icon: Icon,
  label,
  value,
}: {
  icon: ElementType;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-0.5">
          {label}
        </div>
        <div className="text-[13px] text-slate-800 font-semibold break-words">
          {value}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   PAYMENT ICON — admin-uploaded image with Lucide fallback
   ============================================================ */

function PaymentIcon({
  url,
  fallback: Fallback,
  alt,
}: {
  url: string;
  fallback: ElementType;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!url || failed) {
    return <Fallback className="h-4 w-4" />;
  }

  return (
    <img
      src={resolveIconUrl(url)}
      alt={alt}
      className="h-4 w-4 object-contain"
      onError={() => setFailed(true)}
    />
  );
}

/* ============================================================
   PAYMENT DETAILS BLOCK
   ============================================================ */

function PaymentDetailsBlock({ details }: { details: PaymentDetails }) {
  if (!hasAnyDetails(details)) return null;

  return (
    <div className="space-y-3">
      {details.bank_account_number && (
        <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-[12px]">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1.5 flex items-center gap-2">
            <PaymentIcon
              url={details.bank_icon}
              fallback={Landmark}
              alt="Bank"
            />
            Bank Transfer
          </div>
          {details.bank_name && <PayRow label="Bank" value={details.bank_name} />}
          {details.bank_account_name && (
            <PayRow label="Account Name" value={details.bank_account_name} />
          )}
          <PayRow
            label="Account Number"
            value={details.bank_account_number}
            copyable
          />
        </div>
      )}

      {details.airtel_money_number && (
        <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-[12px]">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1.5 flex items-center gap-2">
            <PaymentIcon
              url={details.airtel_icon}
              fallback={Smartphone}
              alt="Airtel Money"
            />
            Airtel Money
          </div>
          {details.airtel_money_name && (
            <PayRow label="Name" value={details.airtel_money_name} />
          )}
          <PayRow
            label="Number"
            value={details.airtel_money_number}
            copyable
          />
        </div>
      )}

      {details.mpamba_number && (
        <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-[12px]">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1.5 flex items-center gap-2">
            <PaymentIcon
              url={details.mpamba_icon}
              fallback={Phone}
              alt="TNM Mpamba"
            />
            TNM Mpamba
          </div>
          {details.mpamba_name && (
            <PayRow label="Name" value={details.mpamba_name} />
          )}
          <PayRow label="Number" value={details.mpamba_number} copyable />
        </div>
      )}
    </div>
  );
}

function PayRow({
  label,
  value,
  copyable,
}: {
  label: string;
  value: string;
  copyable?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  };

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-500">{label}</span>
      <span className="flex items-center gap-1">
        <span className="font-mono font-semibold text-slate-800">{value}</span>
        {copyable && (
          <button
            type="button"
            onClick={copy}
            className="rounded p-0.5 hover:bg-slate-100"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3 text-slate-400" />
            )}
          </button>
        )}
      </span>
    </div>
  );
}