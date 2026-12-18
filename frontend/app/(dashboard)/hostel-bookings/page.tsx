'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import {
  Search, RefreshCw, Eye, CheckCircle, XCircle, Clock, FileText,
  AlertCircle, Loader2, X, BedDouble, Download, ExternalLink,
  ShieldCheck, ShieldAlert, CalendarClock, Plus,
} from 'lucide-react';

/* ════════════════════════════════════════════════════════════════════
   TYPES
   ════════════════════════════════════════════════════════════════════ */

type TopUpRequest = {
  id: string;
  amount: number;
  note: string | null;
  status: 'pending' | 'confirmed' | 'rejected';
  created_at: string | null;
  receipt_uploaded: boolean;
};

type HostelBooking = {
  id: number;
  booking_code: string | null;
  reference: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  status: string;
  payment_status: string;
  payment_method: string;
  payment_amount: number;
  payment_currency: string;
  payment_proof: boolean;
  payment_proof_note: string | null;
  expires_at: string | null;
  hours_left: number | null;
  check_in: string | null;
  created_at: string | null;
  hostel: { id: number; name: string; slug: string } | null;
  room: { id: number; room_number: string; room_type: string } | null;
  top_ups?: TopUpRequest[];
  pending_top_up_count?: number;
};

type ApiResponse = { data?: HostelBooking[]; message?: string };

type ReceiptPreview = {
  url: string;
  downloadUrl: string;
  type: 'image' | 'pdf';
  mimeType: string;
  booking: HostelBooking;
  fileName: string;
  size: number;
  magicHex: string;
  isTopUp?: boolean;
  topUpAmount?: number;
};

type ConfirmAction = {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'success' | 'danger';
  onConfirm: () => Promise<void>;
};

/* ════════════════════════════════════════════════════════════════════
   HELPERS
   ════════════════════════════════════════════════════════════════════ */

const formatMoney = (amount: number, currency = 'MWK') => {
  const n = Number(amount || 0);
  try {
    return new Intl.NumberFormat('en-MW', {
      style: 'currency', currency, maximumFractionDigits: 0,
    }).format(n);
  } catch {
    return `${currency} ${n.toLocaleString()}`;
  }
};

const formatDate = (value: string | null) => {
  if (!value) return 'Not provided';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString();
};

const formatTimeLeft = (hours: number | null): string => {
  if (hours === null) return '';
  if (hours <= 0) return 'Expired';
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} left`;
  const days = Math.ceil(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} left`;
};

const getStatusClass = (status: string) => {
  switch (String(status || '').toLowerCase()) {
    case 'awaiting_confirmation': return 'bg-blue-100 text-blue-800';
    case 'pending':               return 'bg-amber-100 text-amber-800';
    case 'paid':
    case 'confirmed':             return 'bg-green-100 text-green-800';
    case 'cancelled':
    case 'failed':
    case 'rejected':              return 'bg-red-100 text-red-800';
    default:                      return 'bg-gray-100 text-gray-700';
  }
};

const getHeaderString = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(String).join(', ');
  if (v && typeof v === 'object' && 'toString' in v) return String(v);
  return '';
};

const readHeader = (headers: any, key: string): string => {
  if (!headers) return '';
  const lower = key.toLowerCase();
  if (typeof headers.get === 'function') {
    try {
      const v = headers.get(key) ?? headers.get(lower);
      if (v != null) return getHeaderString(v);
    } catch { /* ignore */ }
  }
  for (const k of [key, lower, key.replace(/\b\w/g, (c) => c.toUpperCase())]) {
    if (headers[k] != null) return getHeaderString(headers[k]);
  }
  return '';
};

const getFileNameFromHeader = (cd: string): string => {
  if (!cd) return '';
  const enc = cd.match(/filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i);
  if (enc?.[1]) {
    const v = enc[1].trim().replace(/^["']|["']$/g, '');
    try { return decodeURIComponent(v); } catch { return v; }
  }
  const norm = cd.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;]+)/i);
  return (norm?.[1] || norm?.[2] || '').trim();
};

/**
 * Strip leading ASCII whitespace (space, tab, LF, CR, form-feed) from
 * a byte array.
 *
 * A file uploaded / saved with a leading `\n` produces a JPEG whose
 * bytes start with `0a ff d8 ff e0` instead of `ff d8 ff e0`. Naive
 * magic-byte checks reject it even though the browser would happily
 * decode the rest of the stream. Stripping the whitespace fixes both
 * detection and display.
 */
const stripLeadingAsciiWhitespace = (bytes: Uint8Array): Uint8Array => {
  let i = 0;
  while (i < bytes.length && (
    bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a ||
    bytes[i] === 0x0d || bytes[i] === 0x0c
  )) i++;
  return i === 0 ? bytes : bytes.slice(i);
};

/**
 * Detect file format from magic bytes (caller must strip whitespace first).
 *
 * Images: strict offset-0 signature.
 * PDFs:   per ISO 32000-1 §7.5.2, "%PDF-" may appear anywhere in the
 *         first 1024 bytes — some generators prepend a newline.
 */
const detectFormat = (
  bytes: Uint8Array
): { mime: string; type: 'image' | 'pdf'; label: string } | null => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', type: 'image', label: 'JPEG' };
  }
  if (bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return { mime: 'image/png', type: 'image', label: 'PNG' };
  }
  if (bytes.length >= 6) {
    const head = String.fromCharCode(...bytes.slice(0, 6));
    if (head === 'GIF87a' || head === 'GIF89a') {
      return { mime: 'image/gif', type: 'image', label: 'GIF' };
    }
  }
  if (bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') {
    return { mime: 'image/webp', type: 'image', label: 'WEBP' };
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return { mime: 'image/bmp', type: 'image', label: 'BMP' };
  }

  const scanLimit = Math.min(bytes.length, 1024);
  for (let i = 0; i + 4 < scanLimit; i++) {
    if (bytes[i]     === 0x25 && bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 &&
        bytes[i + 4] === 0x2d) {
      return { mime: 'application/pdf', type: 'pdf', label: 'PDF' };
    }
  }

  return null;
};

const bytesToHex = (bytes: Uint8Array, count = 8): string =>
  Array.from(bytes.slice(0, count))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');

const bufferToDataUrl = (buffer: ArrayBuffer, mime: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const blob = new Blob([buffer], { type: mime });
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('FileReader did not return a string'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });

const getErrorMessage = async (error: unknown): Promise<string> => {
  const err = error as { message?: string; response?: { data?: unknown } };
  const data = err.response?.data;
  if (data instanceof ArrayBuffer) {
    try {
      const text = new TextDecoder().decode(data);
      try {
        const j = JSON.parse(text);
        return String(j.message || j.error || text);
      } catch {
        return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
      }
    } catch { /* ignore */ }
  }
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      try {
        const j = JSON.parse(text);
        return String(j.message || j.error || text);
      } catch {
        return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
      }
    } catch { /* ignore */ }
  }
  if (data && typeof data === 'object' && 'message' in data) {
    return String((data as { message?: unknown }).message || 'An unexpected error occurred.');
  }
  return err.message || 'An unexpected error occurred.';
};

const receiptKey = (bookingId: number, topUpId?: string): string =>
  topUpId ? `${bookingId}-${topUpId}` : String(bookingId);

/* ════════════════════════════════════════════════════════════════════
   PAGE
   ════════════════════════════════════════════════════════════════════ */

export default function HostelBookingsPage() {
  const [bookings, setBookings] = useState<HostelBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [receiptLoading, setReceiptLoading] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPreview | null>(null);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  /* ── Load ─────────────────────────────────────────────────── */
  const loadBookings = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');

      const res = await api.get('/public/admin/hostel-bookings/pending');
      const payload = res.data as HostelBooking[] | ApiResponse;

      let rows: HostelBooking[] = [];
      if (Array.isArray(payload)) rows = payload;
      else if (payload && Array.isArray(payload.data)) rows = payload.data;

      setBookings(rows);
    } catch (err: unknown) {
      console.error('Failed to load hostel bookings:', err);
      setError((await getErrorMessage(err)) ||
        'Unable to load hostel bookings. Please check your connection and permissions.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void loadBookings(); }, [loadBookings]);

  /* ── Filter ───────────────────────────────────────────────── */
  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const matchSearch = !q ||
        String(b.full_name    || '').toLowerCase().includes(q) ||
        String(b.email        || '').toLowerCase().includes(q) ||
        String(b.phone        || '').toLowerCase().includes(q) ||
        String(b.booking_code || '').toLowerCase().includes(q) ||
        String(b.reference    || '').toLowerCase().includes(q) ||
        String(b.hostel?.name || '').toLowerCase().includes(q) ||
        String(b.room?.room_number || '').toLowerCase().includes(q);

      const matchFilter =
        filter === 'all' ||
        (filter === 'receipt'  && b.status === 'awaiting_confirmation' && b.payment_proof) ||
        (filter === 'awaiting' && b.status === 'pending') ||
        (filter === 'topups'   && (b.pending_top_up_count ?? 0) > 0);

      return matchSearch && matchFilter;
    });
  }, [bookings, search, filter]);

  const receiptCount = bookings.filter(
    (b) => b.status === 'awaiting_confirmation' && b.payment_proof
  ).length;
  const awaitingCount = bookings.filter((b) => b.status === 'pending').length;
  const topUpCount = bookings.reduce((sum, b) => sum + (b.pending_top_up_count ?? 0), 0);

  const closeReceipt = useCallback(() => setReceipt(null), []);

  /* ══════════════════════════════════════════════════════════════
     VIEW RECEIPT — handles both initial and top-up receipts
     ══════════════════════════════════════════════════════════════ */
  const viewReceipt = async (booking: HostelBooking, topUpId?: string) => {
    try {
      const key = receiptKey(booking.id, topUpId);
      setReceiptLoading(key);
      setError('');

      const url = topUpId
        ? `/public/admin/hostel-bookings/${booking.id}/top-up/${topUpId}/receipt`
        : `/public/admin/hostel-bookings/${booking.id}/receipt`;

      const response = await api.get(url, { responseType: 'arraybuffer' });

      let buffer: ArrayBuffer;
      if (response.data instanceof ArrayBuffer) {
        buffer = response.data;
      } else if (response.data instanceof Blob) {
        buffer = await response.data.arrayBuffer();
      } else {
        throw new Error('Unexpected response type from server.');
      }

      if (buffer.byteLength === 0) {
        throw new Error('The uploaded receipt is empty or unavailable.');
      }

      /* ── Strip leading whitespace (fixes `0a ff d8 ff e0…`) ──── */
      const rawBytes = new Uint8Array(buffer);
      const bytes = stripLeadingAsciiWhitespace(rawBytes);

      /* Rebuild a clean ArrayBuffer for the browser so <img>/<iframe>
         receive a byte-perfect image. */
      const cleanBuffer: ArrayBuffer =
        bytes.length === rawBytes.length
          ? buffer
          : bytes.slice().buffer;

      /* ── Headers ─────────────────────────────────────────────── */
      const contentType        = readHeader(response.headers, 'content-type');
      const contentDisposition = readHeader(response.headers, 'content-disposition');
      const fileName           = getFileNameFromHeader(contentDisposition);

      console.log('[receipt] download diagnostics', {
        bookingId: booking.id,
        topUpId: topUpId ?? null,
        sizeBytes: cleanBuffer.byteLength,
        bytesStripped: rawBytes.length - bytes.length,
        contentType,
        fileName,
        magicHex: bytesToHex(bytes, 8),
      });

      /* ── JSON/HTML error surface ─────────────────────────────── */
      const ctLower = contentType.toLowerCase();
      if (ctLower.includes('application/json') || ctLower.includes('text/html')) {
        const text = new TextDecoder().decode(bytes);
        let message = text;
        try {
          const j = JSON.parse(text);
          message = j.message || j.error || text;
        } catch {
          message = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        }
        throw new Error(message || 'The server could not retrieve this receipt.');
      }

      /* ── Detect format from the CLEAN bytes ──────────────────── */
      const detected = detectFormat(bytes);

      if (!detected) {
        const hex = bytesToHex(bytes, 8);
        console.error('[receipt] unknown file format — first 8 bytes:', hex);
        throw new Error(
          `The uploaded file is not a valid image or PDF. First bytes: ${hex}. ` +
          `Ask the applicant to re-upload the receipt.`
        );
      }

      /* ── Build a data URL from the CLEAN buffer ──────────────── */
      const dataUrl = await bufferToDataUrl(cleanBuffer, detected.mime);

      console.log('[receipt] data URL created', {
        prefix: dataUrl.slice(0, 60),
        length: dataUrl.length,
        mime: detected.mime,
      });

      let topUpAmount: number | undefined;
      if (topUpId) {
        const found = (booking.top_ups ?? []).find((t) => t.id === topUpId);
        topUpAmount = found?.amount;
      }

      setReceipt({
        url: dataUrl,
        downloadUrl: dataUrl,
        type: detected.type,
        mimeType: detected.mime,
        booking,
        fileName:
          fileName ||
          `receipt-${booking.booking_code || booking.id}${topUpId ? '-topup' : ''}.${
            detected.type === 'pdf' ? 'pdf' : detected.mime.split('/')[1]
          }`,
        size: cleanBuffer.byteLength,
        magicHex: bytesToHex(bytes, 8),
        isTopUp: !!topUpId,
        topUpAmount,
      });
    } catch (err: unknown) {
      console.error('Receipt loading error:', err);

      const status = (err as any)?.response?.status;
      if (status === 404) {
        setError('This booking does not have a receipt uploaded yet, or the file could not be located in storage.');
      } else if (status === 403) {
        setError('You do not have permission to view this receipt.');
      } else if (status === 415) {
        setError('The uploaded file is not a valid image or PDF. Please ask the applicant to re-upload.');
      } else {
        setError((await getErrorMessage(err)) || 'Unable to open the payment receipt.');
      }
    } finally {
      setReceiptLoading(null);
    }
  };

  /* ── Confirm modal trigger ────────────────────────────────── */
  const requestConfirm = (booking: HostelBooking) => {
    const ref = booking.booking_code || booking.reference || String(booking.id);
    const isPaid = booking.payment_status === 'paid';
    const pendingTopUps = (booking.top_ups ?? []).filter((t) => t.status === 'pending');
    const topUpTotal = pendingTopUps.reduce((sum, t) => sum + t.amount, 0);

    if (isPaid && pendingTopUps.length > 0) {
      setConfirmAction({
        title: `Confirm top-up${pendingTopUps.length > 1 ? 's' : ''} for ${ref}?`,
        message: `This will add ${formatMoney(topUpTotal, booking.payment_currency)} ` +
          `to ${booking.full_name}'s balance. The student's ledger will be extended.`,
        confirmLabel: `Confirm ${pendingTopUps.length} top-up${pendingTopUps.length > 1 ? 's' : ''}`,
        variant: 'success',
        onConfirm: async () => {
          await api.post(`/public/admin/hostel-bookings/${booking.id}/confirm`);
          setSuccess(`Top-up confirmed for booking ${ref}.`);
          closeReceipt();
          await loadBookings(true);
        },
      });
      return;
    }

    setConfirmAction({
      title: `Approve booking ${ref}?`,
      message: `Confirm payment from ${booking.full_name} for ` +
        `${formatMoney(booking.payment_amount, booking.payment_currency)}. ` +
        `The room will be allocated and the student will appear in Hostel Management.`,
      confirmLabel: 'Approve & allocate',
      variant: 'success',
      onConfirm: async () => {
        await api.post(`/public/admin/hostel-bookings/${booking.id}/confirm`);
        setSuccess(`Booking ${ref} has been approved and the room allocated.`);
        closeReceipt();
        await loadBookings(true);
      },
    });
  };

  /* ── Reject modal trigger (initial booking only) ──────────── */
  const requestReject = (booking: HostelBooking) => {
    const ref = booking.booking_code || booking.reference || String(booking.id);
    setConfirmAction({
      title: `Reject booking ${ref}?`,
      message: `The room will be released back to other students. ` +
        `${booking.full_name} will receive a rejection email.`,
      confirmLabel: 'Reject booking',
      variant: 'danger',
      onConfirm: async () => {
        await api.post(`/public/admin/hostel-bookings/${booking.id}/reject`);
        setSuccess(`Booking ${ref} has been rejected. The room is now available.`);
        closeReceipt();
        await loadBookings(true);
      },
    });
  };

  /* ── Reject top-up modal trigger ──────────────────────────── */
  const requestRejectTopUp = (booking: HostelBooking, topUp: TopUpRequest) => {
    const ref = booking.booking_code || booking.reference || String(booking.id);
    setConfirmAction({
      title: 'Reject top-up?',
      message: `Reject ${formatMoney(topUp.amount, booking.payment_currency)} top-up ` +
        `for booking ${ref}? The student will be notified.`,
      confirmLabel: 'Reject top-up',
      variant: 'danger',
      onConfirm: async () => {
        await api.post(`/public/admin/hostel-bookings/${booking.id}/top-up/${topUp.id}/reject`);
        setSuccess(`Top-up rejected for booking ${ref}.`);
        await loadBookings(true);
      },
    });
  };

  /* ── Run confirm action ───────────────────────────────────── */
  const runConfirm = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    setError('');
    setSuccess('');
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } catch (err: unknown) {
      setError((await getErrorMessage(err)) || 'Action failed.');
    } finally {
      setConfirmBusy(false);
    }
  };

  /* ── Esc closes modals ────────────────────────────────────── */
  useEffect(() => {
    if (!receipt && !confirmAction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || confirmBusy) return;
      if (confirmAction) setConfirmAction(null);
      else closeReceipt();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [receipt, confirmAction, confirmBusy, closeReceipt]);

  /* ══════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════ */
  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Hostel Bookings</h1>
          <p className="mt-1 text-sm text-gray-500">
            Review payment receipts and manage hostel booking applications.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadBookings(true)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Banners */}
      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <p className="min-w-0 flex-1 break-words">{error}</p>
          <button onClick={() => setError('')} aria-label="Dismiss"><X size={17} /></button>
        </div>
      )}
      {success && (
        <div className="flex items-start gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          <CheckCircle size={18} className="mt-0.5 shrink-0" />
          <p className="min-w-0 flex-1">{success}</p>
          <button onClick={() => setSuccess('')} aria-label="Dismiss"><X size={17} /></button>
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total awaiting review" value={bookings.length} icon={BedDouble} tone="gray" />
        <StatCard label="Receipts submitted"    value={receiptCount}    icon={FileText}  tone="blue" />
        <StatCard label="Awaiting payment"      value={awaitingCount}   icon={Clock}     tone="amber" />
        <StatCard label="Pending top-ups"       value={topUpCount}      icon={Plus}      tone="purple" />
      </div>

      {/* Search + filter */}
      <div className="rounded-xl border bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, booking code, email, hostel or room..."
              className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="all">All bookings</option>
            <option value="receipt">Receipts submitted</option>
            <option value="awaiting">Awaiting payment</option>
            <option value="topups">Has pending top-ups</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border bg-white">
          <div className="flex items-center gap-3 text-gray-500">
            <Loader2 className="animate-spin" size={22} />
            Loading hostel bookings...
          </div>
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="rounded-xl border bg-white px-6 py-16 text-center">
          <BedDouble className="mx-auto text-gray-300" size={42} />
          <h3 className="mt-4 font-semibold text-gray-800">No bookings found</h3>
          <p className="mt-1 text-sm text-gray-500">
            {search || filter !== 'all'
              ? 'Try changing your search or filter.'
              : 'There are currently no hostel bookings awaiting review.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-4">Applicant</th>
                  <th className="px-5 py-4">Hostel / Room</th>
                  <th className="px-5 py-4">Payment</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Submitted</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredBookings.map((booking) => {
                  const isPaid = booking.payment_status === 'paid';
                  const pendingTopUps = (booking.top_ups ?? []).filter((t) => t.status === 'pending');
                  const topUps = booking.top_ups ?? [];

                  return (
                    <tr key={booking.id} className="hover:bg-gray-50 align-top">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">{booking.full_name}</p>
                        <p className="mt-1 text-xs text-gray-500">{booking.email}</p>
                        {booking.phone && <p className="text-xs text-gray-500">{booking.phone}</p>}
                        <p className="text-xs text-gray-500">
                          {booking.booking_code || booking.reference || 'No reference'}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-800">
                          {booking.hostel?.name || 'Unknown hostel'}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          Room {booking.room?.room_number || 'Not assigned'}
                        </p>
                        {booking.room?.room_type && (
                          <p className="text-xs capitalize text-gray-500">
                            {booking.room.room_type.replaceAll('_', ' ')}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">
                          {formatMoney(booking.payment_amount, booking.payment_currency || 'MWK')}
                        </p>
                        <p className="mt-1 text-xs capitalize text-gray-500">
                          {booking.payment_method || 'Not specified'}
                        </p>
                        {booking.payment_proof && (
                          <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                            <FileText size={13} /> Receipt uploaded
                          </span>
                        )}

                        {topUps.length > 0 && (
                          <div className="mt-2 space-y-1.5 border-t border-gray-100 pt-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                              Top-ups ({topUps.length})
                            </p>
                            {topUps.map((t) => {
                              const key = receiptKey(booking.id, t.id);
                              const isLoading = receiptLoading === key;
                              const tone =
                                t.status === 'confirmed' ? 'text-green-700 bg-green-50' :
                                t.status === 'rejected'  ? 'text-red-700 bg-red-50' :
                                                            'text-amber-700 bg-amber-50';
                              return (
                                <div
                                  key={t.id}
                                  className="flex items-center gap-2 rounded-md bg-gray-50 px-2 py-1.5 text-xs"
                                >
                                  <span className="font-semibold text-gray-900 tabular-nums">
                                    {formatMoney(t.amount, booking.payment_currency || 'MWK')}
                                  </span>
                                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase ${tone}`}>
                                    {t.status}
                                  </span>
                                  <div className="ml-auto flex items-center gap-1">
                                    {t.receipt_uploaded && (
                                      <button
                                        type="button"
                                        onClick={() => void viewReceipt(booking, t.id)}
                                        disabled={isLoading}
                                        title="View top-up receipt"
                                        className="rounded-md border border-gray-300 bg-white p-1 text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                                      >
                                        {isLoading
                                          ? <Loader2 size={13} className="animate-spin" />
                                          : <Eye size={13} />}
                                      </button>
                                    )}
                                    {t.status === 'pending' && (
                                      <button
                                        type="button"
                                        onClick={() => requestRejectTopUp(booking, t)}
                                        title="Reject top-up"
                                        className="rounded-md bg-red-600 p-1 text-white hover:bg-red-700"
                                      >
                                        <XCircle size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusClass(booking.status)}`}>
                          {String(booking.status || 'unknown').replaceAll('_', ' ')}
                        </span>
                        {booking.hours_left !== null && !isPaid && (
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-gray-500">
                            <CalendarClock size={12} />
                            {formatTimeLeft(booking.hours_left)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-gray-600">{formatDate(booking.created_at)}</td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          {booking.payment_proof && (
                            <button
                              type="button"
                              onClick={() => void viewReceipt(booking)}
                              disabled={receiptLoading === receiptKey(booking.id)}
                              title="View receipt"
                              className="rounded-lg border border-gray-300 p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                            >
                              {receiptLoading === receiptKey(booking.id)
                                ? <Loader2 size={17} className="animate-spin" />
                                : <Eye size={17} />}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => requestConfirm(booking)}
                            disabled={
                              !(
                                (booking.status === 'awaiting_confirmation' && booking.payment_proof)
                                || (isPaid && pendingTopUps.length > 0)
                              )
                            }
                            title={
                              isPaid && pendingTopUps.length > 0
                                ? `Approve ${pendingTopUps.length} top-up${pendingTopUps.length > 1 ? 's' : ''}`
                                : 'Approve booking'
                            }
                            className="rounded-lg bg-green-600 p-2 text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <CheckCircle size={17} />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestReject(booking)}
                            disabled={isPaid}
                            title={isPaid ? 'Paid bookings cannot be rejected' : 'Reject booking'}
                            className="rounded-lg bg-red-600 p-2 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <XCircle size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ RECEIPT MODAL ══════════════════════════════════════ */}
      {receipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
          onClick={(e) => { if (e.target === e.currentTarget) closeReceipt(); }}
        >
          <div className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b p-4">
              <div className="min-w-0">
                <h2 className="font-semibold text-gray-900">
                  {receipt.isTopUp ? 'Top-up Receipt' : 'Payment Receipt'}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {receipt.booking.full_name} ·{' '}
                  {receipt.booking.booking_code || receipt.booking.reference || ''}
                  {receipt.isTopUp && receipt.topUpAmount && (
                    <> · {formatMoney(receipt.topUpAmount, receipt.booking.payment_currency || 'MWK')}</>
                  )}
                </p>
              </div>
              <div className="ml-3 flex shrink-0 items-center gap-2">
                <a
                  href={receipt.downloadUrl}
                  download={receipt.fileName}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  <Download size={16} />
                  <span className="hidden sm:inline">Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const w = window.open();
                    if (w) {
                      w.document.title = receipt.fileName;
                      if (receipt.type === 'image') {
                        const img = w.document.createElement('img');
                        img.src = receipt.url;
                        img.style.maxWidth = '100%';
                        w.document.body.style.margin = '0';
                        w.document.body.appendChild(img);
                      } else {
                        const iframe = w.document.createElement('iframe');
                        iframe.src = receipt.url;
                        iframe.style.cssText = 'width:100vw;height:100vh;border:0;';
                        w.document.body.style.margin = '0';
                        w.document.body.appendChild(iframe);
                      }
                    }
                  }}
                  className="rounded-lg border border-gray-300 p-2 text-gray-600 hover:bg-gray-100"
                  title="Open in new tab"
                  aria-label="Open in new tab"
                >
                  <ExternalLink size={17} />
                </button>
                <button
                  type="button"
                  onClick={closeReceipt}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                  aria-label="Close receipt"
                >
                  <X size={21} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto bg-gray-100 p-3 sm:p-5">
              {receipt.type === 'pdf' ? (
                <iframe
                  src={receipt.url}
                  title="Payment receipt"
                  className="h-[70vh] w-full rounded-lg border bg-white"
                />
              ) : (
                <div className="flex min-h-[250px] items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={receipt.url}
                    alt={`Payment receipt for ${receipt.booking.full_name}`}
                    className="mx-auto block max-h-[75vh] max-w-full rounded-lg object-contain"
                    onError={() => {
                      console.error('[receipt] <img> onError — diagnostic info:', {
                        mimeType: receipt.mimeType,
                        sizeBytes: receipt.size,
                        magicHex: receipt.magicHex,
                        dataUrlPrefix: receipt.url.slice(0, 80),
                        dataUrlLength: receipt.url.length,
                      });
                      setError(
                        `The receipt file could not be displayed (${receipt.fileName}, ` +
                        `${Math.round(receipt.size / 1024)} KB, ${receipt.mimeType}). ` +
                        `This is usually a Content-Security-Policy issue. Use the Download button ` +
                        `above to save and view the file locally.`
                      );
                    }}
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 border-t p-4">
              <p className="text-sm text-gray-600">
                <strong>Applicant note:</strong>{' '}
                {receipt.booking.payment_proof_note || 'No note provided.'}
              </p>
              <p className="text-sm text-gray-600">
                <strong>Payment method:</strong>{' '}
                <span className="capitalize">
                  {receipt.booking.payment_method || 'Not specified'}
                </span>
              </p>
              <p className="text-sm text-gray-600">
                <strong>Amount:</strong>{' '}
                {formatMoney(receipt.booking.payment_amount, receipt.booking.payment_currency || 'MWK')}
              </p>
              <p className="text-xs text-gray-400">
                File: {receipt.fileName} · {Math.round(receipt.size / 1024)} KB · {receipt.mimeType} · first bytes: {receipt.magicHex}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ══ CONFIRM MODAL ══════════════════════════════════════ */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !confirmBusy) setConfirmAction(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
                  confirmAction.variant === 'success'
                    ? 'bg-green-100 text-green-700'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                {confirmAction.variant === 'success'
                  ? <ShieldCheck size={20} />
                  : <ShieldAlert size={20} />}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-bold text-gray-900">
                  {confirmAction.title}
                </h3>
                <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                  {confirmAction.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                disabled={confirmBusy}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runConfirm()}
                disabled={confirmBusy}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                  confirmAction.variant === 'success'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {confirmBusy && <Loader2 size={14} className="animate-spin" />}
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
   SMALL SUB-COMPONENTS
   ════════════════════════════════════════════════════════════════════ */

function StatCard({
  label, value, icon: Icon, tone,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
  tone: 'gray' | 'blue' | 'amber' | 'purple';
}) {
  const toneCls = {
    gray:   { icon: 'text-gray-400',   value: 'text-gray-900' },
    blue:   { icon: 'text-blue-500',   value: 'text-blue-700' },
    amber:  { icon: 'text-amber-500',  value: 'text-amber-600' },
    purple: { icon: 'text-purple-500', value: 'text-purple-700' },
  }[tone];

  return (
    <div className="rounded-xl border bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-500">{label}</p>
        <Icon className={toneCls.icon} size={21} />
      </div>
      <p className={`mt-2 text-3xl font-bold ${toneCls.value}`}>{value}</p>
    </div>
  );
}