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
  MoreVertical, Filter, X, HelpCircle, Wallet,
  DollarSign, Building2, Calendar,
  CreditCard, Eye, LogOut, AtSign, AlertTriangle,
  Pencil, Archive, ArchiveRestore, DoorOpen, Sparkles, Layers,
  TrendingUp, Clock, CircleDollarSign, PiggyBank, CalendarClock,
} from 'lucide-react';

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
  /** Raw sum of future-month payments */
  prepaid_total: number;
  /** Portion of prepaid already offset against the current month's unpaid balance */
  prepaid_applied: number;
  /** Money truly available for future months (after offsetting current) */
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

type Tab = 'occupants' | 'hostels' | 'rooms';

interface DraftStudent {
  name: string;
  room_id: number | '';
  notes: string;
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash', mobile_money: 'Mobile Money', bank: 'Bank Transfer', voucher: 'Voucher',
};

const monthLabel = (iso: string) => {
  try { return new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }); }
  catch { return iso; }
};

const isFutureMonth = (iso: string) => {
  try {
    const d = new Date(iso);
    const now = new Date();
    return d > new Date(now.getFullYear(), now.getMonth() + 1, 0);
  } catch { return false; }
};

const currentMonthStart = (): string => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

export default function HostelsPage() {
  const [me, setMe] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>('occupants');

  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [occupants, setOccupants] = useState<Occupant[]>([]);
  const [outlets, setOutlets] = useState<any[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [hostelFilter, setHostelFilter] = useState<number | 'all'>('all');
  const [balanceOnly, setBalanceOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const [selectedRoomIds, setSelectedRoomIds] = useState<Set<number>>(new Set());

  const [editingHostel, setEditingHostel] = useState<any | null>(null);
  const [editingRoom, setEditingRoom] = useState<any | null>(null);
  const [bulkGenerating, setBulkGenerating] = useState<any | null>(null);

  const [creatingOccupants, setCreatingOccupants] = useState<{
    hostel_id: number | '';
    check_in: string;
    payment_start_date: string;
    students: DraftStudent[];
  } | null>(null);

  const [settingPaymentStart, setSettingPaymentStart] = useState<{
    hostel_id: number | 'all';
    payment_start_date: string;
  } | null>(null);

  const [paying, setPaying] = useState<Occupant | null>(null);
  const [viewing, setViewing] = useState<OccupantDetail | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const canManagePaymentStart = !!(me && ['admin', 'coo', 'manager'].includes(me.role));

  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [hostelsRes, occupantsRes, outletsRes] = await Promise.all([
        api.get('/hostel-management', { params: { include_archived: showArchived ? 1 : 0 } })
          .catch(() => ({ data: [] })),
        api.get('/hostel-management/occupants').catch(() => ({ data: [] })),
        api.get('/outlets').catch(() => ({ data: [] })),
      ]);

      const rawH = Array.isArray(hostelsRes.data) ? hostelsRes.data : (hostelsRes.data?.data ?? []);
      setHostels(rawH);

      const rawO = Array.isArray(occupantsRes.data) ? occupantsRes.data : (occupantsRes.data?.data ?? []);
      setOccupants(rawO);

      const rawOut = Array.isArray(outletsRes.data) ? outletsRes.data : (outletsRes.data?.data ?? []);
      setOutlets(rawOut);

      setSelectedRoomIds(new Set());
    } catch {
      toast.error('Failed to load hostel data');
    } finally { setLoading(false); }
  }, [showArchived]);

  useEffect(() => { load(); }, [load]);

  const money = fmtMoney;
  const num = fmtNum;

  const allRooms = useMemo(
    () => hostels.flatMap((h) => h.rooms.map((r) => ({ ...r, hostel_name: h.name }))),
    [hostels]
  );

  const hostelFinancials = useMemo(() => {
    const map: Record<number, HostelFinancials> = {};

    hostels.forEach((h) => {
      map[h.id] = {
        expected: 0, received: 0, outstanding: 0, prepaid: 0, prepaidMonths: 0, occupantCount: 0,
      };
    });

    occupants.forEach((o) => {
      const bucket = map[o.hostel_id];
      if (!bucket) return;
      if (o.is_billable !== false) {
        bucket.expected    += Number(o.amount_per_bed_per_month ?? 0);
        bucket.received    += Number(o.paid_this_month ?? 0);
        bucket.outstanding += Number(o.balance_this_month ?? 0);
      }
      /* Only the truly-remaining prepaid counts. */
      bucket.prepaid       += Number(o.prepaid_remaining ?? 0);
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
      result = result.filter(
        (o) =>
          o.user_name.toLowerCase().includes(q) ||
          (o.user_username || '').toLowerCase().includes(q) ||
          o.room_number.toLowerCase().includes(q) ||
          o.hostel_name.toLowerCase().includes(q)
      );
    }
    return result;
  }, [occupants, hostelFilter, balanceOnly, search]);

  const filteredRooms = useMemo(() => {
    let result = [...allRooms];
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (r) =>
          r.room_number.toLowerCase().includes(q) ||
          (r.hostel_name || '').toLowerCase().includes(q) ||
          r.room_type.toLowerCase().includes(q)
      );
    }
    return result;
  }, [allRooms, search]);

  const stats = useMemo(() => {
    const totalBeds = hostels.reduce((s, h) => s + Number(h.total_beds), 0);
    const occupiedBeds = hostels.reduce((s, h) => s + Number(h.occupied_beds), 0);

    const billable = occupants.filter((o) => o.is_billable !== false);

    const totalExpected  = billable.reduce((s, o) => s + Number(o.amount_per_bed_per_month), 0);
    const totalPaid      = billable.reduce((s, o) => s + Number(o.paid_this_month), 0);
    const totalBalance   = billable.reduce((s, o) => s + Number(o.balance_this_month), 0);
    /* Truly-remaining prepaid — no double counting. */
    const totalPrepaid   = occupants.reduce((s, o) => s + Number(o.prepaid_remaining ?? 0), 0);
    const totalPrepaidMonths = occupants.reduce((s, o) => s + Number(o.prepaid_months_count ?? 0), 0);
    const collectionPct  = totalExpected > 0
      ? Math.min(100, Math.round((totalPaid / totalExpected) * 100))
      : 0;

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
    try { await confirm.onConfirm(); setConfirm(null); } finally { setConfirmBusy(false); }
  };

  /* ── Hostel actions ─────────────────────────────────────────── */
  const openNewHostel = () => {
    setEditingHostel({
      id: null, name: '', gender: 'male',
      outlet_id: outlets.find((o) => o.type === 'hostel')?.id ?? outlets[0]?.id ?? '',
    });
  };

  const openEditHostel = (hostel: Hostel) => {
    setEditingHostel({ id: hostel.id, name: hostel.name, gender: hostel.gender, outlet_id: hostel.outlet_id });
  };

  const saveHostel = async () => {
    if (!editingHostel) return;
    if (!editingHostel.name?.trim()) return toast.error('Hostel name is required');
    if (!editingHostel.outlet_id) return toast.error('Outlet is required');
    setSaving(true);
    try {
      const payload = {
        name: editingHostel.name.trim(), gender: editingHostel.gender,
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
    } catch (e) { toast.error(getErr(e, 'Failed to save hostel')); }
    finally { setSaving(false); }
  };

  const requestArchiveHostel = (hostel: Hostel) =>
    setConfirm({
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
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestDeleteHostel = (hostel: Hostel) =>
    setConfirm({
      title: `Delete ${hostel.name}?`,
      message: `This permanently removes the hostel, its ${hostel.total_rooms} room(s), and any booking history.`,
      confirmLabel: 'Delete permanently',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/hostel-management/hostels/${hostel.id}`);
          toast.success('Hostel deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ── Room actions ───────────────────────────────────────────── */
  const openNewRoom = (hostelId?: number) => {
    setEditingRoom({
      id: null, hostel_id: hostelId ?? activeHostels[0]?.id ?? '',
      room_number: '', room_type: 'double', capacity: 2, amount_per_bed_per_month: 150000,
    });
  };

  const openEditRoom = (room: HostelRoom) => {
    setEditingRoom({
      id: room.id, hostel_id: room.hostel_id, room_number: room.room_number,
      room_type: room.room_type, capacity: room.capacity,
      amount_per_bed_per_month: room.amount_per_bed_per_month,
    });
  };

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
    } catch (e) { toast.error(getErr(e, 'Failed to save room')); }
    finally { setSaving(false); }
  };

  const requestDeleteRoom = (room: HostelRoom) =>
    setConfirm({
      title: `Delete Room ${room.room_number}?`,
      message: 'Permanently removes the room. Rooms with active occupants cannot be deleted.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/hostel-management/rooms/${room.id}`);
          toast.success('Room deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ── Bulk room actions ──────────────────────────────────────── */
  const openBulkGenerate = () => {
    setBulkGenerating({
      hostel_id: activeHostels[0]?.id ?? '', prefix: 'LD', start_number: 1, count: 10,
      room_type: 'double', capacity: 2, amount_per_bed_per_month: 150000,
    });
  };

  const bulkPreview = useMemo(() => {
    if (!bulkGenerating) return [];
    const out: string[] = [];
    const count = Math.min(Number(bulkGenerating.count) || 0, 6);
    for (let i = 0; i < count; i++) {
      const n = (Number(bulkGenerating.start_number) || 1) + i;
      out.push(bulkGenerating.prefix + String(n).padStart(2, '0'));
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
    } catch (e) { toast.error(getErr(e, 'Failed to generate rooms')); }
    finally { setSaving(false); }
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
          if (data.blocked?.length) toast.warning(`${data.deleted.length} deleted · ${data.blocked.length} skipped`);
          else toast.success(`${data.deleted.length} room(s) deleted`);
          clearSelection();
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });
  };

  /* ── Occupants — bulk add ───────────────────────────────────── */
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
      payment_start_date: currentMonthStart(),
      students: [{ name: '', room_id: '', notes: '' }],
    });
  };

  const addStudentRow = () =>
    setCreatingOccupants((c) =>
      c ? { ...c, students: [...c.students, { name: '', room_id: '', notes: '' }] } : c
    );

  const removeStudentRow = (idx: number) =>
    setCreatingOccupants((c) =>
      c ? { ...c, students: c.students.filter((_, i) => i !== idx) } : c
    );

  const updateStudentRow = (idx: number, patch: Partial<DraftStudent>) =>
    setCreatingOccupants((c) =>
      c
        ? { ...c, students: c.students.map((s, i) => (i === idx ? { ...s, ...patch } : s)) }
        : c
    );

  const saveOccupants = async () => {
    if (!creatingOccupants) return;
    if (!creatingOccupants.hostel_id) return toast.error('Hostel is required');
    if (!creatingOccupants.check_in) return toast.error('Check-in date is required');

    const cleaned = creatingOccupants.students
      .map((s) => ({ ...s, name: s.name.trim() }))
      .filter((s) => s.name.length > 0);

    if (!cleaned.length) return toast.error('Add at least one student name');
    if (cleaned.some((s) => !s.room_id))
      return toast.error('Select a room for every student');

    setSaving(true);
    try {
      const { data } = await api.post('/hostel-management/occupants/bulk-store', {
        hostel_id: Number(creatingOccupants.hostel_id),
        check_in: creatingOccupants.check_in,
        payment_start_date:
          creatingOccupants.payment_start_date || creatingOccupants.check_in,
        students: cleaned.map((s) => ({
          name: s.name,
          room_id: Number(s.room_id),
          notes: s.notes?.trim() || null,
        })),
      });

      toast.success(data.message || 'Students added');
      if (data.failed?.length) {
        toast.warning(
          `${data.failed.length} skipped: ${data.failed.map((f: any) => `${f.name} (${f.reason})`).join(' · ')}`
        );
      }

      setCreatingOccupants(null);
      await load();
      setTab('occupants');
    } catch (e) { toast.error(getErr(e, 'Failed to add students')); }
    finally { setSaving(false); }
  };

  /* ── Bulk set payment start ─────────────────────────────────── */
  const openBulkSetPaymentStart = () => {
    setSettingPaymentStart({
      hostel_id: hostelFilter !== 'all' ? hostelFilter : 'all',
      payment_start_date: currentMonthStart(),
    });
  };

  const previewAffectedCount = useMemo(() => {
    if (!settingPaymentStart) return 0;
    if (settingPaymentStart.hostel_id === 'all') return occupants.length;
    return occupants.filter((o) => o.hostel_id === settingPaymentStart.hostel_id).length;
  }, [settingPaymentStart, occupants]);

  const submitPaymentStart = async () => {
    if (!settingPaymentStart) return;
    if (!settingPaymentStart.payment_start_date) return toast.error('Pick a date');
    if (previewAffectedCount === 0) return toast.error('No active occupants match the selection.');

    setSaving(true);
    try {
      const payload: any = { payment_start_date: settingPaymentStart.payment_start_date };
      if (settingPaymentStart.hostel_id !== 'all') {
        payload.hostel_id = Number(settingPaymentStart.hostel_id);
      }
      const { data } = await api.post('/hostel-management/occupants/bulk-payment-start', payload);
      toast.success(data.message || 'Payment start date updated');
      setSettingPaymentStart(null);
      await load();
    } catch (e) { toast.error(getErr(e, 'Failed to update payment start')); }
    finally { setSaving(false); }
  };

  /* ── Payments / detail / checkout ───────────────────────────── */
  const openPayment = (occupant: Occupant) => {
    /* Prefer the earliest unpaid month — falls back to billing start,
       then to current month. */
    const defaultPeriod =
      occupant.earliest_unpaid_month
      ?? (occupant.is_billable === false ? occupant.payment_start_month : null)
      ?? currentMonthStart();

    setPaying({
      ...occupant,
      _amount:
        Number(occupant.balance_this_month) ||
        Number(occupant.amount_per_bed_per_month),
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
    } catch (e) { toast.error(getErr(e, 'Failed to record payment')); }
    finally { setSaving(false); }
  };

  const openDetail = async (occupant: Occupant) => {
    try {
      const { data } = await api.get(`/hostel-management/occupants/${occupant.id}`);
      setViewing(data);
    } catch (e) { toast.error(getErr(e)); }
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
        } catch (e) { toast.error(getErr(e)); }
      },
    });
  };

  const requestCheckout = (occupant: Occupant) =>
    setConfirm({
      title: `Check out ${occupant.user_name}?`,
      message: `They will be removed from ${occupant.hostel_name} · Room ${occupant.room_number}.`,
      confirmLabel: 'Check out',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.post(`/hostel-management/occupants/${occupant.id}/checkout`, {});
          toast.success('Checked out');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const renderOccupantActions = (o: Occupant) => (close: () => void) => (
    <>
      <MenuItem icon={Eye} label="View details" onClick={() => { close(); openDetail(o); }} />
      <MenuItem icon={DollarSign} label="Record payment" tone="success"
        onClick={() => { close(); openPayment(o); }} />
      <MenuSeparator />
      <MenuItem icon={LogOut} label="Check out" tone="danger"
        onClick={() => { close(); requestCheckout(o); }} />
    </>
  );

  const renderRoomActions = (r: HostelRoom) => (close: () => void) => (
    <>
      <MenuItem icon={Pencil} label="Edit room"
        onClick={() => { close(); openEditRoom(r); }} />
      <MenuSeparator />
      <MenuItem icon={Trash2} label="Delete room" tone="danger"
        onClick={() => { close(); requestDeleteRoom(r); }} />
    </>
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Hostel Management"
        subtitle="Occupants · Hostels · Rooms · Monthly payments"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {canManagePaymentStart && tab === 'occupants' && occupants.length > 0 && (
              <button className="btn-outline" onClick={openBulkSetPaymentStart}>
                <CalendarClock className="h-4 w-4" />
                <span className="hidden sm:inline">Set Payment Start</span>
                <span className="sm:hidden">Start Date</span>
              </button>
            )}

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

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
        <StatCard label="Active Hostels" value={num(stats.hostels)} icon={Building2} tone="sky"
          sub={`${stats.totalBeds} total beds`} compact />
        <StatCard label="Occupancy" value={`${stats.occupancyRate}%`} icon={Users}
          tone={stats.occupancyRate >= 90 ? 'amber' : 'emerald'}
          sub={`${stats.occupiedBeds} / ${stats.totalBeds} beds`} compact />
        <StatCard label="Expected" value={money(stats.totalExpected)} icon={TrendingUp}
          tone="slate" sub="This month" compact />
        <StatCard label="Actually Collected" value={money(stats.totalPaid)} icon={CircleDollarSign}
          tone="emerald" sub={`${stats.collectionPct}% of expected`} compact />
        <StatCard label="Outstanding" value={money(stats.totalBalance)} icon={Clock}
          tone={stats.totalBalance > 0 ? 'amber' : 'emerald'}
          sub={stats.totalBalance > 0 ? 'Still owed this month' : 'All settled'} compact />
        <StatCard label="Prepaid" value={money(stats.totalPrepaid)} icon={PiggyBank}
          tone={stats.totalPrepaid > 0 ? 'violet' : 'slate'}
          sub={stats.totalPrepaid > 0 ? `${stats.totalPrepaidMonths} month${stats.totalPrepaidMonths === 1 ? '' : 's'} ahead` : 'No future credits'} compact />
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

      <div className="mb-4">
        <ResponsiveTabs
          tabs={[
            { key: 'occupants' as Tab, label: 'Occupants', icon: Users },
            { key: 'hostels'   as Tab, label: 'Hostels',   icon: Building2 },
            { key: 'rooms'     as Tab, label: 'Rooms',     icon: DoorOpen },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {/* ══ TAB 1 — OCCUPANTS ══════════════════════════════════════ */}
      {tab === 'occupants' && (
        <>
          <div className="card mb-4 !p-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input className="input pl-10 pr-10"
                  placeholder="Search occupant, room, hostel…"
                  value={search} onChange={(e) => setSearch(e.target.value)} />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100">
                    <X className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                )}
              </div>
              <button onClick={() => setShowFilters((v) => !v)}
                className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}>
                <Filter className="h-4 w-4" />
                <span className="hidden sm:inline">Filters</span>
                {(hostelFilter !== 'all' || balanceOnly) && (
                  <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />
                )}
              </button>

              {canManagePaymentStart && occupants.length > 0 && (
                <button
                  onClick={openBulkSetPaymentStart}
                  className="btn-outline shrink-0"
                  title="Set payment start date for all occupants"
                >
                  <CalendarClock className="h-4 w-4" />
                  <span className="hidden sm:inline">Payment Start</span>
                </button>
              )}
            </div>

            {showFilters && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                <div>
                  <label className="label">Hostel</label>
                  <select className="input" value={hostelFilter}
                    onChange={(e) => setHostelFilter(e.target.value === 'all' ? 'all' : +e.target.value)}>
                    <option value="all">All hostels</option>
                    {activeHostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={balanceOnly}
                      onChange={(e) => setBalanceOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 shrink-0" />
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
                        {occupants.length ? 'No occupants match the filters.' : 'No occupants yet — click "Add Students" to assign students to rooms.'}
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
                      }`}>Balance</div>
                      <div className={`text-[12px] font-bold mt-0.5 tabular-nums ${
                        billingNotStarted
                          ? 'text-slate-400'
                          : hasBalance ? 'text-amber-700' : 'text-slate-400'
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
                {hostels.filter((h) => h.is_active).length} active hostel{hostels.filter((h) => h.is_active).length === 1 ? '' : 's'}
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300" />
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
                  onSetPaymentStart={
                    canManagePaymentStart
                      ? () => {
                          setSettingPaymentStart({
                            hostel_id: h.id,
                            payment_start_date: currentMonthStart(),
                          });
                        }
                      : undefined
                  }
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
                <input className="input pl-10 pr-10"
                  placeholder="Search room, hostel or type…"
                  value={search} onChange={(e) => setSearch(e.target.value)} />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100">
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
                      <input type="checkbox"
                        checked={
                          filteredRooms.filter((r) => r.active_occupants === 0).length > 0 &&
                          filteredRooms.filter((r) => r.active_occupants === 0)
                            .every((r) => selectedRoomIds.has(r.id))
                        }
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-slate-300"
                        title="Select all deletable rooms" />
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
                      <tr key={r.id}
                        className={`border-b border-slate-100 last:border-0 transition ${
                          isSelected ? 'bg-sky-50/60' : 'hover:bg-slate-50/60'
                        }`}>
                        <td className="px-3 py-2.5">
                          <input type="checkbox" checked={isSelected} disabled={occupied}
                            onChange={() => toggleSelectedIfAllowed(r)}
                            className="h-4 w-4 rounded border-slate-300 disabled:opacity-40 disabled:cursor-not-allowed"
                            title={occupied ? 'Cannot delete — room has occupants' : 'Select for deletion'} />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                              occupied ? 'bg-amber-50 text-amber-600 ring-1 ring-amber-100'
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
                        {allRooms.length ? 'No rooms match the search.' : 'No rooms yet — click "Generate Rooms" to get started.'}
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
                        aria-label={isSelected ? 'Deselect room' : 'Select room'}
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

      {/* ══ MODALS ═══════════════════════════════════════════════════ */}

      {/* CREATE / EDIT HOSTEL */}
      <Modal open={!!editingHostel} onClose={() => setEditingHostel(null)}
        title={editingHostel?.id ? 'Edit Hostel' : 'Add Hostel'} maxWidth="max-w-md">
        {editingHostel && (
          <div className="space-y-4">
            <div>
              <label className="label">Hostel Name <span className="text-red-500">*</span></label>
              <input className="input" placeholder="e.g. Dove Male Hostel"
                value={editingHostel.name}
                onChange={(e) => setEditingHostel({ ...editingHostel, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Gender</label>
              <select className="input" value={editingHostel.gender}
                onChange={(e) => setEditingHostel({ ...editingHostel, gender: e.target.value })}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
            <div>
              <label className="label">Outlet</label>
              <select className="input" value={editingHostel.outlet_id}
                onChange={(e) => setEditingHostel({ ...editingHostel, outlet_id: e.target.value })}>
                <option value="">— Select an outlet —</option>
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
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

      {/* CREATE / EDIT ROOM */}
      <Modal open={!!editingRoom} onClose={() => setEditingRoom(null)}
        title={editingRoom?.id ? 'Edit Room' : 'Add Room'} maxWidth="max-w-lg">
        {editingRoom && (
          <div className="space-y-4">
            <div>
              <label className="label">Hostel <span className="text-red-500">*</span></label>
              <select className="input" value={editingRoom.hostel_id}
                onChange={(e) => setEditingRoom({ ...editingRoom, hostel_id: e.target.value })}>
                <option value="">— Select a hostel —</option>
                {activeHostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Room Number <span className="text-red-500">*</span></label>
                <input className="input" placeholder="e.g. A101"
                  value={editingRoom.room_number}
                  onChange={(e) => setEditingRoom({ ...editingRoom, room_number: e.target.value })} />
              </div>
              <div>
                <label className="label">Room Type</label>
                <select className="input" value={editingRoom.room_type}
                  onChange={(e) => setEditingRoom({ ...editingRoom, room_type: e.target.value })}>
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
                <input type="number" min={1} max={20} inputMode="numeric" className="input tabular-nums"
                  value={editingRoom.capacity}
                  onChange={(e) => setEditingRoom({ ...editingRoom, capacity: Number(e.target.value) || 1 })} />
              </div>
              <div>
                <label className="label">Amount per Bed / Month <span className="text-red-500">*</span></label>
                <input type="number" min={0} inputMode="decimal" className="input tabular-nums"
                  value={editingRoom.amount_per_bed_per_month}
                  onChange={(e) => setEditingRoom({ ...editingRoom, amount_per_bed_per_month: Number(e.target.value) || 0 })} />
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

      {/* BULK GENERATE ROOMS */}
      <Modal open={!!bulkGenerating} onClose={() => setBulkGenerating(null)}
        title="Generate Multiple Rooms" maxWidth="max-w-2xl">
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
                <select className="input" value={bulkGenerating.hostel_id}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, hostel_id: e.target.value })}>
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
                <select className="input" value={bulkGenerating.room_type}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, room_type: e.target.value })}>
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
                <input className="input uppercase" placeholder="e.g. LD"
                  value={bulkGenerating.prefix}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, prefix: e.target.value })} />
              </div>
              <div>
                <label className="label">Starting Number</label>
                <input type="number" min={1} inputMode="numeric" className="input tabular-nums"
                  value={bulkGenerating.start_number}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, start_number: Number(e.target.value) || 1 })} />
              </div>
              <div>
                <label className="label">How Many Rooms <span className="text-red-500">*</span></label>
                <input type="number" min={1} max={200} inputMode="numeric" className="input tabular-nums"
                  value={bulkGenerating.count}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, count: Number(e.target.value) || 1 })} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Capacity per Room <span className="text-red-500">*</span></label>
                <input type="number" min={1} max={20} inputMode="numeric" className="input tabular-nums"
                  value={bulkGenerating.capacity}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, capacity: Number(e.target.value) || 1 })} />
              </div>
              <div>
                <label className="label">Amount per Bed / Month <span className="text-red-500">*</span></label>
                <input type="number" min={0} inputMode="decimal" className="input tabular-nums"
                  value={bulkGenerating.amount_per_bed_per_month}
                  onChange={(e) => setBulkGenerating({ ...bulkGenerating, amount_per_bed_per_month: Number(e.target.value) || 0 })} />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Layers className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Preview</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bulkPreview.map((code) => (
                  <span key={code}
                    className="inline-flex items-center rounded-lg bg-white border border-slate-200 px-2 py-1 text-[11px] font-mono font-semibold text-slate-700">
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
                {bulkGenerating.count} room{bulkGenerating.count === 1 ? '' : 's'} will be created
                with {bulkGenerating.capacity} bed{bulkGenerating.capacity === 1 ? '' : 's'} each.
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

      {/* BULK ADD STUDENTS */}
      <Modal
        open={!!creatingOccupants}
        onClose={() => setCreatingOccupants(null)}
        title="Add Students to Hostel"
        maxWidth="max-w-3xl"
      >
        {creatingOccupants && (() => {
          const hostelRooms = availableRoomsForHostel(creatingOccupants.hostel_id);
          const rowCount    = creatingOccupants.students.length;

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
              .map((r) => ({
                ...r,
                remaining: r.available_beds - (pickedElsewhere.get(r.id) ?? 0),
              }))
              .filter((r) => r.remaining > 0 || r.id === currentPick);
          };

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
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
                  <input type="date" className="input"
                    value={creatingOccupants.check_in}
                    onChange={(e) => setCreatingOccupants({ ...creatingOccupants, check_in: e.target.value })} />
                </div>
                <div>
                  <label className="label">
                    Payment Starts <span className="text-red-500">*</span>
                  </label>
                  <input type="date" className="input"
                    value={creatingOccupants.payment_start_date}
                    onChange={(e) => setCreatingOccupants({
                      ...creatingOccupants, payment_start_date: e.target.value,
                    })} />
                  <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">
                    Billing is anchored to this month. Defaults to the 1st of this month.
                  </p>
                </div>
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
                          <input className="input"
                            placeholder={`Student ${idx + 1} full name`}
                            value={s.name}
                            onChange={(e) => updateStudentRow(idx, { name: e.target.value })} />

                          <select className="input"
                            value={s.room_id}
                            disabled={!creatingOccupants.hostel_id}
                            onChange={(e) => updateStudentRow(idx, {
                              room_id: e.target.value ? Number(e.target.value) : '',
                            })}>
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
                  <button onClick={addStudentRow}
                    className="w-full flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-sky-300 px-3 py-2 text-[12px] font-semibold text-sky-700 hover:bg-sky-50 transition">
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

      {/* BULK SET PAYMENT START */}
      <Modal
        open={!!settingPaymentStart}
        onClose={() => setSettingPaymentStart(null)}
        title="Set Payment Start Date"
        maxWidth="max-w-lg"
      >
        {settingPaymentStart && (
          <div className="space-y-4">
            <div className="rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-100 p-3 sm:p-3.5 flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-sky-600 ring-1 ring-sky-100 shadow-sm">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="text-[11px] text-slate-700 leading-relaxed">
                This updates the billing start month for every active occupant
                in the selected hostel. Existing payments are not affected —
                only the month from which future billing applies.
              </div>
            </div>

            <div>
              <label className="label">Apply to</label>
              <select className="input"
                value={settingPaymentStart.hostel_id}
                onChange={(e) => setSettingPaymentStart({
                  ...settingPaymentStart,
                  hostel_id: e.target.value === 'all' ? 'all' : Number(e.target.value),
                })}>
                <option value="all">
                  All hostels ({occupants.length} occupant{occupants.length === 1 ? '' : 's'})
                </option>
                {activeHostels.map((h) => {
                  const count = occupants.filter((o) => o.hostel_id === h.id).length;
                  return (
                    <option key={h.id} value={h.id}>
                      {h.name} · {count} occupant{count === 1 ? '' : 's'}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="label">New Payment Start Date <span className="text-red-500">*</span></label>
              <input type="date" className="input"
                value={settingPaymentStart.payment_start_date}
                onChange={(e) => setSettingPaymentStart({
                  ...settingPaymentStart, payment_start_date: e.target.value,
                })} />
              <p className="text-[10px] text-slate-500 mt-1">
                Billing runs from the <strong>1st of this month</strong>.
                Pick any date within the month — only the month matters.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(() => {
                const now = new Date();
                const presets = [
                  { key: 'prev',     label: 'Previous month' },
                  { key: 'current',  label: 'This month' },
                  { key: 'next',     label: 'Next month' },
                ] as const;
                return presets.map((p) => {
                  const d = new Date(now);
                  if (p.key === 'prev') d.setMonth(d.getMonth() - 1);
                  if (p.key === 'next') d.setMonth(d.getMonth() + 1);
                  const iso = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
                  return (
                    <button key={p.key}
                      onClick={() => setSettingPaymentStart({
                        ...settingPaymentStart, payment_start_date: iso,
                      })}
                      className="rounded-full bg-slate-100 hover:bg-sky-100 hover:text-sky-700 px-3 py-1 text-[11px] font-semibold text-slate-600 transition">
                      {p.label}
                    </button>
                  );
                });
              })()}
            </div>

            <div className="rounded-xl bg-slate-50 ring-1 ring-slate-100 p-3 flex items-center justify-between">
              <div className="text-[12px] text-slate-700">
                <strong className="text-slate-900">{previewAffectedCount}</strong>{' '}
                occupant{previewAffectedCount === 1 ? '' : 's'} will be updated.
              </div>
              {previewAffectedCount === 0 && (
                <span className="text-[10px] uppercase tracking-wider font-bold text-amber-700">
                  Nothing to update
                </span>
              )}
            </div>

            <div className="rounded-xl bg-amber-50 ring-1 ring-amber-100 p-3 flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-900 leading-relaxed">
                Existing payments stay attached to their original months.
                Only the payment window (billable range) is changed.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setSettingPaymentStart(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={submitPaymentStart}
                disabled={saving || previewAffectedCount === 0}
                className="btn-primary w-full sm:w-auto disabled:opacity-40">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
                Apply to {previewAffectedCount} occupant{previewAffectedCount === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* RECORD PAYMENT */}
      <Modal open={!!paying} onClose={() => setPaying(null)}
        title={paying ? `Record Payment · ${paying.user_name}` : ''} maxWidth="max-w-lg">
        {paying && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 sm:p-4 ring-1 ring-slate-100 grid grid-cols-3 gap-2 sm:gap-3 text-center">
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Rate</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-slate-900 mt-1 tabular-nums">{money(paying.amount_per_bed_per_month)}</div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-emerald-600 font-semibold">Paid</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-emerald-700 mt-1 tabular-nums">{money(paying.paid_this_month)}</div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-amber-600 font-semibold">Balance</div>
                <div className="text-[12px] sm:text-[13px] font-bold text-amber-700 mt-1 tabular-nums">{money(paying.balance_this_month)}</div>
              </div>
            </div>

            {paying.earliest_unpaid_month && (
              <div className="rounded-xl bg-sky-50 border border-sky-100 p-3 flex items-start gap-2.5">
                <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
                  <CalendarClock className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed pt-0.5">
                  Earliest unpaid month is{' '}
                  <strong>{monthLabel(paying.earliest_unpaid_month)}</strong>.
                  The payment will be applied there first, then forward.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Amount <span className="text-red-500">*</span></label>
                <input type="number" min={0} inputMode="decimal" className="input tabular-nums"
                  value={(paying as any)._amount}
                  onChange={(e) => setPaying({ ...paying, _amount: Number(e.target.value) || 0 } as any)} />
              </div>
              <div>
                <label className="label">Apply From Month <span className="text-red-500">*</span></label>
                <input type="date" className="input"
                  value={(paying as any)._period_month}
                  onChange={(e) => setPaying({ ...paying, _period_month: e.target.value } as any)} />
                <p className="text-[10px] text-slate-500 mt-1">
                  The payment goes to the earliest unpaid month, not later than the date chosen here.
                </p>
              </div>
              <div>
                <label className="label">Payment Date <span className="text-red-500">*</span></label>
                <input type="date" className="input"
                  value={(paying as any)._payment_date}
                  onChange={(e) => setPaying({ ...paying, _payment_date: e.target.value } as any)} />
              </div>
              <div>
                <label className="label">Method</label>
                <select className="input"
                  value={(paying as any)._method}
                  onChange={(e) => setPaying({ ...paying, _method: e.target.value } as any)}>
                  <option value="cash">Cash</option>
                  <option value="mobile_money">Mobile Money</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="voucher">Voucher</option>
                </select>
              </div>
              <div>
                <label className="label">Reference (optional)</label>
                <input className="input" placeholder="e.g. MP240912ABC123"
                  value={(paying as any)._reference}
                  onChange={(e) => setPaying({ ...paying, _reference: e.target.value } as any)} />
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <input className="input" placeholder="Any remark…"
                  value={(paying as any)._notes}
                  onChange={(e) => setPaying({ ...paying, _notes: e.target.value } as any)} />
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

      {/* OCCUPANT DETAIL */}
      <Modal open={!!viewing} onClose={() => setViewing(null)}
        title={viewing ? `Payments · ${viewing.user_name}` : ''} maxWidth="max-w-3xl">
        {viewing && (
          <div className="space-y-4 sm:space-y-5">
            <div className="rounded-xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 border border-sky-100 p-3 sm:p-4 flex items-start gap-3 sm:gap-4">
              <div className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 grid place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[15px] sm:text-xl shadow-md shadow-sky-500/20">
                {viewing.user_name?.charAt(0).toUpperCase() || '?'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] sm:text-[15px] font-bold text-slate-900 truncate">{viewing.user_name}</div>
                {viewing.user_username && (
                  <div className="text-[11px] sm:text-[12px] text-slate-600 mt-0.5 flex items-center gap-2 sm:gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1 truncate">
                      <AtSign className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate">{viewing.user_username}</span>
                    </span>
                  </div>
                )}
                <div className="text-[11px] sm:text-[12px] text-slate-600 mt-1.5 flex items-center gap-2 sm:gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-1"><Home className="h-3 w-3 text-slate-400" /> {viewing.hostel_name}</span>
                  <span className="inline-flex items-center gap-1"><Bed className="h-3 w-3 text-slate-400" /> Room {viewing.room_number}</span>
                  <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3 text-slate-400" /> Check-in {fmtDate(viewing.check_in)}</span>
                  {viewing.payment_start_month && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3 w-3 text-slate-400" />
                      Billing from {monthLabel(viewing.payment_start_month)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {viewing.is_billable === false && (
              <div className="rounded-xl bg-sky-50 border border-sky-100 p-3 flex items-start gap-2.5">
                <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
                  <CalendarClock className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed pt-0.5">
                  Billing hasn't started yet. First billable month is{' '}
                  <strong>{viewing.payment_start_month ? monthLabel(viewing.payment_start_month) : '—'}</strong>.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 sm:p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500 font-bold">Monthly Rate</div>
                <div className="text-[12px] sm:text-[14px] font-bold text-slate-900 mt-1 tabular-nums">{money(viewing.amount_per_bed_per_month)}</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 sm:p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-emerald-700 font-bold">Total Paid</div>
                <div className="text-[12px] sm:text-[14px] font-bold text-emerald-700 mt-1 tabular-nums">{money(viewing.total_paid)}</div>
                <div className="text-[9px] sm:text-[10px] text-emerald-600/80 mt-0.5">
                  {viewing.paid_months_count} month{viewing.paid_months_count === 1 ? '' : 's'}
                </div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-2.5 sm:p-3 text-center">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-sky-700 font-bold">Prepaid</div>
                <div className="text-[12px] sm:text-[14px] font-bold text-sky-700 mt-1 tabular-nums">{money(viewing.prepaid_remaining)}</div>
                <div className="text-[9px] sm:text-[10px] text-sky-600/80 mt-0.5">
                  {viewing.prepaid_months_count > 0
                    ? `${viewing.prepaid_months_count} mo ahead`
                    : 'None'}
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
                      ? 'text-amber-700' : 'text-slate-500'
                }`}>
                  {viewing.is_billable === false
                    ? '—'
                    : Number(viewing.balance_this_month) > 0
                      ? money(viewing.balance_this_month) : '✓'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-sky-50/70 overflow-hidden">
              <div className="flex items-center gap-2 px-3 sm:px-4 py-2.5 border-b border-emerald-100">
                <div className="grid h-6 w-6 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                  <Wallet className="h-3.5 w-3.5" />
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Payment Summary
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-emerald-200 to-sky-200" />
                <div className="text-[10px] font-semibold text-emerald-700">
                  {viewing.payments.length}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 sm:p-4">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Lifetime Paid</div>
                  <div className="text-[13px] sm:text-[15px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                    {money(viewing.total_paid)}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-500">All months</div>
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Prepaid</div>
                  <div className={`text-[13px] sm:text-[15px] font-bold mt-0.5 tabular-nums ${
                    viewing.prepaid_remaining > 0 ? 'text-sky-700' : 'text-slate-400'
                  }`}>
                    {viewing.prepaid_remaining > 0 ? money(viewing.prepaid_remaining) : '—'}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-500">
                    {viewing.prepaid_months_count > 0
                      ? `${viewing.prepaid_months_count} month${viewing.prepaid_months_count === 1 ? '' : 's'} ahead`
                      : 'None'}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Months Paid</div>
                  <div className="text-[13px] sm:text-[15px] font-bold text-slate-800 mt-0.5 tabular-nums">
                    {viewing.paid_months_count}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-500">
                    {viewing.monthly_breakdown.length} in ledger
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Ledger Balance</div>
                  <div className={`text-[13px] sm:text-[15px] font-bold mt-0.5 tabular-nums ${
                    viewing.monthly_breakdown.reduce((s, m) => s + Number(m.balance), 0) > 0
                      ? 'text-amber-700' : 'text-emerald-700'
                  }`}>
                    {money(viewing.monthly_breakdown.reduce((s, m) => s + Number(m.balance), 0))}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-500">Unpaid</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center gap-2 px-3 sm:px-4 py-2.5 bg-gradient-to-r from-sky-50 via-white to-emerald-50 border-b border-slate-100">
                <div className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700">Monthly Breakdown</div>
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
                      <tr
                        key={m.month}
                        className={`border-t border-slate-100 ${m.is_future ? 'bg-sky-50/40' : ''}`}
                      >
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
                        <td className="px-3 sm:px-4 py-2.5 text-right text-slate-700 tabular-nums">{money(m.charge)}</td>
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
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Payment History</div>
                <div className="flex-1 h-px bg-gradient-to-r from-emerald-200 to-sky-100" />
                <div className="text-[10px] font-bold text-emerald-700">
                  {viewing.payments.length}
                </div>
              </div>
              {viewing.payments.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-[12px]">No payments recorded yet.</div>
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
                          <tr
                            key={p.id}
                            className={`border-t border-slate-100 ${futurePay ? 'bg-sky-50/30' : ''}`}
                          >
                            <td className="px-3 sm:px-4 py-2.5 text-slate-700 whitespace-nowrap">{fmtDate(p.payment_date)}</td>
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
                              <button onClick={() => requestDeletePayment(p)}
                                className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 transition">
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
              <button onClick={() => { openPayment(viewing as any); setViewing(null); }} className="btn-primary w-full sm:w-auto">
                <DollarSign className="h-4 w-4" /> Record Payment
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* CONFIRM */}
      <Modal open={!!confirm} onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.title ?? ''} maxWidth="max-w-md">
        {confirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                confirm.variant === 'danger'  ? 'bg-red-50 text-red-600 ring-red-100'
                : confirm.variant === 'success' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                : confirm.variant === 'warning' ? 'bg-amber-50 text-amber-600 ring-amber-100'
                : 'bg-sky-50 text-sky-600 ring-sky-100'
              }`}>
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1">{confirm.message}</p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setConfirm(null)} disabled={confirmBusy} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={runConfirm} disabled={confirmBusy}
                className={`w-full sm:w-auto ${
                  confirm.variant === 'danger' ? 'btn-danger'
                  : confirm.variant === 'success' ? 'btn-success'
                  : confirm.variant === 'warning' ? 'btn-warning'
                  : 'btn-primary'
                }`}>
                {confirmBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : confirm.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ══════════════════════════════════════════════════════════════════════ */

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
  label: string; value: string | number; icon: React.ElementType;
  tone?: keyof typeof TONES; sub?: string; compact?: boolean;
}) {
  const t = TONES[tone] ?? TONES.slate;
  return (
    <div className={`card card-hover relative overflow-hidden ${compact ? '!p-3 sm:!p-4' : '!p-4'}`}>
      <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-start justify-between relative gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[9.5px] uppercase tracking-wider text-slate-500 font-semibold truncate">
            {label}
          </div>
          <div className={`mt-1 ${compact ? 'text-[14px] sm:text-[18px]' : 'text-2xl'} font-bold text-slate-900 tabular-nums break-words leading-tight`}>
            {value}
          </div>
          {sub && <div className="text-[9.5px] sm:text-[10px] text-slate-500 mt-0.5 truncate">{sub}</div>}
        </div>
        <div className={`grid ${compact ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-10 w-10'} shrink-0 place-items-center rounded-xl ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className={compact ? 'h-3.5 w-3.5 sm:h-4 sm:w-4' : 'h-5 w-5'} />
        </div>
      </div>
    </div>
  );
}

function HostelCard({
  hostel, money, financials, onEdit, onArchive, onDelete, onAddRoom, onSetPaymentStart,
}: {
  hostel: Hostel;
  money: (n: number) => string;
  financials?: HostelFinancials;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onAddRoom: () => void;
  onSetPaymentStart?: () => void;
}) {
  const occupancyPct = hostel.total_beds ? (hostel.occupied_beds / hostel.total_beds) * 100 : 0;
  const archived = !hostel.is_active;
  const hasOccupants = hostel.occupied_beds > 0;

  const fin: HostelFinancials = financials ?? {
    expected: 0, received: 0, outstanding: 0, prepaid: 0, prepaidMonths: 0, occupantCount: 0,
  };
  const collectedPct = fin.expected > 0
    ? Math.min(100, Math.round((fin.received / fin.expected) * 100))
    : 0;

  return (
    <div className={`card relative overflow-hidden ${archived ? 'opacity-70' : ''}`}>
      <div className={`absolute top-0 left-0 right-0 h-1 ${
        archived ? 'bg-slate-300'
        : occupancyPct >= 90 ? 'bg-amber-400'
        : occupancyPct > 0 ? 'bg-gradient-to-r from-sky-500 to-emerald-500'
        : 'bg-slate-200'
      }`} />

      <div className="flex items-start justify-between mb-3 pt-1 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
            archived ? 'bg-slate-100 text-slate-400' : 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20'
          }`}>
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-[14px] font-bold text-slate-900 truncate">{hostel.name}</div>
              {archived && (
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500 ring-1 ring-slate-200">
                  <Archive className="h-2.5 w-2.5" /> Archived
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 capitalize">
              {hostel.gender} · {hostel.total_rooms} room{hostel.total_rooms === 1 ? '' : 's'}
              {fin.occupantCount > 0 && (
                <> · {fin.occupantCount} occupant{fin.occupantCount === 1 ? '' : 's'}</>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ring-1 ${
            occupancyPct >= 90 ? 'bg-amber-50 text-amber-700 ring-amber-100'
            : occupancyPct > 0 ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
            : 'bg-slate-100 text-slate-600 ring-slate-200'
          }`}>
            {hostel.occupied_beds}/{hostel.total_beds}
          </span>

          <KebabMenu>
            {(close) => (
              <>
                <MenuItem icon={Pencil} label="Edit hostel"
                  onClick={() => { close(); onEdit(); }} />
                {onSetPaymentStart && fin.occupantCount > 0 && (
                  <MenuItem
                    icon={CalendarClock}
                    label="Set payment start"
                    onClick={() => { close(); onSetPaymentStart(); }} />
                )}
                <MenuItem
                  icon={archived ? ArchiveRestore : Archive}
                  label={archived ? 'Restore hostel' : 'Archive hostel'}
                  tone={archived ? 'success' : 'default'}
                  onClick={() => { close(); onArchive(); }} />
                <MenuSeparator />
                <MenuItem
                  icon={Trash2}
                  label={hasOccupants ? 'Delete (blocked — occupied)' : 'Delete hostel'}
                  tone="danger"
                  onClick={() => { close(); onDelete(); }} />
              </>
            )}
          </KebabMenu>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50/80 via-white to-slate-50/40 p-2.5 sm:p-3 mb-3">
        <div className="flex items-center justify-between mb-2">
          <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            This Month · {new Date().toLocaleDateString('en-GB', { month: 'long' })}
          </div>
          {fin.expected > 0 && (
            <div className="text-[10px] font-semibold text-slate-600 tabular-nums">
              {collectedPct}% collected
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
          <div className="rounded-lg bg-white ring-1 ring-slate-100 px-2 py-1.5">
            <div className="flex items-center gap-1 text-[8.5px] uppercase tracking-wider text-slate-500 font-bold">
              <TrendingUp className="h-2.5 w-2.5" />
              Expected
            </div>
            <div className="text-[12px] sm:text-[13px] font-bold text-slate-800 mt-0.5 tabular-nums break-words">
              {money(fin.expected)}
            </div>
          </div>

          <div className="rounded-lg bg-emerald-50/70 ring-1 ring-emerald-100 px-2 py-1.5">
            <div className="flex items-center gap-1 text-[8.5px] uppercase tracking-wider text-emerald-700 font-bold">
              <CircleDollarSign className="h-2.5 w-2.5" />
              Received
            </div>
            <div className="text-[12px] sm:text-[13px] font-bold text-emerald-700 mt-0.5 tabular-nums break-words">
              {money(fin.received)}
            </div>
          </div>

          <div className={`rounded-lg ring-1 px-2 py-1.5 ${
            fin.outstanding > 0 ? 'bg-amber-50/70 ring-amber-100' : 'bg-slate-50 ring-slate-100'
          }`}>
            <div className={`flex items-center gap-1 text-[8.5px] uppercase tracking-wider font-bold ${
              fin.outstanding > 0 ? 'text-amber-700' : 'text-slate-500'
            }`}>
              <Clock className="h-2.5 w-2.5" />
              Outstanding
            </div>
            <div className={`text-[12px] sm:text-[13px] font-bold mt-0.5 tabular-nums break-words ${
              fin.outstanding > 0 ? 'text-amber-700' : 'text-slate-400'
            }`}>
              {fin.outstanding > 0 ? money(fin.outstanding) : '✓ 0'}
            </div>
          </div>

          <div className={`rounded-lg ring-1 px-2 py-1.5 ${
            fin.prepaid > 0 ? 'bg-sky-50/70 ring-sky-100' : 'bg-slate-50 ring-slate-100'
          }`}>
            <div className={`flex items-center gap-1 text-[8.5px] uppercase tracking-wider font-bold ${
              fin.prepaid > 0 ? 'text-sky-700' : 'text-slate-500'
            }`}>
              <PiggyBank className="h-2.5 w-2.5" />
              Prepaid
            </div>
            <div className={`text-[12px] sm:text-[13px] font-bold mt-0.5 tabular-nums break-words ${
              fin.prepaid > 0 ? 'text-sky-700' : 'text-slate-400'
            }`}>
              {fin.prepaid > 0 ? money(fin.prepaid) : '—'}
            </div>
            {fin.prepaidMonths > 0 && (
              <div className="text-[8.5px] text-sky-600/80 font-semibold mt-0.5">
                {fin.prepaidMonths} mo ahead
              </div>
            )}
          </div>
        </div>

        {fin.expected > 0 && (
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all"
              style={{ width: `${collectedPct}%` }}
            />
          </div>
        )}
      </div>

      <div className="space-y-1.5 mb-4 max-h-56 overflow-y-auto pr-1">
        {hostel.rooms.length === 0 ? (
          <div className="py-6 text-center text-slate-400 text-[12px] italic">
            No rooms yet — generate some to get started.
          </div>
        ) : hostel.rooms.map((r) => (
          <div key={r.id} className={`flex items-center justify-between gap-3 py-2 px-2.5 rounded-lg ${
            r.status === 'full' ? 'bg-amber-50/50' : 'bg-slate-50/70'
          }`}>
            <div className="min-w-0 flex items-center gap-2">
              <div className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                r.status === 'full' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'
              }`}>
                <Bed className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-slate-800">Room {r.room_number}</div>
                <div className="text-[10px] text-slate-500 capitalize">
                  {r.room_type} · {r.active_occupants}/{r.capacity} beds
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[12px] font-bold text-emerald-700 tabular-nums">{money(r.amount_per_bed_per_month)}</div>
              <div className="text-[10px] text-slate-500">/ bed / mo</div>
            </div>
          </div>
        ))}
      </div>

      {!archived && (
        <button onClick={onAddRoom}
          className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-sky-400 bg-sky-50/60 px-4 py-2.5 text-sm font-semibold text-sky-700 hover:bg-sky-100 hover:border-sky-500 transition">
          <Plus className="h-4 w-4" /> Add Room
        </button>
      )}
    </div>
  );
}

function KebabMenu({ children, estimatedHeight = 220 }: {
  children: (close: () => void) => React.ReactNode;
  estimatedHeight?: number;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<any>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const computePosition = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const margin = 12;
    const gap = 6;
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const flipUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const right = Math.max(margin, vw - rect.right);

    if (flipUp) setCoords({ bottom: vh - rect.top + gap, right, maxHeight: Math.max(140, Math.min(spaceAbove, estimatedHeight)) });
    else       setCoords({ top: rect.bottom + gap,  right, maxHeight: Math.max(140, Math.min(spaceBelow, estimatedHeight)) });
  }, [estimatedHeight]);

  const toggle = () => {
    if (open) { setOpen(false); return; }
    computePosition();
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const h = () => computePosition();
    window.addEventListener('scroll', h, true);
    window.addEventListener('resize', h);
    return () => { window.removeEventListener('scroll', h, true); window.removeEventListener('resize', h); };
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;
    const c = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          btnRef.current && !btnRef.current.contains(e.target as Node)) close();
    };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', c);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', c); document.removeEventListener('keydown', k); };
  }, [open, close]);

  return (
    <>
      <button ref={btnRef} onClick={toggle}
        className={`grid place-items-center h-8 w-8 rounded-lg transition shrink-0 ${
          open ? 'bg-sky-100 text-sky-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
        }`} aria-label="Actions">
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && coords && (
        <div ref={menuRef}
          className="fixed z-[100] w-56 overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200 py-1.5 animate-fade-up scrollbar-thin"
          style={{ top: coords.top, bottom: coords.bottom, right: coords.right, maxHeight: coords.maxHeight }}>
          {children(close)}
        </div>
      )}
    </>
  );
}

function MenuItem({ icon: Icon, label, onClick, tone = 'default' }: {
  icon: React.ElementType; label: string;
  onClick: () => void; tone?: 'default' | 'danger' | 'success';
}) {
  const tones = {
    default: 'text-slate-700 hover:bg-slate-50',
    danger:  'text-red-600 hover:bg-red-50',
    success: 'text-emerald-600 hover:bg-emerald-50',
  };
  return (
    <button onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium transition ${tones[tone]}`}>
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 text-left">{label}</span>
    </button>
  );
}

function MenuSeparator() { return <div className="my-1 h-px bg-slate-100" />; }