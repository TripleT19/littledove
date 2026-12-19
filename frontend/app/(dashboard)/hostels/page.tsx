'use client';

import { useEffect, useState, useCallback, useMemo, useRef, useLayoutEffect } from 'react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { ResponsiveTabs } from '@/components/ResponsiveTabs';
import { getUser, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Search, Plus, Trash2, Home, Bed, Users,
  MoreVertical, Filter, X, HelpCircle, Wallet, DollarSign, Building2,
  Calendar, CreditCard, Eye, LogOut, AtSign, AlertTriangle,
  Pencil, Archive, ArchiveRestore, DoorOpen, Sparkles, Layers,
  TrendingUp, Clock, CircleDollarSign, PiggyBank, CalendarClock,
  FileText, Download, ExternalLink, CheckCircle, XCircle,
  ShieldCheck, ShieldAlert,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════ */

interface HostelRoom {
  id: number;
  hostel_id: number;
  hostel_name?: string;
  room_number: string;
  room_type: string;
  capacity: number;
  active_occupants: number;
  available_beds: number;
  amount_per_bed_per_month: number;
  status: 'available' | 'full';
}

interface Hostel {
  id: number;
  name: string;
  gender: 'male' | 'female' | 'mixed';
  is_active: boolean;
  outlet_id: number;
  outlet_name?: string;
  total_rooms: number;
  total_beds: number;
  occupied_beds: number;
  rooms: HostelRoom[];
}

interface Occupant {
  id: number;
  user_id: number | null;
  user_name: string;
  user_username: string | null;
  room_id: number;
  room_number: string;
  hostel_id: number;
  hostel_name: string;
  check_in: string;
  check_out: string | null;
  payment_start_date: string | null;
  payment_start_month: string | null;
  earliest_unpaid_month: string | null;
  is_billable: boolean;
  is_active: boolean;
  amount_per_bed_per_month: number;
  current_month: string;
  paid_this_month: number;
  prepaid_total: number;
  prepaid_applied: number;
  prepaid_remaining: number;
  prepaid_months_count: number;
  balance_this_month: number;
  total_paid: number;
  paid_months_count: number;
}

interface Payment {
  id: number;
  amount: number;
  period_month: string;
  payment_date: string;
  payment_method: string;
  reference: string | null;
  notes: string | null;
  recorder: { id: number; full_name: string } | null;
}

interface MonthlyBreakdown {
  month: string;
  charge: number;
  paid: number;
  balance: number;
  is_future: boolean;
}

interface OccupantDetail extends Occupant {
  payments: Payment[];
  monthly_breakdown: MonthlyBreakdown[];
}

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary' | 'warning';
  onConfirm: () => Promise<void> | void;
}

interface HostelFinancials {
  expected: number;
  received: number;
  outstanding: number;
  prepaid: number;
  prepaidMonths: number;
  occupantCount: number;
}

interface TopUpRequest {
  id: string;
  amount: number;
  note: string | null;
  status: 'pending' | 'confirmed' | 'rejected';
  created_at: string | null;
  receipt_uploaded: boolean;
}

interface HostelBooking {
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
}

interface ReceiptPreview {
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
}

type Tab = 'occupants' | 'hostels' | 'rooms' | 'bookings';

interface DraftStudent {
  name: string;
  room_id: number | '';
  notes: string;
}

/* ══════════════════════════════════════════════════════════════════
   HELPERS
   ══════════════════════════════════════════════════════════════════ */

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile Money',
  bank: 'Bank Transfer',
  voucher: 'Voucher',
};

const GLOBAL_PAYMENT_START_KEY = 'littledove_payment_start_date';

const monthLabel = (iso: string): string => {
  try {
    return new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
};

const isFutureMonth = (iso: string): boolean => {
  try {
    const d = new Date(iso);
    const n = new Date();
    return d > new Date(n.getFullYear(), n.getMonth() + 1, 0);
  } catch {
    return false;
  }
};

const currentMonthStart = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const monthStartOffset = (months: number): string => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const getBookingStatusClass = (status: string): string => {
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

const formatTimeLeft = (hours: number | null): string => {
  if (hours === null) return '';
  if (hours <= 0) return 'Expired';
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} left`;
  const days = Math.ceil(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} left`;
};

const readHeader = (headers: any, key: string): string => {
  if (!headers) return '';
  const lower = key.toLowerCase();
  if (typeof headers.get === 'function') {
    try {
      const v = headers.get(key) ?? headers.get(lower);
      if (v != null) return String(v);
    } catch { /* ignore */ }
  }
  for (const k of [key, lower]) {
    if (headers[k] != null) return String(headers[k]);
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

const stripLeadingAsciiWhitespace = (bytes: Uint8Array): Uint8Array => {
  let i = 0;
  while (
    i < bytes.length && (
      bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a ||
      bytes[i] === 0x0d || bytes[i] === 0x0c
    )
  ) i++;
  return i === 0 ? bytes : bytes.slice(i);
};

const detectFormat = (bytes: Uint8Array): { mime: string; type: 'image' | 'pdf'; label: string } | null => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', type: 'image', label: 'JPEG' };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', type: 'image', label: 'PNG' };
  }
  if (bytes.length >= 6) {
    const head = String.fromCharCode(...bytes.slice(0, 6));
    if (head === 'GIF87a' || head === 'GIF89a') {
      return { mime: 'image/gif', type: 'image', label: 'GIF' };
    }
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    return { mime: 'image/webp', type: 'image', label: 'WEBP' };
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return { mime: 'image/bmp', type: 'image', label: 'BMP' };
  }
  const scanLimit = Math.min(bytes.length, 1024);
  for (let i = 0; i + 4 < scanLimit; i++) {
    if (
      bytes[i] === 0x25 && bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      return { mime: 'application/pdf', type: 'pdf', label: 'PDF' };
    }
  }
  return null;
};

const bytesToHex = (bytes: Uint8Array, count = 8): string =>
  Array.from(bytes.slice(0, count)).map((b) => b.toString(16).padStart(2, '0')).join(' ');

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

const receiptKey = (bookingId: number, topUpId?: string): string =>
  topUpId ? `${bookingId}-${topUpId}` : String(bookingId);

/* ══════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════ */

export default function HostelsPage() {
  const [me, setMe] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>('occupants');

  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [occupants, setOccupants] = useState<Occupant[]>([]);
  const [outlets, setOutlets] = useState<any[]>([]);
  const [bookings, setBookings] = useState<HostelBooking[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [hostelFilter, setHostelFilter] = useState<number | 'all'>('all');
  const [balanceOnly, setBalanceOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingFilter, setBookingFilter] = useState<string>('all');

  const [selectedRoomIds, setSelectedRoomIds] = useState<Set<number>>(new Set());

  const [editingHostel, setEditingHostel] = useState<any | null>(null);
  const [editingRoom, setEditingRoom] = useState<any | null>(null);
  const [bulkGenerating, setBulkGenerating] = useState<any | null>(null);
  const [creatingOccupants, setCreatingOccupants] = useState<{
    hostel_id: number | '';
    check_in: string;
    students: DraftStudent[];
  } | null>(null);
  const [settingPaymentStart, setSettingPaymentStart] = useState<{ payment_start_date: string } | null>(null);

  const [paying, setPaying] = useState<Occupant | null>(null);
  const [viewing, setViewing] = useState<OccupantDetail | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [receipt, setReceipt] = useState<ReceiptPreview | null>(null);
  const [receiptLoading, setReceiptLoading] = useState<string | null>(null);
  const [bookingConfirm, setBookingConfirm] = useState<ConfirmAction | null>(null);
  const [bookingConfirmBusy, setBookingConfirmBusy] = useState(false);

  const [paymentStartDate, setPaymentStartDate] = useState<string>(() => {
    if (typeof window === 'undefined') return '2024-01-01';
    return localStorage.getItem(GLOBAL_PAYMENT_START_KEY) || currentMonthStart();
  });

  const canManagePaymentStart = !!(me && ['admin', 'coo', 'manager'].includes(me.role));

  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);
  }, []);

  /* ── Load payment start date: backend first, then cache, then derive ── */
  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/public/admin/settings');
        const serverDate = data?.hostel_payment_start_date;
        if (serverDate && String(serverDate).trim() !== '') {
          setPaymentStartDate(serverDate);
          if (typeof window !== 'undefined') {
            localStorage.setItem(GLOBAL_PAYMENT_START_KEY, serverDate);
          }
          return;
        }
      } catch { /* fall through */ }

      if (typeof window === 'undefined') return;
      const cached = localStorage.getItem(GLOBAL_PAYMENT_START_KEY);
      if (cached) { setPaymentStartDate(cached); return; }

      const dates = occupants.map((o) => o.payment_start_month).filter((d): d is string => !!d);
      if (dates.length === 0) return;
      const counts: Record<string, number> = {};
      dates.forEach((d) => (counts[d] = (counts[d] || 0) + 1));
      const mostCommon = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      localStorage.setItem(GLOBAL_PAYMENT_START_KEY, mostCommon);
      setPaymentStartDate(mostCommon);
    })();
  }, [occupants]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [hostelsRes, occupantsRes, outletsRes, bookingsRes] = await Promise.all([
        api.get('/hostel-management', { params: { include_archived: showArchived ? 1 : 0 } })
          .catch(() => ({ data: [] })),
        api.get('/hostel-management/occupants').catch(() => ({ data: [] })),
        api.get('/outlets').catch(() => ({ data: [] })),
        api.get('/public/admin/hostel-bookings/pending').catch(() => ({ data: [] })),
      ]);
      setHostels(Array.isArray(hostelsRes.data) ? hostelsRes.data : (hostelsRes.data?.data ?? []));
      setOccupants(Array.isArray(occupantsRes.data) ? occupantsRes.data : (occupantsRes.data?.data ?? []));
      setOutlets(Array.isArray(outletsRes.data) ? outletsRes.data : (outletsRes.data?.data ?? []));
      setBookings(Array.isArray(bookingsRes.data) ? bookingsRes.data : (bookingsRes.data?.data ?? []));
      setSelectedRoomIds(new Set());
    } catch {
      toast.error('Failed to load hostel data');
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => { load(); }, [load]);

  const money = fmtMoney;
  const num = fmtNum;

  const allRooms = useMemo(
    () => hostels.flatMap((h) => h.rooms.map((r) => ({ ...r, hostel_name: h.name }))),
    [hostels],
  );

  const hostelFinancials = useMemo(() => {
    const map: Record<number, HostelFinancials> = {};
    hostels.forEach((h) => {
      map[h.id] = {
        expected: 0,
        received: 0,
        outstanding: 0,
        prepaid: 0,
        prepaidMonths: 0,
        occupantCount: 0,
      };
    });
    occupants.forEach((o) => {
      const bucket = map[o.hostel_id];
      if (!bucket) return;
      if (o.is_billable !== false) {
        bucket.expected += Number(o.amount_per_bed_per_month ?? 0);
        bucket.received += Number(o.paid_this_month ?? 0);
        bucket.outstanding += Number(o.balance_this_month ?? 0);
      }
      bucket.prepaid += Number(o.prepaid_remaining ?? 0);
      bucket.prepaidMonths += Number(o.prepaid_months_count ?? 0);
      bucket.occupantCount += 1;
    });
    return map;
  }, [hostels, occupants]);

  const filteredOccupants = useMemo(() => {
    let result = [...occupants];
    if (hostelFilter !== 'all') result = result.filter((o) => o.hostel_id === hostelFilter);
    if (balanceOnly) result = result.filter((o) => Number(o.balance_this_month) > 0);
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter((o) =>
        o.user_name.toLowerCase().includes(q) ||
        (o.user_username || '').toLowerCase().includes(q) ||
        o.room_number.toLowerCase().includes(q) ||
        o.hostel_name.toLowerCase().includes(q),
      );
    }
    return result;
  }, [occupants, hostelFilter, balanceOnly, search]);

  const filteredRooms = useMemo(() => {
    let result = [...allRooms];
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter((r) =>
        r.room_number.toLowerCase().includes(q) ||
        (r.hostel_name || '').toLowerCase().includes(q) ||
        r.room_type.toLowerCase().includes(q),
      );
    }
    return result;
  }, [allRooms, search]);

  const filteredBookings = useMemo(() => {
    let result = [...bookings];
    if (bookingFilter === 'receipt') result = result.filter((b) => b.status === 'awaiting_confirmation' && b.payment_proof);
    if (bookingFilter === 'awaiting') result = result.filter((b) => b.status === 'pending');
    if (bookingFilter === 'topups') result = result.filter((b) => (b.pending_top_up_count ?? 0) > 0);
    const q = bookingSearch.trim().toLowerCase();
    if (q) {
      result = result.filter((b) =>
        String(b.full_name || '').toLowerCase().includes(q) ||
        String(b.email || '').toLowerCase().includes(q) ||
        String(b.phone || '').toLowerCase().includes(q) ||
        String(b.booking_code || '').toLowerCase().includes(q) ||
        String(b.reference || '').toLowerCase().includes(q) ||
        String(b.hostel?.name || '').toLowerCase().includes(q) ||
        String(b.room?.room_number || '').toLowerCase().includes(q),
      );
    }
    return result;
  }, [bookings, bookingFilter, bookingSearch]);

  const stats = useMemo(() => {
    const totalBeds = hostels.reduce((s, h) => s + Number(h.total_beds), 0);
    const occupiedBeds = hostels.reduce((s, h) => s + Number(h.occupied_beds), 0);
    const billable = occupants.filter((o) => o.is_billable !== false);
    const totalExpected = billable.reduce((s, o) => s + Number(o.amount_per_bed_per_month), 0);
    const totalPaid = billable.reduce((s, o) => s + Number(o.paid_this_month), 0);
    const totalBalance = billable.reduce((s, o) => s + Number(o.balance_this_month), 0);
    const totalPrepaid = occupants.reduce((s, o) => s + Number(o.prepaid_remaining ?? 0), 0);
    const totalPrepaidMonths = occupants.reduce((s, o) => s + Number(o.prepaid_months_count ?? 0), 0);
    const collectionPct = totalExpected > 0 ? Math.min(100, Math.round((totalPaid / totalExpected) * 100)) : 0;
    return {
      hostels: hostels.filter((h) => h.is_active).length,
      totalBeds,
      occupiedBeds,
      occupancyRate: totalBeds ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
      totalExpected,
      totalPaid,
      totalBalance,
      totalPrepaid,
      totalPrepaidMonths,
      collectionPct,
      occupantCount: occupants.length,
    };
  }, [hostels, occupants]);

  const bookingStats = useMemo(() => ({
    total: bookings.length,
    receipts: bookings.filter((b) => b.status === 'awaiting_confirmation' && b.payment_proof).length,
    awaiting: bookings.filter((b) => b.status === 'pending').length,
    topups: bookings.reduce((s, b) => s + (b.pending_top_up_count ?? 0), 0),
  }), [bookings]);

  const activeHostels = useMemo(() => hostels.filter((h) => h.is_active), [hostels]);

  const toggleRoomSelection = (id: number) => {
    setSelectedRoomIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const deletable = filteredRooms.filter((r) => r.active_occupants === 0).map((r) => r.id);
    const allSelected = deletable.every((id) => selectedRoomIds.has(id));
    if (allSelected) setSelectedRoomIds(new Set());
    else setSelectedRoomIds(new Set(deletable));
  };

  const clearSelection = () => setSelectedRoomIds(new Set());
  const selectedCount = selectedRoomIds.size;

  const toggleSelectedIfAllowed = (room: HostelRoom) => {
    if (room.active_occupants > 0) {
      toast.error(`Room ${room.room_number} has ${room.active_occupants} occupant(s) — cannot be selected for deletion.`);
      return;
    }
    toggleRoomSelection(room.id);
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      await confirm.onConfirm();
      setConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  /* ── Global payment start date ─────────────────────────────── */
  const openSetGlobalPaymentStart = () => {
    if (!canManagePaymentStart) {
      toast.error('Only admins, COOs, and managers can change this.');
      return;
    }
    setSettingPaymentStart({ payment_start_date: paymentStartDate });
  };

  const submitPaymentStart = async () => {
    if (!settingPaymentStart) return;
    if (!settingPaymentStart.payment_start_date) return toast.error('Pick a date');
    setSaving(true);
    try {
      await api.patch('/public/admin/settings', {
        hostel_payment_start_date: settingPaymentStart.payment_start_date,
      });
      const { data } = await api.post('/hostel-management/occupants/bulk-payment-start', {
        payment_start_date: settingPaymentStart.payment_start_date,
      });
      localStorage.setItem(GLOBAL_PAYMENT_START_KEY, settingPaymentStart.payment_start_date);
      setPaymentStartDate(settingPaymentStart.payment_start_date);
      toast.success(data.message || 'Payment start date updated for all occupants');
      setSettingPaymentStart(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to update payment start'));
    } finally {
      setSaving(false);
    }
  };

  /* ── Hostel actions ─────────────────────────────────────────── */
  const openNewHostel = () => {
    setEditingHostel({
      id: null,
      name: '',
      gender: 'male',
      outlet_id: outlets.find((o) => o.type === 'hostel')?.id ?? outlets[0]?.id ?? '',
    });
  };

  const openEditHostel = (hostel: Hostel) => setEditingHostel({
    id: hostel.id,
    name: hostel.name,
    gender: hostel.gender,
    outlet_id: hostel.outlet_id,
  });

  const saveHostel = async () => {
    if (!editingHostel) return;
    if (!editingHostel.name?.trim()) return toast.error('Hostel name is required');
    if (!editingHostel.outlet_id) return toast.error('Outlet is required');
    setSaving(true);
    try {
      const payload = {
        name: editingHostel.name.trim(),
        gender: editingHostel.gender,
        outlet_id: Number(editingHostel.outlet_id),
      };
      if (editingHostel.id) {
        await api.patch(`/hostel-management/hostels/${editingHostel.id}`, payload);
        toast.success('Hostel updated');
      } else {
        await api.post('/hostel-management/hostels', payload);
        toast.success('Hostel created');
      }
      setEditingHostel(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save hostel'));
    } finally {
      setSaving(false);
    }
  };

  const requestArchiveHostel = (hostel: Hostel) => setConfirm({
    title: hostel.is_active ? `Archive ${hostel.name}?` : `Restore ${hostel.name}?`,
    message: hostel.is_active
      ? 'The hostel will be hidden from active lists. Rooms and occupants stay intact.'
      : 'The hostel will be visible again.',
    confirmLabel: hostel.is_active ? 'Archive' : 'Restore',
    variant: hostel.is_active ? 'warning' : 'success',
    onConfirm: async () => {
      try {
        await api.post(`/hostel-management/hostels/${hostel.id}/archive`);
        toast.success(hostel.is_active ? 'Archived' : 'Restored');
        await load();
      } catch (e) {
        toast.error(getErr(e));
      }
    },
  });

  const requestDeleteHostel = (hostel: Hostel) => setConfirm({
    title: `Delete ${hostel.name}?`,
    message: `This permanently removes the hostel, its ${hostel.total_rooms} room(s), and any booking history.`,
    confirmLabel: 'Delete permanently',
    variant: 'danger',
    onConfirm: async () => {
      try {
        await api.delete(`/hostel-management/hostels/${hostel.id}`);
        toast.success('Hostel deleted');
        await load();
      } catch (e) {
        toast.error(getErr(e));
      }
    },
  });

  /* ── Room actions ───────────────────────────────────────────── */
  const openNewRoom = (hostelId?: number) => setEditingRoom({
    id: null,
    hostel_id: hostelId ?? activeHostels[0]?.id ?? '',
    room_number: '',
    room_type: 'double',
    capacity: 2,
    amount_per_bed_per_month: 150000,
  });

  const openEditRoom = (room: HostelRoom) => setEditingRoom({
    id: room.id,
    hostel_id: room.hostel_id,
    room_number: room.room_number,
    room_type: room.room_type,
    capacity: room.capacity,
    amount_per_bed_per_month: room.amount_per_bed_per_month,
  });

  const saveRoom = async () => {
    if (!editingRoom) return;
    if (!editingRoom.hostel_id) return toast.error('Hostel is required');
    if (!editingRoom.room_number?.trim()) return toast.error('Room number is required');
    if (!editingRoom.capacity || editingRoom.capacity < 1) return toast.error('Capacity must be at least 1');
    setSaving(true);
    try {
      const payload = {
        hostel_id: Number(editingRoom.hostel_id),
        room_number: editingRoom.room_number.trim(),
        room_type: editingRoom.room_type,
        capacity: Number(editingRoom.capacity),
        amount_per_bed_per_month: Number(editingRoom.amount_per_bed_per_month) || 0,
      };
      if (editingRoom.id) {
        await api.patch(`/hostel-management/rooms/${editingRoom.id}`, payload);
        toast.success('Room updated');
      } else {
        await api.post('/hostel-management/rooms', payload);
        toast.success('Room added');
      }
      setEditingRoom(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save room'));
    } finally {
      setSaving(false);
    }
  };

  const requestDeleteRoom = (room: HostelRoom) => setConfirm({
    title: `Delete Room ${room.room_number}?`,
    message: 'Permanently removes the room. Rooms with active occupants cannot be deleted.',
    confirmLabel: 'Delete',
    variant: 'danger',
    onConfirm: async () => {
      try {
        await api.delete(`/hostel-management/rooms/${room.id}`);
        toast.success('Room deleted');
        await load();
      } catch (e) {
        toast.error(getErr(e));
      }
    },
  });

  /* ── Bulk room actions ──────────────────────────────────────── */
  const openBulkGenerate = () => setBulkGenerating({
    hostel_id: activeHostels[0]?.id ?? '',
    prefix: 'LD',
    start_number: 1,
    count: 10,
    room_type: 'double',
    capacity: 2,
    amount_per_bed_per_month: 150000,
  });

  const bulkPreview = useMemo(() => {
    if (!bulkGenerating) return [];
    const out: string[] = [];
    const count = Math.min(Number(bulkGenerating.count) || 0, 6);
    for (let i = 0; i < count; i++) {
      out.push(bulkGenerating.prefix + String((Number(bulkGenerating.start_number) || 1) + i).padStart(2, '0'));
    }
    return out;
  }, [bulkGenerating]);

  const saveBulkRooms = async () => {
    if (!bulkGenerating) return;
    if (!bulkGenerating.hostel_id) return toast.error('Hostel is required');
    if (!bulkGenerating.prefix?.trim()) return toast.error('Prefix is required');
    if (!bulkGenerating.count || bulkGenerating.count < 1) return toast.error('Count must be at least 1');
    setSaving(true);
    try {
      const { data } = await api.post('/hostel-management/rooms/bulk-store', {
        hostel_id: Number(bulkGenerating.hostel_id),
        prefix: bulkGenerating.prefix.trim().toUpperCase(),
        start_number: Number(bulkGenerating.start_number) || 1,
        count: Number(bulkGenerating.count),
        room_type: bulkGenerating.room_type,
        capacity: Number(bulkGenerating.capacity),
        amount_per_bed_per_month: Number(bulkGenerating.amount_per_bed_per_month),
      });
      toast.success(data.message || 'Rooms generated');
      setBulkGenerating(null);
      await load();
      setTab('rooms');
    } catch (e) {
      toast.error(getErr(e, 'Failed to generate rooms'));
    } finally {
      setSaving(false);
    }
  };

  const requestBulkDelete = () => {
    if (!selectedCount) return;
    const blocked = allRooms.filter((r) => selectedRoomIds.has(r.id) && r.active_occupants > 0);
    setConfirm({
      title: `Delete ${selectedCount} room(s)?`,
      message: blocked.length
        ? `${blocked.length} room(s) have active occupants and will be skipped: ${blocked.map((r) => r.room_number).join(', ')}.`
        : 'These rooms will be permanently deleted.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          const { data } = await api.post('/hostel-management/rooms/bulk-destroy', {
            room_ids: [...selectedRoomIds],
          });
          if (data.blocked?.length) {
            toast.warning(`${data.deleted.length} deleted · ${data.blocked.length} skipped`);
          } else {
            toast.success(`${data.deleted.length} room(s) deleted`);
          }
          clearSelection();
          await load();
        } catch (e) {
          toast.error(getErr(e));
        }
      },
    });
  };

  /* ── Occupants bulk add ─────────────────────────────────────── */
  const availableRoomsForHostel = (hostelId: number | string) => {
    if (hostelId === '' || hostelId === null || hostelId === undefined) return [];
    const h = hostels.find((x) => x.id === Number(hostelId));
    if (!h || !h.is_active) return [];
    return h.rooms.filter((r) => r.available_beds > 0);
  };

  const openNewOccupants = () => {
    const first = activeHostels[0];
    const today = new Date().toISOString().slice(0, 10);
    setCreatingOccupants({
      hostel_id: first?.id ?? '',
      check_in: today,
      students: [{ name: '', room_id: '', notes: '' }],
    });
  };

  const addStudentRow = () =>
    setCreatingOccupants((c) => c
      ? { ...c, students: [...c.students, { name: '', room_id: '', notes: '' }] }
      : c);

  const removeStudentRow = (idx: number) =>
    setCreatingOccupants((c) => c
      ? { ...c, students: c.students.filter((_, i) => i !== idx) }
      : c);

  const updateStudentRow = (idx: number, patch: Partial<DraftStudent>) =>
    setCreatingOccupants((c) => c
      ? { ...c, students: c.students.map((s, i) => (i === idx ? { ...s, ...patch } : s)) }
      : c);

  const saveOccupants = async () => {
    if (!creatingOccupants) return;
    if (!creatingOccupants.hostel_id) return toast.error('Hostel is required');
    if (!creatingOccupants.check_in) return toast.error('Check-in date is required');
    const cleaned = creatingOccupants.students
      .map((s) => ({ ...s, name: s.name.trim() }))
      .filter((s) => s.name.length > 0);
    if (!cleaned.length) return toast.error('Add at least one student name');
    if (cleaned.some((s) => !s.room_id)) return toast.error('Select a room for every student');

    setSaving(true);
    try {
      const { data } = await api.post('/hostel-management/occupants/bulk-store', {
        hostel_id: Number(creatingOccupants.hostel_id),
        check_in: creatingOccupants.check_in,
        payment_start_date: paymentStartDate,
        students: cleaned.map((s) => ({
          name: s.name,
          room_id: Number(s.room_id),
          notes: s.notes?.trim() || null,
        })),
      });
      toast.success(data.message || 'Students added');
      if (data.failed?.length) {
        toast.warning(
          `${data.failed.length} skipped: ${data.failed.map((f: any) => `${f.name} (${f.reason})`).join(' · ')}`,
        );
      }
      setCreatingOccupants(null);
      await load();
      setTab('occupants');
    } catch (e) {
      toast.error(getErr(e, 'Failed to add students'));
    } finally {
      setSaving(false);
    }
  };

  /* ── Payments / detail / checkout ───────────────────────────── */
  const openPayment = (occupant: Occupant) => {
    const defaultPeriod = occupant.earliest_unpaid_month
      ?? (occupant.is_billable === false ? occupant.payment_start_month : null)
      ?? currentMonthStart();
    setPaying({
      ...occupant,
      _amount: Number(occupant.balance_this_month) || Number(occupant.amount_per_bed_per_month),
      _period_month: defaultPeriod,
      _payment_date: new Date().toISOString().slice(0, 10),
      _method: 'cash',
      _reference: '',
      _notes: '',
    } as any);
  };

  const submitPayment = async () => {
    if (!paying) return;
    const amt = Number((paying as any)._amount);
    if (!amt || amt <= 0) return toast.error('Amount is required');
    setSaving(true);
    try {
      await api.post(`/hostel-management/occupants/${paying.id}/payments`, {
        amount: amt,
        period_month: (paying as any)._period_month,
        payment_date: (paying as any)._payment_date,
        payment_method: (paying as any)._method,
        reference: (paying as any)._reference || null,
        notes: (paying as any)._notes || null,
      });
      toast.success('Payment recorded');
      setPaying(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to record payment'));
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (occupant: Occupant) => {
    try {
      const { data } = await api.get(`/hostel-management/occupants/${occupant.id}`);
      setViewing(data);
    } catch (e) {
      toast.error(getErr(e));
    }
  };

  const requestDeletePayment = (payment: Payment) => {
    if (!viewing) return;
    setConfirm({
      title: 'Delete this payment?',
      message: `Remove ${money(payment.amount)} for ${monthLabel(payment.period_month)}?`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/hostel-management/occupants/${viewing.id}/payments/${payment.id}`);
          toast.success('Payment deleted');
          const { data } = await api.get(`/hostel-management/occupants/${viewing.id}`);
          setViewing(data);
          await load();
        } catch (e) {
          toast.error(getErr(e));
        }
      },
    });
  };

  const requestCheckout = (occupant: Occupant) => setConfirm({
    title: `Check out ${occupant.user_name}?`,
    message: `They will be removed from ${occupant.hostel_name} · Room ${occupant.room_number}.`,
    confirmLabel: 'Check out',
    variant: 'danger',
    onConfirm: async () => {
      try {
        await api.post(`/hostel-management/occupants/${occupant.id}/checkout`, {});
        toast.success('Checked out');
        await load();
      } catch (e) {
        toast.error(getErr(e));
      }
    },
  });

  /* ══════════════════════════════════════════════════════════════
     BOOKINGS
     ══════════════════════════════════════════════════════════════ */

  const viewReceipt = async (booking: HostelBooking, topUpId?: string) => {
    try {
      const key = receiptKey(booking.id, topUpId);
      setReceiptLoading(key);
      const url = topUpId
        ? `/public/admin/hostel-bookings/${booking.id}/top-up/${topUpId}/receipt`
        : `/public/admin/hostel-bookings/${booking.id}/receipt`;
      const response = await api.get(url, { responseType: 'arraybuffer' });

      let buffer: ArrayBuffer;
      if (response.data instanceof ArrayBuffer) buffer = response.data;
      else if (response.data instanceof Blob) buffer = await response.data.arrayBuffer();
      else throw new Error('Unexpected response type.');

      if (buffer.byteLength === 0) throw new Error('The receipt is empty.');

      const rawBytes = new Uint8Array(buffer);
      const bytes = stripLeadingAsciiWhitespace(rawBytes);
      const cleanBuffer: ArrayBuffer = bytes.length === rawBytes.length ? buffer : bytes.slice().buffer;

      const contentType = readHeader(response.headers, 'content-type');
      const contentDisposition = readHeader(response.headers, 'content-disposition');
      const fileName = getFileNameFromHeader(contentDisposition);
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

      const detected = detectFormat(bytes);
      if (!detected) {
        const hex = bytesToHex(bytes, 8);
        throw new Error(
          `The uploaded file is not a valid image or PDF. First bytes: ${hex}. Ask the applicant to re-upload the receipt.`,
        );
      }

      const dataUrl = await bufferToDataUrl(cleanBuffer, detected.mime);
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
        fileName: fileName || `receipt-${booking.booking_code || booking.id}${topUpId ? '-topup' : ''}.${detected.type === 'pdf' ? 'pdf' : detected.mime.split('/')[1]}`,
        size: cleanBuffer.byteLength,
        magicHex: bytesToHex(bytes, 8),
        isTopUp: !!topUpId,
        topUpAmount,
      });
    } catch (e: any) {
      console.error('Receipt loading error:', e);
      const status = e?.response?.status;
      if (status === 404) toast.error('Receipt not found in storage.');
      else if (status === 403) toast.error('You do not have permission to view this receipt.');
      else if (status === 415) toast.error('The uploaded file is not a valid image or PDF.');
      else toast.error(e?.response?.data?.message || e?.message || 'Unable to open the receipt.');
    } finally {
      setReceiptLoading(null);
    }
  };

  const requestConfirmBooking = (booking: HostelBooking) => {
    const ref = booking.booking_code || booking.reference || String(booking.id);
    const isPaid = booking.payment_status === 'paid';
    const pendingTopUpsList = (booking.top_ups ?? []).filter((t) => t.status === 'pending');
    const topUpTotal = pendingTopUpsList.reduce((s, t) => s + t.amount, 0);

    if (isPaid && pendingTopUpsList.length > 0) {
      setBookingConfirm({
        title: `Confirm top-up${pendingTopUpsList.length > 1 ? 's' : ''} for ${ref}?`,
        message: `This will add ${money(topUpTotal)} to ${booking.full_name}'s balance. The student's ledger will be extended.`,
        confirmLabel: `Confirm ${pendingTopUpsList.length} top-up${pendingTopUpsList.length > 1 ? 's' : ''}`,
        variant: 'success',
        onConfirm: async () => {
          await api.post(`/public/admin/hostel-bookings/${booking.id}/confirm`);
          toast.success(`Top-up confirmed for ${ref}`);
          await load();
        },
      });
      return;
    }

    setBookingConfirm({
      title: `Approve booking ${ref}?`,
      message:
        `Confirm payment from ${booking.full_name} for ${money(booking.payment_amount)}. ` +
        `The room will be allocated and the student will appear in Hostel Management, ` +
        `with billing starting from ${monthLabel(paymentStartDate)}.`,
      confirmLabel: 'Approve & allocate',
      variant: 'success',
      onConfirm: async () => {
        await api.post(`/public/admin/hostel-bookings/${booking.id}/confirm`);
        toast.success(`Booking ${ref} approved`);
        await load();
      },
    });
  };

  const requestRejectBooking = (booking: HostelBooking) => {
    const ref = booking.booking_code || booking.reference || String(booking.id);
    setBookingConfirm({
      title: `Reject booking ${ref}?`,
      message: `The room will be released back to other students. ${booking.full_name} will receive a rejection email.`,
      confirmLabel: 'Reject booking',
      variant: 'danger',
      onConfirm: async () => {
        await api.post(`/public/admin/hostel-bookings/${booking.id}/reject`);
        toast.success(`Booking ${ref} rejected`);
        await load();
      },
    });
  };

  const requestRejectTopUp = (booking: HostelBooking, topUp: TopUpRequest) => {
    const ref = booking.booking_code || booking.reference || String(booking.id);
    setBookingConfirm({
      title: 'Reject top-up?',
      message: `Reject ${money(topUp.amount)} top-up for booking ${ref}?`,
      confirmLabel: 'Reject top-up',
      variant: 'danger',
      onConfirm: async () => {
        await api.post(`/public/admin/hostel-bookings/${booking.id}/top-up/${topUp.id}/reject`);
        toast.success(`Top-up rejected for ${ref}`);
        await load();
      },
    });
  };

  const requestDeleteBooking = (booking: HostelBooking) => {
    const ref = booking.booking_code || booking.reference || String(booking.id);
    const isPaid = booking.payment_status === 'paid';
    const warning = isPaid
      ? `This will permanently delete booking ${ref} along with the room allocation, all recorded payments, and any uploaded receipts. The student will be removed from Hostel Management. This cannot be undone.`
      : `This will permanently delete booking ${ref} and its uploaded receipt. The room will be freed. This cannot be undone.`;

    setBookingConfirm({
      title: `Delete booking ${ref}?`,
      message: warning,
      confirmLabel: 'Delete permanently',
      variant: 'danger',
      onConfirm: async () => {
        await api.delete(`/public/admin/hostel-bookings/${booking.id}`);
        toast.success(`Booking ${ref} and all related records deleted`);
        await load();
      },
    });
  };

  const runBookingConfirm = async () => {
    if (!bookingConfirm) return;
    setBookingConfirmBusy(true);
    try {
      await bookingConfirm.onConfirm();
      setBookingConfirm(null);
    } catch (e) {
      toast.error(getErr(e, 'Action failed'));
    } finally {
      setBookingConfirmBusy(false);
    }
  };

  /* ── Render helpers ──────────────────────────────────────── */
  const renderOccupantActions = (o: Occupant) => (close: () => void) => (
    <>
      <MenuItem icon={Eye} label="View details" onClick={() => { close(); openDetail(o); }} />
      <MenuItem icon={DollarSign} label="Record payment" tone="success" onClick={() => { close(); openPayment(o); }} />
      <MenuSeparator />
      <MenuItem icon={LogOut} label="Check out" tone="danger" onClick={() => { close(); requestCheckout(o); }} />
    </>
  );

  const renderRoomActions = (r: HostelRoom) => (close: () => void) => (
    <>
      <MenuItem icon={Pencil} label="Edit room" onClick={() => { close(); openEditRoom(r); }} />
      <MenuSeparator />
      <MenuItem icon={Trash2} label="Delete room" tone="danger" onClick={() => { close(); requestDeleteRoom(r); }} />
    </>
  );

  /* ══════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════ */

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Hostel Management"
        subtitle="Occupants · Hostels · Rooms · Bookings · Monthly payments"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {tab === 'hostels' && (
              <button className="btn-accent" onClick={openNewHostel}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Hostel</span>
                <span className="sm:hidden">New</span>
              </button>
            )}
            {tab === 'rooms' && (
              <>
                <button className="btn-outline" onClick={() => openNewRoom()} disabled={!activeHostels.length}>
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Single Room</span>
                  <span className="sm:hidden">Room</span>
                </button>
                <button className="btn-accent" onClick={openBulkGenerate} disabled={!activeHostels.length}>
                  <Sparkles className="h-4 w-4" />
                  <span className="hidden sm:inline">Generate Rooms</span>
                  <span className="sm:hidden">Generate</span>
                </button>
              </>
            )}
            {tab === 'occupants' && (
              <button className="btn-accent" onClick={openNewOccupants} disabled={!activeHostels.length}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add Students</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
          </div>
        }
      />

      {tab !== 'bookings' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
            <StatCard label="Active Hostels" value={num(stats.hostels)} icon={Building2} tone="sky" sub={`${stats.totalBeds} total beds`} compact />
            <StatCard label="Occupancy" value={`${stats.occupancyRate}%`} icon={Users} tone={stats.occupancyRate >= 90 ? 'amber' : 'emerald'} sub={`${stats.occupiedBeds} / ${stats.totalBeds} beds`} compact />
            <StatCard label="Expected" value={money(stats.totalExpected)} icon={TrendingUp} tone="slate" sub="This month" compact />
            <StatCard label="Collected" value={money(stats.totalPaid)} icon={CircleDollarSign} tone="emerald" sub={`${stats.collectionPct}% of expected`} compact />
            <StatCard label="Outstanding" value={money(stats.totalBalance)} icon={Clock} tone={stats.totalBalance > 0 ? 'amber' : 'emerald'} sub={stats.totalBalance > 0 ? 'Still owed this month' : 'All settled'} compact />
            <StatCard label="Prepaid" value={money(stats.totalPrepaid)} icon={PiggyBank} tone={stats.totalPrepaid > 0 ? 'violet' : 'slate'} sub={stats.totalPrepaid > 0 ? `${stats.totalPrepaidMonths} month${stats.totalPrepaidMonths === 1 ? '' : 's'} ahead` : 'No future credits'} compact />
          </div>
          {stats.totalExpected > 0 && (
            <div className="card !p-3 mb-4">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="font-bold uppercase tracking-wider text-slate-500">Portfolio Collection — This Month</span>
                <span className="font-bold text-slate-700 tabular-nums">{stats.collectionPct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    stats.collectionPct >= 80
                      ? 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                      : stats.collectionPct >= 40
                        ? 'bg-gradient-to-r from-sky-500 to-emerald-500'
                        : 'bg-gradient-to-r from-amber-500 to-amber-400'
                  }`}
                  style={{ width: `${stats.collectionPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                <span>Received {money(stats.totalPaid)}</span>
                <span>Expected {money(stats.totalExpected)}</span>
              </div>
            </div>
          )}
        </>
      )}

      <div className="mb-4">
        <ResponsiveTabs
          tabs={[
            { key: 'occupants' as Tab, label: 'Occupants', icon: Users },
            { key: 'hostels'   as Tab, label: 'Hostels',   icon: Building2 },
            { key: 'rooms'     as Tab, label: 'Rooms',     icon: DoorOpen },
            { key: 'bookings'  as Tab, label: `Bookings${bookings.length ? ` (${bookings.length})` : ''}`, icon: FileText },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {/* ══ GLOBAL PAYMENT START BANNER ══════════════════════════ */}
      {tab === 'occupants' && (
        <div className="card mb-4 !p-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-100 shrink-0">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                Global Payment Start Date
              </div>
              <div className="text-[15px] font-bold text-slate-800">
                {monthLabel(paymentStartDate)}
              </div>
              <div className="text-[10px] text-slate-500">
                Every occupant — current and future — is billed from this month. New bookings use it automatically.
              </div>
            </div>
            {canManagePaymentStart && (
              <button onClick={openSetGlobalPaymentStart} className="btn-outline btn-sm shrink-0">
                <CalendarClock className="h-3.5 w-3.5" /> Change Date
              </button>
            )}
          </div>
        </div>
      )}

      {/* ══ TAB 1 — OCCUPANTS ══════════════════════════════════════ */}
      {tab === 'occupants' && (
        <>
          <div className="card mb-4 !p-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  className="input pl-10 pr-10"
                  placeholder="Search occupant, room, hostel…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                )}
              </div>
              <button
                onClick={() => setShowFilters((v) => !v)}
                className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}
              >
                <Filter className="h-4 w-4" />
                <span className="hidden sm:inline">Filters</span>
                {(hostelFilter !== 'all' || balanceOnly) && (
                  <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />
                )}
              </button>
            </div>
            {showFilters && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                <div>
                  <label className="label">Hostel</label>
                  <select
                    className="input"
                    value={hostelFilter}
                    onChange={(e) => setHostelFilter(e.target.value === 'all' ? 'all' : +e.target.value)}
                  >
                    <option value="all">All hostels</option>
                    {activeHostels.map((h) => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={balanceOnly}
                      onChange={(e) => setBalanceOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 shrink-0"
                    />
                    <span className="text-[12px] font-semibold text-slate-700">
                      Show only occupants with unpaid balance
                    </span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Occupant</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Room</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Billing Start</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Monthly Rate</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Paid</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Balance</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOccupants.map((o) => {
                    const hasBalance = Number(o.balance_this_month) > 0;
                    const billingNotStarted = o.is_billable === false;
                    const prepaidLeft = Number(o.prepaid_remaining ?? 0);
                    return (
                      <tr
                        key={o.id}
                        onClick={() => openDetail(o)}
                        className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 transition cursor-pointer"
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3 min-w-0 text-left">
                            <div className="h-9 w-9 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[13px]">
                              {o.user_name?.charAt(0).toUpperCase() || '?'}
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-slate-800 truncate flex items-center gap-1.5">
                                {o.user_name}
                                {billingNotStarted && (
                                  <span className="inline-flex items-center rounded-full bg-sky-50 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                                    Not billing yet
                                  </span>
                                )}
                              </div>
                              {o.user_username && (
                                <div className="text-[11px] text-slate-500 truncate">@{o.user_username}</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-[12px] font-semibold text-slate-800">Room {o.room_number}</div>
                          <div className="text-[10px] text-slate-500">{o.hostel_name}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-[12px] font-semibold text-slate-700 whitespace-nowrap">
                            {o.payment_start_month ? monthLabel(o.payment_start_month) : '—'}
                          </div>
                          <div className="text-[10px] text-slate-400 whitespace-nowrap">
                            {o.check_in ? `Check-in ${fmtDate(o.check_in)}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-[12px] text-slate-700 whitespace-nowrap tabular-nums">
                          {money(o.amount_per_bed_per_month)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[12px] font-semibold text-emerald-700 whitespace-nowrap tabular-nums">
                          {money(o.paid_this_month)}
                          {prepaidLeft > 0 && (
                            <div className="text-[10px] text-sky-600 font-semibold">
                              +{money(prepaidLeft)} prepaid
                            </div>
                          )}
                        </td>
                        <td className={`px-3 py-2.5 text-right text-[12px] font-semibold whitespace-nowrap tabular-nums ${
                          hasBalance ? 'text-amber-700' : 'text-slate-400'
                        }`}>
                          {billingNotStarted
                            ? '—'
                            : hasBalance
                              ? money(o.balance_this_month)
                              : '✓ Settled'}
                        </td>
                        <td className="px-2 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <KebabMenu estimatedHeight={220}>
                            {renderOccupantActions(o)}
                          </KebabMenu>
                        </td>
                      </tr>
                    );
                  })}
                  {!filteredOccupants.length && !loading && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <Users className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        {occupants.length
                          ? 'No occupants match the filters.'
                          : 'No occupants yet — click "Add Students" to assign students to rooms.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filteredOccupants.map((o) => {
              const hasBalance = Number(o.balance_this_month) > 0;
              const billingNotStarted = o.is_billable === false;
              const prepaidLeft = Number(o.prepaid_remaining ?? 0);
              return (
                <div key={o.id} className="card !p-0 overflow-hidden">
                  <button
                    onClick={() => openDetail(o)}
                    className="w-full text-left p-3.5 active:bg-slate-50 transition"
                  >
                    <div className="flex items-start gap-3 mb-2">
                      <div className="h-11 w-11 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[15px]">
                        {o.user_name?.charAt(0).toUpperCase() || '?'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold text-slate-900 truncate">{o.user_name}</div>
                        {o.user_username && (
                          <div className="text-[10px] text-slate-500 truncate">@{o.user_username}</div>
                        )}
                        <div className="text-[11px] text-slate-600 mt-1">
                          Room <strong className="text-slate-800">{o.room_number}</strong>
                          <span className="text-slate-400 mx-1.5">·</span>
                          {o.hostel_name}
                        </div>
                        {o.payment_start_month && (
                          <div className="text-[10px] text-sky-700 mt-0.5 font-semibold">
                            Billing from {monthLabel(o.payment_start_month)}
                          </div>
                        )}
                      </div>
                      {billingNotStarted ? (
                        <span className="shrink-0 inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                          Not yet
                        </span>
                      ) : hasBalance ? (
                        <span className="shrink-0 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-700 ring-1 ring-amber-200">
                          Owes
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                          Settled
                        </span>
                      )}
                    </div>
                  </button>
                  <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100">
                    <div className="px-2.5 py-2.5 text-center">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Rate</div>
                      <div className="text-[12px] font-bold text-slate-800 mt-0.5 tabular-nums">
                        {money(o.amount_per_bed_per_month)}
                      </div>
                    </div>
                    <div className="px-2.5 py-2.5 text-center">
                      <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">Paid</div>
                      <div className="text-[12px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                        {money(o.paid_this_month)}
                      </div>
                      {prepaidLeft > 0 && (
                        <div className="text-[9px] text-sky-600 font-semibold mt-0.5">
                          +{money(prepaidLeft)} prepaid
                        </div>
                      )}
                    </div>
                    <div className={`px-2.5 py-2.5 text-center ${hasBalance && !billingNotStarted ? 'bg-amber-50/50' : ''}`}>
                      <div className={`text-[9px] uppercase tracking-wider font-bold ${
                        hasBalance && !billingNotStarted ? 'text-amber-700' : 'text-slate-500'
                      }`}>
                        Balance
                      </div>
                      <div className={`text-[12px] font-bold mt-0.5 tabular-nums ${
                        billingNotStarted ? 'text-slate-400' : hasBalance ? 'text-amber-700' : 'text-slate-400'
                      }`}>
                        {billingNotStarted ? '—' : hasBalance ? money(o.balance_this_month) : '✓'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                    <button
                      onClick={() => openDetail(o)}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                    <button
                      onClick={() => openPayment(o)}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-600 active:bg-emerald-700 transition"
                    >
                      <DollarSign className="h-3.5 w-3.5" /> Pay
                    </button>
                    <KebabMenu estimatedHeight={220}>
                      {renderOccupantActions(o)}
                    </KebabMenu>
                  </div>
                </div>
              );
            })}
            {!filteredOccupants.length && !loading && (
              <div className="card py-14 text-center text-slate-400">
                <Users className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[12px] font-semibold text-slate-600">
                  {occupants.length ? 'No occupants match the filters.' : 'No occupants yet.'}
                </div>
                {!occupants.length && (
                  <button onClick={openNewOccupants} className="btn-primary mt-4 inline-flex">
                    <Plus className="h-4 w-4" /> Add first student
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ══ TAB 2 — HOSTELS ════════════════════════════════════════ */}
      {tab === 'hostels' && (
        <>
          <div className="card mb-4 !p-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="text-[12px] text-slate-600">
                {hostels.filter((h) => h.is_active).length} active hostel
                {hostels.filter((h) => h.is_active).length === 1 ? '' : 's'}
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span className="text-[12px] font-semibold text-slate-700">Show archived</span>
              </label>
            </div>
          </div>
          {!hostels.length ? (
            <div className="card py-14 text-center text-slate-400">
              <Building2 className="h-8 w-8 mx-auto mb-2 text-slate-300" />
              <div className="text-sm font-semibold text-slate-600">No hostels yet</div>
              <button onClick={openNewHostel} className="btn-primary mt-4">
                <Plus className="h-4 w-4" /> Create first hostel
              </button>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {hostels.map((h) => (
                <HostelCard
                  key={h.id}
                  hostel={h}
                  money={money}
                  financials={hostelFinancials[h.id]}
                  onEdit={() => openEditHostel(h)}
                  onArchive={() => requestArchiveHostel(h)}
                  onDelete={() => requestDeleteHostel(h)}
                  onAddRoom={() => openNewRoom(h.id)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* ══ TAB 3 — ROOMS ══════════════════════════════════════════ */}
      {tab === 'rooms' && (
        <>
          <div className="card mb-4 !p-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  className="input pl-10 pr-10"
                  placeholder="Search room, hostel or type…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                )}
              </div>
              {selectedCount > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={clearSelection} className="btn-outline btn-sm">
                    <X className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Clear ({selectedCount})</span>
                    <span className="sm:hidden">{selectedCount}</span>
                  </button>
                  <button onClick={requestBulkDelete} className="btn-danger btn-sm">
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Delete</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="hidden md:block card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="w-10 px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={
                          filteredRooms.filter((r) => r.active_occupants === 0).length > 0 &&
                          filteredRooms.filter((r) => r.active_occupants === 0)
                            .every((r) => selectedRoomIds.has(r.id))
                        }
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-slate-300"
                        title="Select all deletable rooms"
                      />
                    </th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Room</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Hostel</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Type</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Occupancy</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Rate / Bed</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRooms.map((r) => {
                    const occupied = r.active_occupants > 0;
                    const isSelected = selectedRoomIds.has(r.id);
                    return (
                      <tr
                        key={r.id}
                        className={`border-b border-slate-100 last:border-0 transition ${
                          isSelected ? 'bg-sky-50/60' : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={occupied}
                            onChange={() => toggleSelectedIfAllowed(r)}
                            className="h-4 w-4 rounded border-slate-300 disabled:opacity-40 disabled:cursor-not-allowed"
                            title={occupied ? 'Cannot delete — room has occupants' : 'Select for deletion'}
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                              occupied
                                ? 'bg-amber-50 text-amber-600 ring-1 ring-amber-100'
                                : 'bg-sky-50 text-sky-600 ring-1 ring-sky-100'
                            }`}>
                              <DoorOpen className="h-3.5 w-3.5" />
                            </div>
                            <span className="text-[13px] font-bold text-slate-800">{r.room_number}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[12px] text-slate-700">{r.hostel_name}</td>
                        <td className="px-3 py-2.5 text-[12px] text-slate-600 capitalize">{r.room_type}</td>
                        <td className="px-3 py-2.5 text-right text-[12px] whitespace-nowrap">
                          <span className={`font-semibold ${
                            r.active_occupants >= r.capacity ? 'text-amber-700' : 'text-slate-800'
                          }`}>
                            {r.active_occupants} / {r.capacity}
                          </span>
                          <div className="text-[10px] text-slate-500">
                            {r.available_beds} bed{r.available_beds === 1 ? '' : 's'} free
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-[12px] font-semibold text-emerald-700 whitespace-nowrap tabular-nums">
                          {money(r.amount_per_bed_per_month)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <KebabMenu estimatedHeight={200}>
                            {renderRoomActions(r)}
                          </KebabMenu>
                        </td>
                      </tr>
                    );
                  })}
                  {!filteredRooms.length && !loading && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <DoorOpen className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        {allRooms.length
                          ? 'No rooms match the search.'
                          : 'No rooms yet — click "Generate Rooms" to get started.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filteredRooms.map((r) => {
              const occupied = r.active_occupants > 0;
              const isSelected = selectedRoomIds.has(r.id);
              const full = r.active_occupants >= r.capacity;
              return (
                <div
                  key={r.id}
                  className={`card !p-0 overflow-hidden border-2 transition ${
                    isSelected ? 'border-sky-400 bg-sky-50/40' : 'border-transparent'
                  }`}
                >
                  <div className="flex items-start gap-3 p-3.5">
                    {!occupied && (
                      <button
                        onClick={() => toggleRoomSelection(r.id)}
                        className={`mt-0.5 h-5 w-5 shrink-0 grid place-items-center rounded-md border-2 transition ${
                          isSelected ? 'bg-sky-500 border-sky-500 text-white' : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && (
                          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        )}
                      </button>
                    )}
                    {occupied && (
                      <div className="mt-0.5 h-5 w-5 shrink-0 grid place-items-center rounded-md bg-slate-100">
                        <DoorOpen className="h-3 w-3 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-bold text-slate-900">Room {r.room_number}</span>
                        <span className="text-[10px] text-slate-500 capitalize">· {r.room_type}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 truncate">{r.hostel_name}</div>
                    </div>
                    <div className="shrink-0">
                      {full ? (
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-700 ring-1 ring-amber-200">
                          Full
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                          {r.available_beds} free
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
                    <div className="px-3 py-2.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Occupancy</div>
                      <div className={`text-[13px] font-bold mt-0.5 tabular-nums ${
                        full ? 'text-amber-700' : 'text-slate-800'
                      }`}>
                        {r.active_occupants} / {r.capacity}
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-right">
                      <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">Rate / Bed / Mo</div>
                      <div className="text-[13px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                        {money(r.amount_per_bed_per_month)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                    <button
                      onClick={() => openEditRoom(r)}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => requestDeleteRoom(r)}
                      disabled={occupied}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 active:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
            {!filteredRooms.length && !loading && (
              <div className="card py-14 text-center text-slate-400">
                <DoorOpen className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[12px] font-semibold text-slate-600">
                  {allRooms.length ? 'No rooms match the search.' : 'No rooms yet.'}
                </div>
                {!allRooms.length && (
                  <button onClick={openBulkGenerate} className="btn-primary mt-4 inline-flex">
                    <Sparkles className="h-4 w-4" /> Generate rooms
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ══ TAB 4 — BOOKINGS ═══════════════════════════════════════ */}
      {tab === 'bookings' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <StatCard label="Pending Review" value={num(bookingStats.total)} icon={FileText} tone="sky" sub="All manual bookings" compact />
            <StatCard label="Receipts Uploaded" value={num(bookingStats.receipts)} icon={CheckCircle} tone="emerald" sub="Awaiting confirmation" compact />
            <StatCard label="Awaiting Payment" value={num(bookingStats.awaiting)} icon={Clock} tone="amber" sub="No receipt yet" compact />
            <StatCard label="Pending Top-ups" value={num(bookingStats.topups)} icon={CircleDollarSign} tone="violet" sub="From paid bookings" compact />
          </div>

          <div className="card mb-4 !p-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  className="input pl-10 pr-10"
                  placeholder="Search booking code, applicant, hostel, room…"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                />
                {bookingSearch && (
                  <button
                    onClick={() => setBookingSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                )}
              </div>
              <select
                className="input w-auto"
                value={bookingFilter}
                onChange={(e) => setBookingFilter(e.target.value)}
              >
                <option value="all">All bookings</option>
                <option value="receipt">Receipts submitted</option>
                <option value="awaiting">Awaiting payment</option>
                <option value="topups">Has pending top-ups</option>
              </select>
            </div>
          </div>

          {/* Desktop table */}
          <div className="hidden md:block card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Booking Code</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Applicant</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Hostel / Room</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Amount</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Receipt</th>
                    <th className="w-32"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((booking) => {
                    const isPaid = booking.payment_status === 'paid';
                    const pendingTopUpsList = (booking.top_ups ?? []).filter((t) => t.status === 'pending');
                    const canApprove = (booking.status === 'awaiting_confirmation' && booking.payment_proof)
                      || (isPaid && pendingTopUpsList.length > 0);
                    const canReject = !isPaid;
                    const mainKey = receiptKey(booking.id);
                    const mainLoading = receiptLoading === mainKey;
                    return (
                      <tr key={booking.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 transition align-top">
                        <td className="px-4 py-3">
                          <div className="font-mono text-[13px] font-bold text-slate-800 tracking-wider">
                            {booking.booking_code || '—'}
                          </div>
                          {booking.reference && (
                            <div className="text-[10px] text-slate-400 mt-0.5">{booking.reference}</div>
                          )}
                          {booking.check_in && (
                            <div className="text-[10px] text-slate-500 mt-1 inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> {fmtDate(booking.check_in)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="text-[13px] font-semibold text-slate-800">{booking.full_name}</div>
                          <div className="text-[11px] text-slate-500">{booking.email}</div>
                          {booking.phone && <div className="text-[11px] text-slate-500">{booking.phone}</div>}
                        </td>
                        <td className="px-3 py-3">
                          <div className="text-[12px] font-semibold text-slate-800">
                            {booking.hostel?.name || 'Unknown hostel'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Room {booking.room?.room_number || 'Not assigned'}
                          </div>
                          {booking.room?.room_type && (
                            <div className="text-[10px] text-slate-400 capitalize">
                              {booking.room.room_type.replaceAll('_', ' ')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="text-[13px] font-bold text-slate-900 tabular-nums">
                            {money(booking.payment_amount)}
                          </div>
                          <div className="text-[10px] text-slate-500 uppercase">
                            {booking.payment_method || 'manual'}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getBookingStatusClass(booking.status)}`}>
                            {String(booking.status || 'unknown').replaceAll('_', ' ')}
                          </span>
                          {booking.hours_left !== null && !isPaid && (
                            <div className="mt-1 text-[10px] text-slate-500 inline-flex items-center gap-1">
                              <Clock className="h-2.5 w-2.5" />
                              {formatTimeLeft(booking.hours_left)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {booking.payment_proof ? (
                            <button
                              type="button"
                              onClick={() => void viewReceipt(booking)}
                              disabled={mainLoading}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              {mainLoading ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <FileText className="h-3 w-3" />
                              )}
                              View
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">None</span>
                          )}

                          {(booking.top_ups ?? []).length > 0 && (
                            <div className="mt-2 space-y-1">
                              {(booking.top_ups ?? []).map((t) => {
                                const tKey = receiptKey(booking.id, t.id);
                                const tLoading = receiptLoading === tKey;
                                return (
                                  <div key={t.id} className="flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[10px]">
                                    <span className="font-semibold text-slate-700 tabular-nums">
                                      {money(t.amount)}
                                    </span>
                                    <span className={`rounded-full px-1 py-0 text-[9px] font-bold uppercase ${
                                      t.status === 'confirmed'
                                        ? 'text-emerald-700'
                                        : t.status === 'rejected'
                                          ? 'text-red-700'
                                          : 'text-amber-700'
                                    }`}>
                                      {t.status}
                                    </span>
                                    {t.receipt_uploaded && (
                                      <button
                                        onClick={() => void viewReceipt(booking, t.id)}
                                        disabled={tLoading}
                                        className="ml-auto rounded p-0.5 text-slate-500 hover:bg-slate-200"
                                      >
                                        {tLoading
                                          ? <Loader2 className="h-3 w-3 animate-spin" />
                                          : <Eye className="h-3 w-3" />}
                                      </button>
                                    )}
                                    {t.status === 'pending' && (
                                      <button
                                        onClick={() => requestRejectTopUp(booking, t)}
                                        title="Reject top-up"
                                        className="rounded p-0.5 text-red-600 hover:bg-red-100"
                                      >
                                        <XCircle className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => requestConfirmBooking(booking)}
                              disabled={!canApprove}
                              title={
                                isPaid && pendingTopUpsList.length > 0
                                  ? `Approve ${pendingTopUpsList.length} top-up${pendingTopUpsList.length > 1 ? 's' : ''}`
                                  : 'Approve booking'
                              }
                              className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <CheckCircle className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestRejectBooking(booking)}
                              disabled={!canReject}
                              title={isPaid ? 'Paid bookings cannot be rejected' : 'Reject booking'}
                              className="rounded-lg bg-red-600 p-1.5 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteBooking(booking)}
                              title="Delete permanently (removes all records)"
                              className="rounded-lg bg-slate-700 p-1.5 text-white hover:bg-slate-800"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!filteredBookings.length && !loading && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        {bookings.length
                          ? 'No bookings match the filters.'
                          : 'No pending hostel bookings right now.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filteredBookings.map((booking) => {
              const isPaid = booking.payment_status === 'paid';
              const pendingTopUpsList = (booking.top_ups ?? []).filter((t) => t.status === 'pending');
              const canApprove = (booking.status === 'awaiting_confirmation' && booking.payment_proof)
                || (isPaid && pendingTopUpsList.length > 0);
              const canReject = !isPaid;
              const mainKey = receiptKey(booking.id);
              const mainLoading = receiptLoading === mainKey;
              return (
                <div key={booking.id} className="card !p-0 overflow-hidden">
                  <div className="p-3.5 border-b border-slate-100">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="font-mono text-[13px] font-bold text-slate-800 tracking-wider">
                        {booking.booking_code || '—'}
                      </div>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getBookingStatusClass(booking.status)}`}>
                        {String(booking.status || 'unknown').replaceAll('_', ' ')}
                      </span>
                    </div>
                    <div className="text-[13px] font-semibold text-slate-900">{booking.full_name}</div>
                    <div className="text-[11px] text-slate-500">{booking.email}</div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      {booking.hostel?.name || '—'} · Room {booking.room?.room_number || '—'}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100">
                    <div className="px-3 py-2.5 text-center">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Amount</div>
                      <div className="text-[13px] font-bold text-slate-900 tabular-nums">
                        {money(booking.payment_amount)}
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-center">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Receipt</div>
                      {booking.payment_proof ? (
                        <button
                          onClick={() => void viewReceipt(booking)}
                          disabled={mainLoading}
                          className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-bold text-emerald-700 hover:text-emerald-800"
                        >
                          {mainLoading
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <FileText className="h-3 w-3" />}
                          View
                        </button>
                      ) : (
                        <div className="text-[11px] text-slate-400 italic mt-0.5">None</div>
                      )}
                    </div>
                  </div>
                  {(booking.top_ups ?? []).length > 0 && (
                    <div className="px-3 py-2 border-b border-slate-100">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold mb-1.5">
                        Top-ups
                      </div>
                      <div className="space-y-1">
                        {(booking.top_ups ?? []).map((t) => {
                          const tKey = receiptKey(booking.id, t.id);
                          const tLoading = receiptLoading === tKey;
                          return (
                            <div key={t.id} className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1 text-[11px]">
                              <span className="font-semibold text-slate-800 tabular-nums">
                                {money(t.amount)}
                              </span>
                              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                t.status === 'confirmed'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : t.status === 'rejected'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-amber-100 text-amber-700'
                              }`}>
                                {t.status}
                              </span>
                              {t.receipt_uploaded && (
                                <button
                                  onClick={() => void viewReceipt(booking, t.id)}
                                  disabled={tLoading}
                                  className="ml-auto rounded p-1 text-slate-500 hover:bg-slate-200"
                                >
                                  {tLoading
                                    ? <Loader2 className="h-3 w-3 animate-spin" />
                                    : <Eye className="h-3 w-3" />}
                                </button>
                              )}
                              {t.status === 'pending' && (
                                <button
                                  onClick={() => requestRejectTopUp(booking, t)}
                                  className="rounded p-1 text-red-600 hover:bg-red-100"
                                >
                                  <XCircle className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2 p-3 bg-slate-50/60">
                    <button
                      onClick={() => requestConfirmBooking(booking)}
                      disabled={!canApprove}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-bold text-white hover:bg-emerald-600 disabled:opacity-40"
                    >
                      <CheckCircle className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => requestRejectBooking(booking)}
                      disabled={!canReject}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-red-500 px-3 py-2 text-[11px] font-bold text-white hover:bg-red-600 disabled:opacity-40"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                    <button
                      onClick={() => requestDeleteBooking(booking)}
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-700 px-3 py-2 text-[11px] font-bold text-white hover:bg-slate-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {!filteredBookings.length && !loading && (
              <div className="card py-14 text-center text-slate-400">
                <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[12px] font-semibold text-slate-600">
                  {bookings.length ? 'No bookings match.' : 'No pending bookings.'}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ══ MODALS ═══════════════════════════════════════════════ */}

      {/* Hostel create/edit */}
      <Modal
        open={!!editingHostel}
        onClose={() => setEditingHostel(null)}
        title={editingHostel?.id ? 'Edit Hostel' : 'Add Hostel'}
        maxWidth="max-w-md"
      >
        {editingHostel && (
          <div className="space-y-4">
            <div>
              <label className="label">Hostel Name <span className="text-red-500">*</span></label>
              <input
                className="input"
                placeholder="e.g. Dove Male Hostel"
                value={editingHostel.name}
                onChange={(e) => setEditingHostel({ ...editingHostel, name: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Gender</label>
              <select
                className="input"
                value={editingHostel.gender}
                onChange={(e) => setEditingHostel({ ...editingHostel, gender: e.target.value })}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
            <div>
              <label className="label">Outlet</label>
              <select
                className="input"
                value={editingHostel.outlet_id}
                onChange={(e) => setEditingHostel({ ...editingHostel, outlet_id: e.target.value })}
              >
                <option value="">— Select an outlet —</option>
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingHostel(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveHostel} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingHostel.id ? 'Save Changes' : 'Create Hostel'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Room create/edit */}
      <Modal
        open={!!editingRoom}
        onClose={() => setEditingRoom(null)}
        title={editingRoom?.id ? 'Edit Room' : 'Add Room'}
        maxWidth="max-w-lg"
      >
        {editingRoom && (
          <div className="space-y-4">
            <div>
              <label className="label">Hostel <span className="text-red-500">*</span></label>
              <select
                className="input"
                value={editingRoom.hostel_id}
                onChange={(e) => setEditingRoom({ ...editingRoom, hostel_id: e.target.value })}
              >
                <option value="">— Select a hostel —</option>
                {activeHostels.map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Room Number <span className="text-red-500">*</span></label>
                <input
                  className="input"
                  placeholder="e.g. A101"
                  value={editingRoom.room_number}
                  onChange={(e) => setEditingRoom({ ...editingRoom, room_number: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Room Type</label>
                <select
                  className="input"
                  value={editingRoom.room_type}
                  onChange={(e) => setEditingRoom({ ...editingRoom, room_type: e.target.value })}
                >
                  <option value="single">Single</option>
                  <option value="double">Double</option>
                  <option value="triple">Triple</option>
                  <option value="quad">Quad</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Capacity (beds) <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  inputMode="numeric"
                  className="input tabular-nums"
                  value={editingRoom.capacity}
                  onChange={(e) => setEditingRoom({ ...editingRoom, capacity: Number(e.target.value) || 1 })}
                />
              </div>
              <div>
                <label className="label">Amount per Bed / Month <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min={0}
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={editingRoom.amount_per_bed_per_month}
                  onChange={(e) => setEditingRoom({ ...editingRoom, amount_per_bed_per_month: Number(e.target.value) || 0 })}
                />
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingRoom(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveRoom} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingRoom.id ? 'Save Changes' : 'Add Room'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk generate rooms */}
      <Modal
        open={!!bulkGenerating}
        onClose={() => setBulkGenerating(null)}
        title="Generate Multiple Rooms"
        maxWidth="max-w-2xl"
      >
        {bulkGenerating && (
          <div className="space-y-5">
            <div className="rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-100 p-3 sm:p-3.5 flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-100 shadow-sm">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="text-[11px] text-slate-700 leading-relaxed">
                Pick a hostel, a prefix (e.g. <code>LD</code>) and how many rooms.
                Numbered sequentially: <strong>LD01, LD02, LD03…</strong>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Hostel <span className="text-red-500">*</span></label>
                <select
                  className="input"
                  value={bulkGenerating.hostel_id}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, hostel_id: e.target.value })}
                >
                  <option value="">— Select a hostel —</option>
                  {activeHostels.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} · {h.total_rooms} room{h.total_rooms === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Room Type</label>
                <select
                  className="input"
                  value={bulkGenerating.room_type}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, room_type: e.target.value })}
                >
                  <option value="single">Single</option>
                  <option value="double">Double</option>
                  <option value="triple">Triple</option>
                  <option value="quad">Quad</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div>
                <label className="label">Prefix <span className="text-red-500">*</span></label>
                <input
                  className="input uppercase"
                  placeholder="e.g. LD"
                  value={bulkGenerating.prefix}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, prefix: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Starting Number</label>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  className="input tabular-nums"
                  value={bulkGenerating.start_number}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, start_number: Number(e.target.value) || 1 })}
                />
              </div>
              <div>
                <label className="label">How Many Rooms <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  inputMode="numeric"
                  className="input tabular-nums"
                  value={bulkGenerating.count}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, count: Number(e.target.value) || 1 })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Capacity per Room <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  inputMode="numeric"
                  className="input tabular-nums"
                  value={bulkGenerating.capacity}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, capacity: Number(e.target.value) || 1 })}
                />
              </div>
              <div>
                <label className="label">Amount per Bed / Month <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min={0}
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={bulkGenerating.amount_per_bed_per_month}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, amount_per_bed_per_month: Number(e.target.value) || 0 })}
                />
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Layers className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Preview</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bulkPreview.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center rounded-lg bg-white border border-slate-200 px-2 py-1 text-[11px] font-mono font-semibold text-slate-700"
                  >
                    {code}
                  </span>
                ))}
                {(bulkGenerating.count || 0) > bulkPreview.length && (
                  <span className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">
                    +{(bulkGenerating.count || 0) - bulkPreview.length} more
                  </span>
                )}
              </div>
              <div className="mt-2 text-[11px] text-slate-500">
                {bulkGenerating.count} room{bulkGenerating.count === 1 ? '' : 's'} with {bulkGenerating.capacity} bed{bulkGenerating.capacity === 1 ? '' : 's'} each.
                Total beds: <strong>{bulkGenerating.count * bulkGenerating.capacity}</strong>.
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setBulkGenerating(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveBulkRooms} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Generate {bulkGenerating.count} Room{bulkGenerating.count === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk add students */}
      <Modal
        open={!!creatingOccupants}
        onClose={() => setCreatingOccupants(null)}
        title="Add Students to Hostel"
        maxWidth="max-w-3xl"
      >
        {creatingOccupants && (() => {
          const hostelRooms = availableRoomsForHostel(creatingOccupants.hostel_id);
          const rowCount = creatingOccupants.students.length;

          const roomsForRow = (idx: number) => {
            const pickedElsewhere = new Map<number, number>();
            creatingOccupants.students.forEach((s, i) => {
              if (i === idx) return;
              if (s.room_id === '') return;
              const id = Number(s.room_id);
              pickedElsewhere.set(id, (pickedElsewhere.get(id) ?? 0) + 1);
            });
            const currentPick = Number(creatingOccupants.students[idx].room_id) || 0;
            return hostelRooms
              .map((r) => ({ ...r, remaining: r.available_beds - (pickedElsewhere.get(r.id) ?? 0) }))
              .filter((r) => r.remaining > 0 || r.id === currentPick);
          };

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="label">Hostel <span className="text-red-500">*</span></label>
                  <select
                    className="input"
                    value={creatingOccupants.hostel_id}
                    onChange={(e) => {
                      const v = e.target.value ? Number(e.target.value) : '';
                      setCreatingOccupants({
                        ...creatingOccupants,
                        hostel_id: v,
                        students: creatingOccupants.students.map((s) => ({ ...s, room_id: '' })),
                      });
                    }}
                  >
                    <option value="">— Select a hostel —</option>
                    {activeHostels.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} · {h.occupied_beds}/{h.total_beds} beds used
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Check-in Date <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    className="input"
                    value={creatingOccupants.check_in}
                    onChange={(e) => setCreatingOccupants({ ...creatingOccupants, check_in: e.target.value })}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-sky-50 border border-sky-100 p-3 flex items-start gap-2.5">
                <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
                  <CalendarClock className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed pt-0.5">
                  Billing starts on <strong>{monthLabel(paymentStartDate)}</strong> for all
                  new students (the global payment start date set by admin).
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-100">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Students ({rowCount})
                  </span>
                  <span className="text-[10px] text-slate-500 hidden sm:inline">
                    No login accounts are created.
                  </span>
                </div>
                <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                  {creatingOccupants.students.map((s, idx) => {
                    const rowRooms = roomsForRow(idx);
                    const pickedId = Number(s.room_id) || 0;
                    const pickedRow = pickedId ? rowRooms.find((r) => r.id === pickedId) : null;
                    const overflow = pickedRow ? pickedRow.remaining <= 0 : false;

                    return (
                      <div key={idx} className="p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            Student {idx + 1}
                          </span>
                          <button
                            onClick={() => removeStudentRow(idx)}
                            disabled={rowCount === 1}
                            title={rowCount === 1 ? 'At least one student required' : 'Remove this student'}
                            className="grid h-7 w-7 place-items-center rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            className="input"
                            placeholder={`Student ${idx + 1} full name`}
                            value={s.name}
                            onChange={(e) => updateStudentRow(idx, { name: e.target.value })}
                          />
                          <select
                            className="input"
                            value={s.room_id}
                            disabled={!creatingOccupants.hostel_id}
                            onChange={(e) => updateStudentRow(idx, {
                              room_id: e.target.value ? Number(e.target.value) : '',
                            })}
                          >
                            <option value="">
                              {creatingOccupants.hostel_id ? '— Pick a room —' : '— Pick a hostel first —'}
                            </option>
                            {rowRooms.map((r) => (
                              <option key={r.id} value={r.id}>
                                Room {r.room_number} · {r.room_type} · {r.remaining} free ·{' '}
                                {money(r.amount_per_bed_per_month)}/mo
                              </option>
                            ))}
                          </select>
                        </div>

                        {overflow && pickedRow && (
                          <p className="text-[10px] text-amber-600">
                            Room {pickedRow.room_number} is now full for this batch — pick another room.
                          </p>
                        )}

                        {creatingOccupants.hostel_id && rowRooms.length === 0 && (
                          <p className="text-[10px] text-amber-600">
                            No beds remaining in this hostel for new students.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                  <button
                    onClick={addStudentRow}
                    className="w-full flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-sky-300 px-3 py-2 text-[12px] font-semibold text-sky-700 hover:bg-sky-50 transition"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add another student
                  </button>
                </div>
              </div>

              {creatingOccupants.hostel_id && !hostelRooms.length && (
                <p className="text-[11px] text-amber-600">
                  No rooms with available beds in this hostel — generate rooms or pick another hostel.
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
                <button onClick={() => setCreatingOccupants(null)} className="btn-outline w-full sm:w-auto">
                  Cancel
                </button>
                <button onClick={saveOccupants} disabled={saving} className="btn-primary w-full sm:w-auto">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Add {rowCount} Student{rowCount === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Set global payment start date */}
      <Modal
        open={!!settingPaymentStart}
        onClose={() => setSettingPaymentStart(null)}
        title="Set Global Payment Start Date"
        maxWidth="max-w-lg"
      >
        {settingPaymentStart && (
          <div className="space-y-4">
            <div className="rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-100 p-3 flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-100 shadow-sm">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="text-[11px] text-slate-700 leading-relaxed">
                This sets the payment start date for <strong>every occupant</strong> — existing
                and future. All bills will be calculated from this month forward. New bookings
                inherit this date automatically.
              </div>
            </div>
            <div>
              <label className="label">Payment Start Month <span className="text-red-500">*</span></label>
              <input
                type="date"
                className="input"
                value={settingPaymentStart.payment_start_date}
                onChange={(e) => setSettingPaymentStart({ payment_start_date: e.target.value })}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Billing runs from the 1st of this month. Pick any date within the month.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'prev',     label: 'Previous month', offset: -1 },
                { key: 'current',  label: 'This month',     offset: 0 },
                { key: 'next',     label: 'Next month',     offset: 1 },
                { key: 'next2',    label: 'In 2 months',    offset: 2 },
              ].map((p) => (
                <button
                  key={p.key}
                  onClick={() => setSettingPaymentStart({ payment_start_date: monthStartOffset(p.offset) })}
                  className="rounded-full bg-slate-100 hover:bg-sky-100 hover:text-sky-700 px-3 py-1 text-[11px] font-semibold text-slate-600 transition"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="rounded-xl bg-slate-50 ring-1 ring-slate-100 p-3 flex items-center justify-between">
              <div className="text-[12px] text-slate-700">
                <strong className="text-slate-900">{occupants.length}</strong> occupant
                {occupants.length === 1 ? '' : 's'} will be updated.
              </div>
              {occupants.length === 0 && (
                <span className="text-[10px] uppercase tracking-wider font-bold text-sky-700">
                  Will apply to new students
                </span>
              )}
            </div>
            <div className="rounded-xl bg-amber-50 ring-1 ring-amber-100 p-3 flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-900 leading-relaxed">
                Existing payments stay attached to their original months. Only the billing
                window moves.
              </p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setSettingPaymentStart(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={submitPaymentStart} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
                Apply to {occupants.length} occupant{occupants.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Record payment */}
      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title={paying ? `Record Payment · ${paying.user_name}` : ''}
        maxWidth="max-w-lg"
      >
        {paying && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 sm:p-4 ring-1 ring-slate-100 grid grid-cols-3 gap-2 sm:gap-3 text-center">
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Rate</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-slate-900 mt-1 tabular-nums">
                  {money(paying.amount_per_bed_per_month)}
                </div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-emerald-600 font-semibold">Paid</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-emerald-700 mt-1 tabular-nums">
                  {money(paying.paid_this_month)}
                </div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-amber-600 font-semibold">Balance</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-amber-700 mt-1 tabular-nums">
                  {money(paying.balance_this_month)}
                </div>
              </div>
            </div>

            {paying.earliest_unpaid_month && (
              <div className="rounded-xl bg-sky-50 border border-sky-100 p-3 flex items-start gap-2.5">
                <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
                  <CalendarClock className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed pt-0.5">
                  Earliest unpaid month is <strong>{monthLabel(paying.earliest_unpaid_month)}</strong>.
                  The payment will be applied there first, then forward.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Amount <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min={0}
                  inputMode="decimal"
                  className="input tabular-nums"
                  value={(paying as any)._amount}
                  onChange={(e) => setPaying({ ...paying, _amount: Number(e.target.value) || 0 } as any)}
                />
              </div>
              <div>
                <label className="label">Apply From Month <span className="text-red-500">*</span></label>
                <input
                  type="date"
                  className="input"
                  value={(paying as any)._period_month}
                  onChange={(e) => setPaying({ ...paying, _period_month: e.target.value } as any)}
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  The payment goes to the earliest unpaid month, not later than the date chosen here.
                </p>
              </div>
              <div>
                <label className="label">Payment Date <span className="text-red-500">*</span></label>
                <input
                  type="date"
                  className="input"
                  value={(paying as any)._payment_date}
                  onChange={(e) => setPaying({ ...paying, _payment_date: e.target.value } as any)}
                />
              </div>
              <div>
                <label className="label">Method</label>
                <select
                  className="input"
                  value={(paying as any)._method}
                  onChange={(e) => setPaying({ ...paying, _method: e.target.value } as any)}
                >
                  <option value="cash">Cash</option>
                  <option value="mobile_money">Mobile Money</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="voucher">Voucher</option>
                </select>
              </div>
              <div>
                <label className="label">Reference (optional)</label>
                <input
                  className="input"
                  placeholder="e.g. MP240912ABC123"
                  value={(paying as any)._reference}
                  onChange={(e) => setPaying({ ...paying, _reference: e.target.value } as any)}
                />
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <input
                  className="input"
                  placeholder="Any remark…"
                  value={(paying as any)._notes}
                  onChange={(e) => setPaying({ ...paying, _notes: e.target.value } as any)}
                />
              </div>
            </div>

            <div className="rounded-xl bg-sky-50 border border-sky-100 p-3 flex items-start gap-2.5">
              <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
                <Wallet className="h-3.5 w-3.5" />
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed pt-0.5">
                If the amount exceeds <strong>{money(paying.amount_per_bed_per_month)}</strong>{' '}
                (the monthly rate), the surplus is applied to the following months automatically.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setPaying(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={submitPayment} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                Record Payment
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Occupant detail */}
      <Modal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing ? `Payments · ${viewing.user_name}` : ''}
        maxWidth="max-w-3xl"
      >
        {viewing && (
          <div className="space-y-4 sm:space-y-5">
            <div className="rounded-xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 border border-sky-100 p-3 sm:p-4 flex items-start gap-3 sm:gap-4">
              <div className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 grid place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[15px] sm:text-xl shadow-md shadow-sky-500/20">
                {viewing.user_name?.charAt(0).toUpperCase() || '?'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] sm:text-[15px] font-bold text-slate-900 truncate">
                  {viewing.user_name}
                </div>
                {viewing.user_username && (
                  <div className="text-[11px] sm:text-[12px] text-slate-600 mt-0.5 flex items-center gap-2 sm:gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1 truncate">
                      <AtSign className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate">{viewing.user_username}</span>
                    </span>
                  </div>
                )}
                <div className="text-[11px] sm:text-[12px] text-slate-600 mt-1.5 flex items-center gap-2 sm:gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <Home className="h-3 w-3 text-slate-400" /> {viewing.hostel_name}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Bed className="h-3 w-3 text-slate-400" /> Room {viewing.room_number}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-slate-400" /> Check-in {fmtDate(viewing.check_in)}
                  </span>
                  {viewing.payment_start_month && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3 w-3 text-slate-400" />
                      Billing from {monthLabel(viewing.payment_start_month)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 sm:p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  Monthly Rate
                </div>
                <div className="text-[12px] sm:text-[14px] font-bold text-slate-900 mt-1 tabular-nums">
                  {money(viewing.amount_per_bed_per_month)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 sm:p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-emerald-700 font-bold">
                  Total Paid
                </div>
                <div className="text-[12px] sm:text-[14px] font-bold text-emerald-700 mt-1 tabular-nums">
                  {money(viewing.total_paid)}
                </div>
                <div className="text-[9px] sm:text-[10px] text-emerald-600/80 mt-0.5">
                  {viewing.paid_months_count} month{viewing.paid_months_count === 1 ? '' : 's'}
                </div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-2.5 sm:p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-sky-700 font-bold">
                  Prepaid
                </div>
                <div className="text-[12px] sm:text-[14px] font-bold text-sky-700 mt-1 tabular-nums">
                  {money(viewing.prepaid_remaining)}
                </div>
                <div className="text-[9px] sm:text-[10px] text-sky-600/80 mt-0.5">
                  {viewing.prepaid_months_count > 0 ? `${viewing.prepaid_months_count} mo ahead` : 'None'}
                </div>
              </div>
              <div className={`rounded-xl border p-2.5 sm:p-3 text-center ${
                Number(viewing.balance_this_month) > 0 ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-slate-50/60'
              }`}>
                <div className={`text-[9px] sm:text-[10px] uppercase tracking-wider font-bold ${
                  Number(viewing.balance_this_month) > 0 ? 'text-amber-700' : 'text-slate-500'
                }`}>
                  Outstanding
                </div>
                <div className={`text-[12px] sm:text-[14px] font-bold mt-1 tabular-nums ${
                  viewing.is_billable === false
                    ? 'text-slate-400'
                    : Number(viewing.balance_this_month) > 0
                      ? 'text-amber-700'
                      : 'text-slate-500'
                }`}>
                  {viewing.is_billable === false
                    ? '—'
                    : Number(viewing.balance_this_month) > 0
                      ? money(viewing.balance_this_month)
                      : '✓'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center gap-2 px-3 sm:px-4 py-2.5 bg-gradient-to-r from-sky-50 via-white to-emerald-50 border-b border-slate-100">
                <div className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                  Monthly Breakdown
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-sky-200 to-emerald-200" />
              </div>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-[11px] sm:text-[12px]">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-slate-50/95 backdrop-blur">
                      <th className="text-left px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">Month</th>
                      <th className="text-right px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">Charge</th>
                      <th className="text-right px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">Paid</th>
                      <th className="text-right px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">Bal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewing.monthly_breakdown.map((m) => (
                      <tr key={m.month} className={`border-t border-slate-100 ${m.is_future ? 'bg-sky-50/40' : ''}`}>
                        <td className="px-3 sm:px-4 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{monthLabel(m.month)}</span>
                            {m.is_future && (
                              <span className="inline-flex items-center rounded-full bg-sky-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                                Prepaid
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-slate-700 tabular-nums">
                          {money(m.charge)}
                        </td>
                        <td className={`px-3 sm:px-4 py-2.5 text-right font-semibold tabular-nums ${
                          m.is_future ? 'text-sky-700' : 'text-emerald-700'
                        }`}>
                          {money(m.paid)}
                        </td>
                        <td className={`px-3 sm:px-4 py-2.5 text-right font-semibold tabular-nums ${
                          Number(m.balance) > 0 ? 'text-amber-700' : 'text-slate-400'
                        }`}>
                          {Number(m.balance) > 0 ? money(m.balance) : '✓'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center gap-2 px-3 sm:px-4 py-2.5 bg-gradient-to-r from-emerald-50 via-white to-white border-b border-slate-100">
                <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Payment History
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-emerald-200 to-sky-100" />
                <div className="text-[10px] font-bold text-emerald-700">
                  {viewing.payments.length}
                </div>
              </div>
              {viewing.payments.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-[12px]">
                  No payments recorded yet.
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-[11px] sm:text-[12px]">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-slate-50/95 backdrop-blur">
                        <th className="text-left px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">Paid</th>
                        <th className="text-left px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">For</th>
                        <th className="text-left px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500 hidden sm:table-cell">Method</th>
                        <th className="text-right px-3 sm:px-4 py-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">Amount</th>
                        <th className="w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewing.payments.map((p) => {
                        const futurePay = isFutureMonth(p.period_month);
                        return (
                          <tr key={p.id} className={`border-t border-slate-100 ${futurePay ? 'bg-sky-50/30' : ''}`}>
                            <td className="px-3 sm:px-4 py-2.5 text-slate-700 whitespace-nowrap">
                              {fmtDate(p.payment_date)}
                            </td>
                            <td className="px-3 sm:px-4 py-2.5 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={futurePay ? 'text-sky-700 font-semibold' : 'text-slate-600'}>
                                  {monthLabel(p.period_month)}
                                </span>
                                {futurePay && (
                                  <span className="inline-flex items-center rounded-full bg-sky-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-sky-700">
                                    Future
                                  </span>
                                )}
                              </div>
                              <div className="text-[9px] text-slate-500 sm:hidden mt-0.5">
                                {PAYMENT_LABELS[p.payment_method]}
                                {p.reference && ` · ${p.reference}`}
                              </div>
                            </td>
                            <td className="px-3 sm:px-4 py-2.5 text-slate-600 hidden sm:table-cell">
                              {PAYMENT_LABELS[p.payment_method]}
                            </td>
                            <td className="px-3 sm:px-4 py-2.5 text-right font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                              {money(p.amount)}
                            </td>
                            <td className="px-1 sm:px-2 py-2.5 text-right">
                              <button
                                onClick={() => requestDeletePayment(p)}
                                className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setViewing(null)} className="btn-outline w-full sm:w-auto">Close</button>
              <button
                onClick={() => { openPayment(viewing as any); setViewing(null); }}
                className="btn-primary w-full sm:w-auto"
              >
                <DollarSign className="h-4 w-4" /> Record Payment
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Generic confirm */}
      <Modal
        open={!!confirm}
        onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.title ?? ''}
        maxWidth="max-w-md"
      >
        {confirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                confirm.variant === 'danger'
                  ? 'bg-red-50 text-red-600 ring-red-100'
                  : confirm.variant === 'success'
                    ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                    : confirm.variant === 'warning'
                      ? 'bg-amber-50 text-amber-600 ring-amber-100'
                      : 'bg-sky-50 text-sky-600 ring-sky-100'
              }`}>
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1">{confirm.message}</p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => setConfirm(null)}
                disabled={confirmBusy}
                className="btn-outline w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                onClick={runConfirm}
                disabled={confirmBusy}
                className={`w-full sm:w-auto ${
                  confirm.variant === 'danger'
                    ? 'btn-danger'
                    : confirm.variant === 'success'
                      ? 'btn-success'
                      : confirm.variant === 'warning'
                        ? 'btn-warning'
                        : 'btn-primary'
                }`}
              >
                {confirmBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : confirm.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Receipt preview */}
      {receipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
          onClick={(e) => { if (e.target === e.currentTarget) setReceipt(null); }}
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
                    <> · {money(receipt.topUpAmount)}</>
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
                >
                  <ExternalLink size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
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
                  <img
                    src={receipt.url}
                    alt={`Payment receipt for ${receipt.booking.full_name}`}
                    className="mx-auto block max-h-[75vh] max-w-full rounded-lg object-contain"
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
                <strong>Amount:</strong> {money(receipt.booking.payment_amount)}
              </p>
              <p className="text-xs text-gray-400">
                File: {receipt.fileName} · {Math.round(receipt.size / 1024)} KB · {receipt.mimeType} · first bytes: {receipt.magicHex}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Booking confirm */}
      {bookingConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !bookingConfirmBusy) setBookingConfirm(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
                bookingConfirm.variant === 'success'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-red-100 text-red-700'
              }`}>
                {bookingConfirm.variant === 'success'
                  ? <ShieldCheck size={20} />
                  : <ShieldAlert size={20} />}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-bold text-gray-900">
                  {bookingConfirm.title}
                </h3>
                <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                  {bookingConfirm.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBookingConfirm(null)}
                disabled={bookingConfirmBusy}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runBookingConfirm()}
                disabled={bookingConfirmBusy}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                  bookingConfirm.variant === 'success'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {bookingConfirmBusy && <Loader2 size={14} className="animate-spin" />}
                {bookingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ══════════════════════════════════════════════════════════════════ */

const TONES: Record<string, any> = {
  sky:     { bg: 'bg-sky-50',     text: 'text-sky-600',     ring: 'ring-sky-100',     gradient: 'from-sky-500 to-sky-400' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', ring: 'ring-emerald-100', gradient: 'from-emerald-500 to-emerald-400' },
  amber:   { bg: 'bg-amber-50',   text: 'text-amber-600',   ring: 'ring-amber-100',   gradient: 'from-amber-500 to-amber-400' },
  rose:    { bg: 'bg-rose-50',    text: 'text-rose-600',    ring: 'ring-rose-100',    gradient: 'from-rose-500 to-rose-400' },
  slate:   { bg: 'bg-slate-50',   text: 'text-slate-600',   ring: 'ring-slate-200',   gradient: 'from-slate-500 to-slate-400' },
  violet:  { bg: 'bg-violet-50',  text: 'text-violet-600',  ring: 'ring-violet-100',  gradient: 'from-violet-500 to-violet-400' },
};

function StatCard({
  label, value, icon: Icon, tone = 'sky', sub, compact = false,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  tone?: keyof typeof TONES;
  sub?: string;
  compact?: boolean;
}) {
  const t = TONES[tone] ?? TONES.sky;
  return (
    <div className={`card !p-3 ${compact ? '' : '!p-4'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-bold truncate">
            {label}
          </div>
          <div className="text-[16px] sm:text-[18px] font-bold text-slate-900 mt-1 tabular-nums truncate">
            {value}
          </div>
          {sub && (
            <div className="text-[9px] sm:text-[10px] text-slate-500 mt-0.5 truncate">
              {sub}
            </div>
          )}
        </div>
        <div className={`grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-lg ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

function KebabMenu({
  children,
  estimatedHeight = 200,
}: {
  children: (close: () => void) => React.ReactNode;
  estimatedHeight?: number;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const menuWidth = 200;
    const viewportH = window.innerHeight;
    const fitsBelow = rect.bottom + estimatedHeight + 8 < viewportH;
    const left = Math.min(Math.max(8, rect.right - menuWidth), window.innerWidth - menuWidth - 8);
    const top = fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - estimatedHeight - 4);
    setCoords({ top, left });
  }, [open, estimatedHeight]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (btnRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 transition"
        aria-label="More actions"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && coords && (
        <div
          ref={menuRef}
          className="fixed z-[80] w-[200px] rounded-xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden py-1"
          style={{ top: coords.top, left: coords.left }}
          onClick={(e) => e.stopPropagation()}
        >
          {children(close)}
        </div>
      )}
    </>
  );
}

function MenuItem({
  icon: Icon, label, onClick, tone = 'default',
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  tone?: 'default' | 'danger' | 'success';
}) {
  const cls =
    tone === 'danger'
      ? 'text-red-600 hover:bg-red-50'
      : tone === 'success'
        ? 'text-emerald-600 hover:bg-emerald-50'
        : 'text-slate-700 hover:bg-slate-50';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-3 py-2 text-[12.5px] font-semibold transition ${cls}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  );
}

function MenuSeparator() {
  return <div className="h-px bg-slate-100 my-1" />;
}

function HostelCard({
  hostel, money, financials, onEdit, onArchive, onDelete, onAddRoom,
}: {
  hostel: Hostel;
  money: (n: number) => string;
  financials: HostelFinancials | undefined;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onAddRoom: () => void;
}) {
  const genderCls =
    hostel.gender === 'male'
      ? 'bg-sky-50 text-sky-700 ring-sky-200'
      : hostel.gender === 'female'
        ? 'bg-pink-50 text-pink-700 ring-pink-200'
        : 'bg-violet-50 text-violet-700 ring-violet-200';

  return (
    <div className={`card overflow-hidden !p-0 ${!hostel.is_active ? 'opacity-70' : ''}`}>
      <div className="p-4 border-b border-slate-100">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold text-slate-900 truncate">{hostel.name}</h3>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ${genderCls}`}>
                {hostel.gender}
              </span>
              {!hostel.is_active && (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  Archived
                </span>
              )}
              {hostel.outlet_name && (
                <span className="text-[10px] text-slate-500">· {hostel.outlet_name}</span>
              )}
            </div>
          </div>
          <KebabMenu estimatedHeight={200}>
            {(close) => (
              <>
                <MenuItem icon={Pencil} label="Edit hostel" onClick={() => { close(); onEdit(); }} />
                <MenuItem icon={Plus} label="Add room" onClick={() => { close(); onAddRoom(); }} />
                <MenuSeparator />
                <MenuItem
                  icon={hostel.is_active ? Archive : ArchiveRestore}
                  label={hostel.is_active ? 'Archive' : 'Restore'}
                  onClick={() => { close(); onArchive(); }}
                />
                <MenuItem
                  icon={Trash2}
                  label="Delete permanently"
                  tone="danger"
                  onClick={() => { close(); onDelete(); }}
                />
              </>
            )}
          </KebabMenu>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-slate-100 border-b border-slate-100">
        <div className="p-3 text-center">
          <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Rooms</div>
          <div className="text-[16px] font-bold text-slate-900 mt-0.5 tabular-nums">
            {hostel.total_rooms}
          </div>
        </div>
        <div className="p-3 text-center">
          <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Occupied</div>
          <div className="text-[16px] font-bold text-slate-900 mt-0.5 tabular-nums">
            {hostel.occupied_beds}
            <span className="text-[11px] text-slate-400 font-normal"> / {hostel.total_beds}</span>
          </div>
        </div>
        <div className="p-3 text-center">
          <div className="text-[9px] uppercase tracking-wider text-emerald-600 font-bold">Received</div>
          <div className="text-[14px] sm:text-[16px] font-bold text-emerald-700 mt-0.5 tabular-nums">
            {money(financials?.received ?? 0)}
          </div>
        </div>
        <div className="p-3 text-center">
          <div className={`text-[9px] uppercase tracking-wider font-bold ${
            (financials?.outstanding ?? 0) > 0 ? 'text-amber-600' : 'text-slate-500'
          }`}>
            Outstanding
          </div>
          <div className={`text-[14px] sm:text-[16px] font-bold mt-0.5 tabular-nums ${
            (financials?.outstanding ?? 0) > 0 ? 'text-amber-700' : 'text-slate-400'
          }`}>
            {(financials?.outstanding ?? 0) > 0 ? money(financials!.outstanding) : '✓'}
          </div>
        </div>
      </div>

      {(financials?.prepaid ?? 0) > 0 && (
        <div className="px-4 py-2.5 bg-sky-50/50 border-b border-sky-100 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-sky-700">
            <PiggyBank className="h-3.5 w-3.5" />
            Prepaid
          </span>
          <span className="text-sky-700 tabular-nums font-bold">
            {money(financials!.prepaid)}
            <span className="text-[10px] text-sky-600 font-normal ml-1">
              · {financials!.prepaidMonths} month{financials!.prepaidMonths === 1 ? '' : 's'} ahead
            </span>
          </span>
        </div>
      )}

      <div className="px-4 py-3 bg-slate-50/60 flex items-center justify-between gap-3">
        <div className="text-[11px] text-slate-600">
          <strong className="text-slate-800">{financials?.occupantCount ?? 0}</strong>{' '}
          active occupant{(financials?.occupantCount ?? 0) === 1 ? '' : 's'}
        </div>
        <button
          onClick={onAddRoom}
          className="text-[11px] font-bold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1"
        >
          <Plus className="h-3 w-3" /> Add Room
        </button>
      </div>
    </div>
  );
}