'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Car, Plus, Search, Filter, X, Loader2, RefreshCw, Pencil, Trash2,
  Calendar, Wrench, AlertTriangle, Activity, Users, DollarSign,
  Clock, CheckCircle2, XCircle, Eye, MoreVertical, ShieldAlert,
  ClipboardList, FileText, ChevronRight, Gauge, Sparkles, MapPin,
  HelpCircle, User as UserIcon,
} from 'lucide-react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate, fmtDateTime, titleCase } from '@/lib/dates';
import { getUser, User } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { ResponsiveTabs } from '@/components/ResponsiveTabs';
import { toast } from 'sonner';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
type TabKey = 'overview' | 'vehicles' | 'bookings' | 'maintenance' | 'issues' | 'logs';
type AnyObj = Record<string, any>;

interface CarHireStats {
  vehicles?: { total?: number; available?: number; on_trip?: number; maintenance?: number; out_of_service?: number; };
  bookings?: { total?: number; pending?: number; confirmed?: number; ongoing?: number; completed?: number; cancelled?: number; };
  issues?: { open?: number; critical?: number; major?: number; };
  maintenance?: { scheduled?: number; in_progress?: number; overdue?: number; };
  revenue?: { total?: number; this_month?: number; };
}

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: 'overview',    label: 'Overview',     icon: Sparkles },
  { key: 'vehicles',    label: 'Vehicles',     icon: Car },
  { key: 'bookings',    label: 'Bookings',     icon: ClipboardList },
  { key: 'maintenance', label: 'Maintenance',  icon: Wrench },
  { key: 'issues',      label: 'Issues',       icon: AlertTriangle },
  { key: 'logs',        label: 'Activity Log', icon: Activity },
];

const MAINTENANCE_TYPES = [
  { key: 'routine_service', label: 'Routine Service' },
  { key: 'tyre_change',     label: 'Tyre Change' },
  { key: 'oil_change',      label: 'Oil Change' },
  { key: 'brake_service',   label: 'Brake Service' },
  { key: 'engine_repair',   label: 'Engine Repair' },
  { key: 'bodywork',        label: 'Bodywork' },
  { key: 'electrical',      label: 'Electrical' },
  { key: 'inspection',      label: 'Inspection' },
  { key: 'other',           label: 'Other' },
];

const VEHICLE_STATUS: Record<string, { label: string; cls: string }> = {
  available:      { label: 'Available',      cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  on_trip:        { label: 'On Trip',        cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  maintenance:    { label: 'Maintenance',    cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  out_of_service: { label: 'Out of Service', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
};

const BOOKING_STATUS: Record<string, { label: string; cls: string }> = {
  pending:   { label: 'Pending',   cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  confirmed: { label: 'Confirmed', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  ongoing:   { label: 'Ongoing',   cls: 'bg-purple-50 text-purple-700 ring-purple-200' },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
};

const SEVERITY: Record<string, string> = {
  minor:    'bg-sky-50 text-sky-700 ring-sky-200',
  moderate: 'bg-amber-50 text-amber-700 ring-amber-200',
  major:    'bg-orange-50 text-orange-700 ring-orange-200',
  critical: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const SEVERITY_ORDER = ['minor', 'moderate', 'major', 'critical'];

/* ══════════════════════════════════════════════════════════════════════
   EXPIRY HELPERS
   ══════════════════════════════════════════════════════════════════════ */
const daysUntil = (dateStr: string | null | undefined): number | null => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
};

type ExpiryState = 'none' | 'expired' | 'soon' | 'ok';

const expiryStatus = (dateStr: string | null | undefined): { state: ExpiryState; days: number | null } => {
  const days = daysUntil(dateStr);
  if (days === null) return { state: 'none', days: null };
  if (days < 0) return { state: 'expired', days };
  if (days <= 30) return { state: 'soon', days };
  return { state: 'ok', days };
};

const expiryLabel = (kind: string, dateStr: string | null | undefined): string | null => {
  const { state, days } = expiryStatus(dateStr);
  if (state === 'none') return null;
  if (state === 'expired') return `${kind} expired ${Math.abs(days!)} day${Math.abs(days!) === 1 ? '' : 's'} ago`;
  if (state === 'soon')    return `${kind}: ${days} day${days === 1 ? '' : 's'} left`;
  return null;
};

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function CarHirePage() {
  const [me, setMe] = useState<User | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');

  const [vehicles, setVehicles]       = useState<AnyObj[]>([]);
  const [bookings, setBookings]       = useState<AnyObj[]>([]);
  const [maintenance, setMaintenance] = useState<AnyObj[]>([]);
  const [issues, setIssues]           = useState<AnyObj[]>([]);
  const [logs, setLogs]               = useState<AnyObj[]>([]);
  const [stats, setStats]             = useState<CarHireStats | null>(null);
  const [drivers, setDrivers]         = useState<AnyObj[]>([]);

  const [loading, setLoading]       = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  /* Filters */
  const [search, setSearch]               = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter]   = useState<string>('all');
  const [showFilters, setShowFilters]     = useState(false);

  /* Modals */
  const [editingVehicle, setEditingVehicle]         = useState<AnyObj | null>(null);
  const [viewingVehicle, setViewingVehicle]         = useState<AnyObj | null>(null);
  const [creatingBooking, setCreatingBooking]       = useState<AnyObj | null>(null);
  const [editingMaintenance, setEditingMaintenance] = useState<AnyObj | null>(null);
  const [editingIssue, setEditingIssue]             = useState<AnyObj | null>(null);
  const [confirm, setConfirm]                       = useState<AnyObj | null>(null);
  const [confirmBusy, setConfirmBusy]               = useState(false);

  const isStaff    = me && ['admin', 'coo', 'manager'].includes(me.role);
  const isCustomer = me?.role === 'customer';
  const isDriver   = me?.role === 'driver';
  const canManage  = !!isStaff;

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);
  }, []);

  const load = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    try {
      const calls: Promise<any>[] = [
        api.get('/vehicles').catch(() => ({ data: [] })),
        api.get('/car-bookings').catch(() => ({ data: [] })),
      ];

      if (canManage) {
        calls.push(
          api.get('/car-hire/stats').catch(() => ({ data: null })),
          api.get('/vehicle-maintenance').catch(() => ({ data: [] })),
          api.get('/vehicle-issues').catch(() => ({ data: [] })),
          api.get('/vehicle-logs').catch(() => ({ data: [] })),
          api.get('/users', { params: { role: 'driver' } }).catch(() => ({ data: [] })),
        );
      }

      const results = await Promise.all(calls);
      const asArr = (r: any): AnyObj[] =>
        Array.isArray(r?.data) ? r.data : (r?.data?.data ?? []);

      setVehicles(asArr(results[0]));
      setBookings(asArr(results[1]));

      if (canManage) {
        setStats(results[2]?.data ?? null);
        setMaintenance(asArr(results[3]));
        setIssues(asArr(results[4]));
        setLogs(asArr(results[5]));
        setDrivers(asArr(results[6]));
      }
    } catch {
      toast.error('Failed to load car hire data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [me, canManage]);

  useEffect(() => { if (me) load(); }, [me, load]);

  const refresh = () => { setRefreshing(true); load(); };

  /* ══════════════════════════════════════════════════════════════════
     DERIVED LISTS
     ══════════════════════════════════════════════════════════════════ */
  const filteredVehicles = useMemo(() => {
    let r = [...vehicles];
    const q = search.trim().toLowerCase();
    if (q) {
      r = r.filter((v) =>
        (v.plate_no || '').toLowerCase().includes(q) ||
        (v.make || '').toLowerCase().includes(q) ||
        (v.model || '').toLowerCase().includes(q)
      );
    }
    if (statusFilter !== 'all') r = r.filter((v) => v.status === statusFilter);
    return r;
  }, [vehicles, search, statusFilter]);

  const filteredBookings = useMemo(() => {
    let r = [...bookings];
    const q = search.trim().toLowerCase();
    if (q) {
      r = r.filter((b) =>
        (b.booking_no || '').toLowerCase().includes(q) ||
        (b.customer_name || b.user?.full_name || '').toLowerCase().includes(q) ||
        (b.driver_name || '').toLowerCase().includes(q) ||
        (b.vehicle?.plate_no || '').toLowerCase().includes(q) ||
        (b.pickup_location || '').toLowerCase().includes(q)
      );
    }
    if (vehicleFilter !== 'all') r = r.filter((b) => b.vehicle?.id === vehicleFilter);
    if (statusFilter !== 'all') r = r.filter((b) => b.status === statusFilter);
    return r;
  }, [bookings, search, vehicleFilter, statusFilter]);

  const filteredMaintenance = useMemo(() => {
    let r = [...maintenance];
    if (vehicleFilter !== 'all') r = r.filter((m) => m.vehicle?.id === vehicleFilter);
    if (statusFilter !== 'all') r = r.filter((m) => m.status === statusFilter);
    return r;
  }, [maintenance, vehicleFilter, statusFilter]);

  const filteredIssues = useMemo(() => {
    let r = [...issues];
    if (vehicleFilter !== 'all') r = r.filter((i) => i.vehicle?.id === vehicleFilter);
    if (statusFilter !== 'all') r = r.filter((i) => i.status === statusFilter);
    return r;
  }, [issues, vehicleFilter, statusFilter]);

  const filteredLogs = useMemo(() => {
    let r = [...logs];
    if (vehicleFilter !== 'all') r = r.filter((l) => l.vehicle?.id === vehicleFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      r = r.filter((l) =>
        (l.summary || '').toLowerCase().includes(q) ||
        (l.vehicle?.plate_no || '').toLowerCase().includes(q)
      );
    }
    return r;
  }, [logs, vehicleFilter, search]);

  const expiringVehicles = useMemo(() =>
    vehicles.filter((v) => {
      const ins = expiryStatus(v.insurance_expiry);
      const fit = expiryStatus(v.fitness_expiry);
      return ins.state === 'expired' || ins.state === 'soon' ||
             fit.state === 'expired' || fit.state === 'soon';
    }),
  [vehicles]);

  /* ══════════════════════════════════════════════════════════════════
     ACTIONS — Vehicle
     ══════════════════════════════════════════════════════════════════ */
  const openNewVehicle = () => {
    setEditingVehicle({
      id: null,
      plate_no: '', vin: '', make: '', model: '',
      year: new Date().getFullYear(), color: '',
      seats: 5, daily_rate: 50000, current_mileage: 0,
      next_service_due: '', next_service_mileage: '',
      insurance_expiry: '', fitness_expiry: '',
      fuel_type: 'petrol', notes: '', assigned_driver_id: '',
      status: 'available',
    });
  };

  const openEditVehicle = (v: AnyObj) => {
    setEditingVehicle({
      id: v.id,
      plate_no: v.plate_no || '',
      vin: v.vin || '',
      make: v.make || '',
      model: v.model || '',
      year: v.year || new Date().getFullYear(),
      color: v.color || '',
      seats: v.seats || 5,
      daily_rate: v.daily_rate || 0,
      current_mileage: v.current_mileage || 0,
      next_service_due: v.next_service_due || '',
      next_service_mileage: v.next_service_mileage ?? '',
      insurance_expiry: v.insurance_expiry || '',
      fitness_expiry: v.fitness_expiry || '',
      fuel_type: v.fuel_type || 'petrol',
      notes: v.notes || '',
      assigned_driver_id: v.assigned_driver?.id ?? '',
      status: v.status || 'available',
    });
  };

  const saveVehicle = async () => {
    if (!editingVehicle) return;
    if (!editingVehicle.plate_no?.trim()) return toast.error('Plate number is required');
    if (!editingVehicle.make?.trim()) return toast.error('Make is required');
    if (!editingVehicle.model?.trim()) return toast.error('Model is required');
    if (!editingVehicle.daily_rate || Number(editingVehicle.daily_rate) <= 0) {
      return toast.error('Daily rate must be positive');
    }

    setLoading(true);
    try {
      const payload = {
        plate_no: editingVehicle.plate_no.trim().toUpperCase(),
        vin: editingVehicle.vin?.trim() || null,
        make: editingVehicle.make.trim(),
        model: editingVehicle.model.trim(),
        year: Number(editingVehicle.year),
        color: editingVehicle.color?.trim() || null,
        seats: Number(editingVehicle.seats),
        daily_rate: Number(editingVehicle.daily_rate),
        current_mileage: Number(editingVehicle.current_mileage) || 0,
        next_service_due: editingVehicle.next_service_due || null,
        next_service_mileage: editingVehicle.next_service_mileage === '' ? null : Number(editingVehicle.next_service_mileage),
        insurance_expiry: editingVehicle.insurance_expiry || null,
        fitness_expiry: editingVehicle.fitness_expiry || null,
        fuel_type: editingVehicle.fuel_type || null,
        notes: editingVehicle.notes?.trim() || null,
        assigned_driver_id: editingVehicle.assigned_driver_id || null,
        status: editingVehicle.status,
      };

      if (editingVehicle.id) {
        await api.patch(`/vehicles/${editingVehicle.id}`, payload);
        toast.success('Vehicle updated');
      } else {
        await api.post('/vehicles', payload);
        toast.success('Vehicle added');
      }
      setEditingVehicle(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save vehicle'));
    } finally { setLoading(false); }
  };

  const requestDeleteVehicle = (v: AnyObj) =>
    setConfirm({
      title: `Delete ${v.plate_no}?`,
      message: `${v.make} ${v.model} will be permanently removed. Vehicles with active bookings cannot be deleted.`,
      confirmLabel: 'Delete vehicle',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/vehicles/${v.id}`);
          toast.success('Vehicle deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     ACTIONS — Booking
     ══════════════════════════════════════════════════════════════════ */
  const openNewBooking = () => {
    setCreatingBooking({
      vehicle_id: '',
      start_datetime: '',
      end_datetime: '',
      pickup_location: '',
      dropoff_location: '',
      with_driver: false,
      customer_name: '',
      driver_name: '',
      notes: '',
    });
  };

  const saveBooking = async () => {
    if (!creatingBooking) return;
    if (!creatingBooking.vehicle_id) return toast.error('Select a vehicle');
    if (!creatingBooking.start_datetime) return toast.error('Pick-up time required');
    if (!creatingBooking.end_datetime) return toast.error('Drop-off time required');
    if (!creatingBooking.pickup_location?.trim()) return toast.error('Pick-up location required');
    if (!creatingBooking.customer_name?.trim() && !isCustomer) {
      return toast.error('Customer name is required');
    }
    if (creatingBooking.with_driver && !creatingBooking.driver_name?.trim()) {
      return toast.error('Enter the driver name');
    }

    setLoading(true);
    try {
      await api.post('/car-bookings', {
        vehicle_id: Number(creatingBooking.vehicle_id),
        start_datetime: creatingBooking.start_datetime,
        end_datetime: creatingBooking.end_datetime,
        pickup_location: creatingBooking.pickup_location.trim(),
        dropoff_location: creatingBooking.dropoff_location?.trim() || null,
        with_driver: !!creatingBooking.with_driver,
        customer_name: creatingBooking.customer_name?.trim() || null,
        driver_name: creatingBooking.with_driver ? creatingBooking.driver_name?.trim() : null,
        notes: creatingBooking.notes?.trim() || null,
      });
      toast.success('Booking created');
      setCreatingBooking(null);
      await load();
      setTab('bookings');
    } catch (e) {
      toast.error(getErr(e, 'Failed to create booking'));
    } finally { setLoading(false); }
  };

  const updateBookingStatus = (booking: AnyObj, status: string) =>
    setConfirm({
      title: `Change status to ${status}?`,
      message: `Booking ${booking.booking_no} will be marked as ${titleCase(status)}.`,
      confirmLabel: 'Confirm',
      variant: status === 'cancelled' ? 'danger' : status === 'completed' ? 'success' : 'primary',
      onConfirm: async () => {
        try {
          await api.patch(`/car-bookings/${booking.id}/status`, { status });
          toast.success('Status updated');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     ACTIONS — Maintenance
     ══════════════════════════════════════════════════════════════════ */
  const openNewMaintenance = (vehicleId?: number) => {
    setEditingMaintenance({
      id: null,
      vehicle_id: vehicleId ?? '',
      type: 'routine_service',
      title: '',
      description: '',
      scheduled_date: new Date().toISOString().slice(0, 10),
      completed_date: '',
      mileage_at_service: '',
      cost: '',
      vendor: '',
      reference: '',
      status: 'scheduled',
      priority: 'normal',
      notes: '',
      set_vehicle_maintenance: true,
    });
  };

  const saveMaintenance = async () => {
    if (!editingMaintenance) return;
    if (!editingMaintenance.vehicle_id) return toast.error('Select a vehicle');
    if (!editingMaintenance.title?.trim()) return toast.error('Title required');
    if (!editingMaintenance.scheduled_date) return toast.error('Scheduled date required');

    setLoading(true);
    try {
      const payload = {
        vehicle_id: Number(editingMaintenance.vehicle_id),
        type: editingMaintenance.type,
        title: editingMaintenance.title.trim(),
        description: editingMaintenance.description?.trim() || null,
        scheduled_date: editingMaintenance.scheduled_date,
        completed_date: editingMaintenance.completed_date || null,
        mileage_at_service: editingMaintenance.mileage_at_service === '' ? null : Number(editingMaintenance.mileage_at_service),
        cost: editingMaintenance.cost === '' ? 0 : Number(editingMaintenance.cost),
        vendor: editingMaintenance.vendor?.trim() || null,
        reference: editingMaintenance.reference?.trim() || null,
        status: editingMaintenance.status,
        priority: editingMaintenance.priority,
        notes: editingMaintenance.notes?.trim() || null,
        set_vehicle_maintenance: !!editingMaintenance.set_vehicle_maintenance,
      };

      if (editingMaintenance.id) {
        await api.patch(`/vehicle-maintenance/${editingMaintenance.id}`, payload);
        toast.success('Maintenance updated');
      } else {
        await api.post('/vehicle-maintenance', payload);
        toast.success('Maintenance scheduled');
      }
      setEditingMaintenance(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save maintenance'));
    } finally { setLoading(false); }
  };

  const requestDeleteMaintenance = (m: AnyObj) =>
    setConfirm({
      title: 'Delete maintenance record?',
      message: `"${m.title}" for ${m.vehicle?.plate_no} will be removed.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/vehicle-maintenance/${m.id}`);
          toast.success('Maintenance deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     ACTIONS — Issue
     ══════════════════════════════════════════════════════════════════ */
  const openNewIssue = (vehicleId?: number) => {
    setEditingIssue({
      id: null,
      vehicle_id: vehicleId ?? '',
      booking_id: '',
      title: '',
      description: '',
      severity: 'moderate',
      mileage_when_reported: '',
      status: 'open',
      repair_cost: '',
      resolution_notes: '',
    });
  };

  const saveIssue = async () => {
    if (!editingIssue) return;
    if (!editingIssue.vehicle_id) return toast.error('Select a vehicle');
    if (!editingIssue.title?.trim()) return toast.error('Title required');
    if (!editingIssue.description?.trim()) return toast.error('Description required');

    setLoading(true);
    try {
      if (editingIssue.id) {
        await api.patch(`/vehicle-issues/${editingIssue.id}`, {
          title: editingIssue.title.trim(),
          description: editingIssue.description.trim(),
          severity: editingIssue.severity,
          status: editingIssue.status,
          repair_cost: editingIssue.repair_cost === '' ? null : Number(editingIssue.repair_cost),
          resolution_notes: editingIssue.resolution_notes?.trim() || null,
        });
        toast.success('Issue updated');
      } else {
        await api.post('/vehicle-issues', {
          vehicle_id: Number(editingIssue.vehicle_id),
          booking_id: editingIssue.booking_id ? Number(editingIssue.booking_id) : null,
          title: editingIssue.title.trim(),
          description: editingIssue.description.trim(),
          severity: editingIssue.severity,
          mileage_when_reported: editingIssue.mileage_when_reported === '' ? null : Number(editingIssue.mileage_when_reported),
        });
        toast.success('Issue reported');
      }
      setEditingIssue(null);
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to save issue'));
    } finally { setLoading(false); }
  };

  const requestDeleteIssue = (i: AnyObj) =>
    setConfirm({
      title: 'Delete issue?',
      message: `"${i.title}" will be removed permanently.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/vehicle-issues/${i.id}`);
          toast.success('Issue deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     CONFIRM RUNNER
     ══════════════════════════════════════════════════════════════════ */
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try { await confirm.onConfirm(); setConfirm(null); } finally { setConfirmBusy(false); }
  };

  /* ══════════════════════════════════════════════════════════════════
     VISIBLE TABS (role-gated)
     ══════════════════════════════════════════════════════════════════ */
  const visibleTabs = useMemo(
    () => TABS.filter((t) => t.key !== 'overview' || canManage),
    [canManage]
  );

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up space-y-5 sm:space-y-6">

      <PageHeader
        title="Car Hire"
        subtitle={canManage
          ? 'Fleet, bookings, maintenance, and issues — all in one place'
          : isDriver
            ? 'Your assigned trips and vehicle status'
            : 'Browse vehicles and manage your bookings'}
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={refresh} disabled={refreshing} className="btn-outline">
              {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {canManage && tab === 'vehicles' && (
              <button onClick={openNewVehicle} className="btn-accent">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add Vehicle</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
            {tab === 'bookings' && (
              <button onClick={openNewBooking} className="btn-accent" disabled={!vehicles.length}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Booking</span>
                <span className="sm:hidden">New</span>
              </button>
            )}
            {canManage && tab === 'maintenance' && (
              <button onClick={() => openNewMaintenance()} className="btn-accent" disabled={!vehicles.length}>
                <Wrench className="h-4 w-4" />
                <span className="hidden sm:inline">Schedule</span>
              </button>
            )}
            {canManage && tab === 'issues' && (
              <button onClick={() => openNewIssue()} className="btn-accent" disabled={!vehicles.length}>
                <AlertTriangle className="h-4 w-4" />
                <span className="hidden sm:inline">Report Issue</span>
                <span className="sm:hidden">Report</span>
              </button>
            )}
          </div>
        }
      />

      {/* ══════════════════════════════════════════════════════════════
         EXPIRY ALERT BANNER
         ══════════════════════════════════════════════════════════════ */}
      {canManage && expiringVehicles.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-rose-50 p-3.5 sm:p-4">
          <div className="flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-200">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] font-bold text-amber-900">
                {expiringVehicles.length} vehicle{expiringVehicles.length === 1 ? '' : 's'} with expiring or expired compliance
              </div>
              <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {expiringVehicles.map((v) => {
                  const ins = expiryStatus(v.insurance_expiry);
                  const fit = expiryStatus(v.fitness_expiry);
                  return (
                    <div key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                      <button
                        onClick={() => setViewingVehicle(v)}
                        className="font-mono font-bold text-slate-800 hover:text-sky-700 underline-offset-2 hover:underline"
                      >
                        {v.plate_no}
                      </button>
                      {ins.state === 'expired' && (
                        <span className="text-rose-700 font-semibold">Insurance expired {Math.abs(ins.days!)}d ago</span>
                      )}
                      {ins.state === 'soon' && (
                        <span className="text-amber-700 font-semibold">Insurance: {ins.days}d left</span>
                      )}
                      {fit.state === 'expired' && (
                        <span className="text-rose-700 font-semibold">Fitness expired {Math.abs(fit.days!)}d ago</span>
                      )}
                      {fit.state === 'soon' && (
                        <span className="text-amber-700 font-semibold">Fitness: {fit.days}d left</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         STATS STRIP
         ══════════════════════════════════════════════════════════════ */}
      {canManage && stats && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Fleet Available"
            value={`${stats.vehicles?.available ?? 0} / ${stats.vehicles?.total ?? 0}`}
            sub={`${stats.vehicles?.on_trip ?? 0} on trip · ${stats.vehicles?.maintenance ?? 0} in service`}
            icon={Car}
            tone="sky"
          />
          <StatCard
            label="Active Bookings"
            value={fmtNum((stats.bookings?.pending ?? 0) + (stats.bookings?.confirmed ?? 0) + (stats.bookings?.ongoing ?? 0))}
            sub={`${stats.bookings?.pending ?? 0} pending · ${stats.bookings?.ongoing ?? 0} ongoing`}
            icon={ClipboardList}
            tone="amber"
          />
          <StatCard
            label="Open Issues"
            value={fmtNum(stats.issues?.open ?? 0)}
            sub={`${stats.issues?.critical ?? 0} critical · ${stats.issues?.major ?? 0} major`}
            icon={ShieldAlert}
            tone={(stats.issues?.critical ?? 0) > 0 ? 'rose' : (stats.issues?.open ?? 0) > 0 ? 'amber' : 'emerald'}
          />
          <StatCard
            label="Revenue"
            value={fmtMoney(stats.revenue?.this_month ?? 0)}
            sub={`Lifetime ${fmtMoney(stats.revenue?.total ?? 0)}`}
            icon={DollarSign}
            tone="emerald"
          />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TABS — responsive (pills on desktop, dropdown on mobile)
         ══════════════════════════════════════════════════════════════ */}
      <ResponsiveTabs
        tabs={visibleTabs}
        active={tab}
        onChange={(k) => { setTab(k); setStatusFilter('all'); }}
      />

      {/* ══════════════════════════════════════════════════════════════
         TAB: OVERVIEW
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'overview' && canManage && (
        <div className="space-y-4">
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <MiniTile label="Available"      count={stats?.vehicles?.available ?? 0}      tone="emerald" icon={CheckCircle2} />
            <MiniTile label="On Trip"        count={stats?.vehicles?.on_trip ?? 0}        tone="sky"     icon={MapPin} />
            <MiniTile label="Maintenance"    count={stats?.vehicles?.maintenance ?? 0}    tone="amber"   icon={Wrench} />
            <MiniTile label="Out of Service" count={stats?.vehicles?.out_of_service ?? 0} tone="rose"    icon={XCircle} />
          </div>

          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {(stats?.maintenance?.overdue ?? 0) > 0 && (
              <AlertTile
                tone="rose" icon={Clock} title="Overdue maintenance"
                value={`${stats?.maintenance?.overdue} job${stats?.maintenance?.overdue === 1 ? '' : 's'}`}
                sub="Past scheduled date"
                onClick={() => { setTab('maintenance'); setStatusFilter('scheduled'); }}
              />
            )}
            {(stats?.issues?.critical ?? 0) > 0 && (
              <AlertTile
                tone="rose" icon={ShieldAlert} title="Critical issues"
                value={`${stats?.issues?.critical}`} sub="Vehicles out of service"
                onClick={() => { setTab('issues'); setStatusFilter('open'); }}
              />
            )}
            {expiringVehicles.length > 0 && (
              <AlertTile
                tone="amber" icon={ShieldAlert} title="Expiring compliance"
                value={`${expiringVehicles.length}`} sub="Insurance / fitness within 30 days"
                onClick={() => setTab('vehicles')}
              />
            )}
            {(stats?.bookings?.pending ?? 0) > 0 && (
              <AlertTile
                tone="sky" icon={ClipboardList} title="Pending bookings"
                value={`${stats?.bookings?.pending}`} sub="Awaiting confirmation"
                onClick={() => { setTab('bookings'); setStatusFilter('pending'); }}
              />
            )}
          </div>

          <div className="card !p-5">
            <div className="flex items-center justify-between mb-4 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-100">
                  <AlertTriangle className="h-3.5 w-3.5" />
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
                  Vehicles Needing Attention
                </div>
              </div>
              <button
                onClick={() => setTab('vehicles')}
                className="text-[11px] text-sky-600 font-semibold hover:text-sky-700 inline-flex items-center gap-1 shrink-0"
              >
                View all <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            {(() => {
              const attention = vehicles.filter((v) => {
                const ins = expiryStatus(v.insurance_expiry);
                const fit = expiryStatus(v.fitness_expiry);
                return v.service_overdue ||
                  ins.state === 'expired' || ins.state === 'soon' ||
                  fit.state === 'expired' || fit.state === 'soon' ||
                  (v.open_issues_count ?? 0) > 0 ||
                  v.status === 'out_of_service' || v.status === 'maintenance';
              });
              if (!attention.length) {
                return (
                  <div className="py-8 text-center">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                    <div className="text-[12px] font-semibold text-slate-700">All vehicles healthy</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">No service overdues or open issues.</div>
                  </div>
                );
              }
              return (
                <div className="space-y-2">
                  {attention.slice(0, 6).map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setViewingVehicle(v)}
                      className="w-full flex items-center gap-3 rounded-xl border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition px-3 py-2.5 text-left"
                    >
                      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ring-1 ${
                        v.status === 'out_of_service' ? 'bg-rose-50 text-rose-600 ring-rose-100'
                        : v.status === 'maintenance' ? 'bg-amber-50 text-amber-600 ring-amber-100'
                        : 'bg-sky-50 text-sky-600 ring-sky-100'
                      }`}>
                        <Car className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] font-semibold text-slate-800 truncate">
                          {v.plate_no} · {v.make} {v.model}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                          {v.service_overdue && <span className="text-amber-700 font-semibold">Service overdue</span>}
                          {(() => {
                            const lbl = expiryLabel('Insurance', v.insurance_expiry);
                            if (!lbl) return null;
                            const st = expiryStatus(v.insurance_expiry);
                            return (
                              <span className={st.state === 'expired' ? 'text-rose-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                {lbl}
                              </span>
                            );
                          })()}
                          {(() => {
                            const lbl = expiryLabel('Fitness', v.fitness_expiry);
                            if (!lbl) return null;
                            const st = expiryStatus(v.fitness_expiry);
                            return (
                              <span className={st.state === 'expired' ? 'text-rose-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                {lbl}
                              </span>
                            );
                          })()}
                          {(v.open_issues_count ?? 0) > 0 && (
                            <span className="text-orange-700 font-semibold">
                              {v.open_issues_count} open issue{v.open_issues_count === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>
                      </div>
                      <StatusPill map={VEHICLE_STATUS} value={v.status} />
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: VEHICLES
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'vehicles' && (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Search plate, make, model…"
            showFilters={showFilters}
            onToggleFilters={() => setShowFilters((v) => !v)}
            hasActiveFilter={statusFilter !== 'all'}
          />

          {showFilters && (
            <div className="card !p-3 -mt-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="label">Status</label>
                  <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="all">All statuses</option>
                    {Object.entries(VEHICLE_STATUS).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {filteredVehicles.map((v) => (
              <VehicleCard
                key={v.id}
                vehicle={v}
                canManage={canManage}
                onView={() => setViewingVehicle(v)}
                onEdit={() => openEditVehicle(v)}
                onDelete={() => requestDeleteVehicle(v)}
                onSchedule={() => openNewMaintenance(v.id)}
                onReportIssue={() => openNewIssue(v.id)}
              />
            ))}
            {!filteredVehicles.length && !loading && (
              <div className="lg:col-span-2 card py-14 text-center">
                <Car className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[13px] font-semibold text-slate-600">No vehicles</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {vehicles.length ? 'Nothing matches the current filters.' : 'Add your first vehicle to get started.'}
                </div>
                {canManage && !vehicles.length && (
                  <button onClick={openNewVehicle} className="btn-primary mt-4 inline-flex">
                    <Plus className="h-4 w-4" /> Add Vehicle
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: BOOKINGS
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'bookings' && (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Search booking no, customer, driver, plate…"
            showFilters={showFilters}
            onToggleFilters={() => setShowFilters((v) => !v)}
            hasActiveFilter={statusFilter !== 'all' || vehicleFilter !== 'all'}
          />

          {showFilters && (
            <div className="card !p-3 -mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Vehicle</label>
                <select
                  className="input"
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                >
                  <option value="all">All vehicles</option>
                  {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_no}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All statuses</option>
                  {Object.entries(BOOKING_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* DESKTOP TABLE */}
          <div className="hidden md:block card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Booking #</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Customer</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Vehicle</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5 hidden md:table-cell">Period</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Total</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                        {b.booking_no}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-800 truncate max-w-[200px]">
                          {b.customer_name ?? b.user?.full_name ?? '—'}
                        </div>
                        {b.user?.email && (
                          <div className="text-[10px] text-slate-500 truncate max-w-[200px]">
                            {b.user.email}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-800">{b.vehicle?.plate_no ?? '—'}</div>
                        <div className="text-[10px] text-slate-500">
                          {b.vehicle?.make} {b.vehicle?.model}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 hidden md:table-cell">
                        <div className="text-slate-700 whitespace-nowrap">{fmtDate(b.start_datetime)}</div>
                        <div className="text-[10px] text-slate-500 whitespace-nowrap">→ {fmtDate(b.end_datetime)}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusPill map={BOOKING_STATUS} value={b.status} />
                        {b.with_driver && (
                          <div className="text-[10px] text-sky-600 mt-0.5 font-semibold truncate max-w-[160px]">
                            🚗 {b.driver_name || b.driver?.full_name || 'Driver TBD'}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap tabular-nums">
                        {fmtMoney(b.total)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        {canManage && (
                          <KebabMenu>
                            {(close) => (
                              <>
                                {b.status !== 'confirmed' && b.status !== 'completed' && b.status !== 'cancelled' && (
                                  <MenuItem icon={CheckCircle2} label="Confirm" tone="success"
                                    onClick={() => { close(); updateBookingStatus(b, 'confirmed'); }} />
                                )}
                                {b.status === 'confirmed' && (
                                  <MenuItem icon={Clock} label="Mark ongoing" tone="default"
                                    onClick={() => { close(); updateBookingStatus(b, 'ongoing'); }} />
                                )}
                                {b.status === 'ongoing' && (
                                  <MenuItem icon={CheckCircle2} label="Complete" tone="success"
                                    onClick={() => { close(); updateBookingStatus(b, 'completed'); }} />
                                )}
                                {b.status !== 'cancelled' && b.status !== 'completed' && (
                                  <>
                                    <MenuSeparator />
                                    <MenuItem icon={XCircle} label="Cancel" tone="danger"
                                      onClick={() => { close(); updateBookingStatus(b, 'cancelled'); }} />
                                  </>
                                )}
                              </>
                            )}
                          </KebabMenu>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!filteredBookings.length && !loading && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <ClipboardList className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        No bookings found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE CARD LIST */}
          <div className="md:hidden space-y-3">
            {filteredBookings.map((b) => (
              <div key={b.id} className="card !p-0 overflow-hidden">
                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-slate-700 truncate">{b.booking_no}</div>
                      <div className="text-[13px] font-bold text-slate-900 truncate mt-0.5">
                        {b.customer_name ?? b.user?.full_name ?? '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {b.vehicle?.plate_no ?? '—'} · {b.vehicle?.make} {b.vehicle?.model}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <StatusPill map={BOOKING_STATUS} value={b.status} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] mt-2">
                    <div>
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Period</div>
                      <div className="text-slate-700">{fmtDate(b.start_datetime)}</div>
                      <div className="text-slate-500">→ {fmtDate(b.end_datetime)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Total</div>
                      <div className="text-[14px] font-bold text-slate-800 tabular-nums">{fmtMoney(b.total)}</div>
                    </div>
                  </div>

                  {b.with_driver && (
                    <div className="mt-2 text-[11px] text-sky-600 font-semibold truncate">
                      🚗 {b.driver_name || b.driver?.full_name || 'Driver TBD'}
                    </div>
                  )}
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                    {b.status !== 'confirmed' && b.status !== 'completed' && b.status !== 'cancelled' && (
                      <button
                        onClick={() => updateBookingStatus(b, 'confirmed')}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-600 active:bg-emerald-700 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                      </button>
                    )}
                    {b.status === 'confirmed' && (
                      <button
                        onClick={() => updateBookingStatus(b, 'ongoing')}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-sky-600 active:bg-sky-700 transition"
                      >
                        <Clock className="h-3.5 w-3.5" /> Start
                      </button>
                    )}
                    {b.status === 'ongoing' && (
                      <button
                        onClick={() => updateBookingStatus(b, 'completed')}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-600 active:bg-emerald-700 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                      </button>
                    )}
                    <KebabMenu>
                      {(close) => (
                        <>
                          {b.status !== 'confirmed' && b.status !== 'completed' && b.status !== 'cancelled' && (
                            <MenuItem icon={CheckCircle2} label="Confirm" tone="success"
                              onClick={() => { close(); updateBookingStatus(b, 'confirmed'); }} />
                          )}
                          {b.status === 'confirmed' && (
                            <MenuItem icon={Clock} label="Mark ongoing" tone="default"
                              onClick={() => { close(); updateBookingStatus(b, 'ongoing'); }} />
                          )}
                          {b.status === 'ongoing' && (
                            <MenuItem icon={CheckCircle2} label="Complete" tone="success"
                              onClick={() => { close(); updateBookingStatus(b, 'completed'); }} />
                          )}
                          {b.status !== 'cancelled' && b.status !== 'completed' && (
                            <>
                              <MenuSeparator />
                              <MenuItem icon={XCircle} label="Cancel" tone="danger"
                                onClick={() => { close(); updateBookingStatus(b, 'cancelled'); }} />
                            </>
                          )}
                        </>
                      )}
                    </KebabMenu>
                  </div>
                )}
              </div>
            ))}
            {!filteredBookings.length && !loading && (
              <div className="card py-14 text-center text-slate-400">
                <ClipboardList className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[12px] font-semibold text-slate-600">No bookings found.</div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: MAINTENANCE
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'maintenance' && canManage && (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Search…"
            showFilters={showFilters}
            onToggleFilters={() => setShowFilters((v) => !v)}
            hasActiveFilter={statusFilter !== 'all' || vehicleFilter !== 'all'}
          />

          {showFilters && (
            <div className="card !p-3 -mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Vehicle</label>
                <select
                  className="input"
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                >
                  <option value="all">All vehicles</option>
                  {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_no}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
          )}

          {/* DESKTOP TABLE */}
          <div className="hidden md:block card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Title</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Vehicle</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Type</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Scheduled</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Cost</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMaintenance.map((m) => (
                    <tr key={m.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-800 truncate max-w-[240px]">{m.title}</div>
                        {m.description && (
                          <div className="text-[10px] text-slate-500 truncate max-w-[240px]">{m.description}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {m.vehicle?.plate_no ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {titleCase(m.type)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {fmtDate(m.scheduled_date)}
                        {m.completed_date && (
                          <div className="text-[10px] text-emerald-600">Done {fmtDate(m.completed_date)}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <MaintenanceStatusPill status={m.status} priority={m.priority} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap tabular-nums">
                        {fmtMoney(m.cost)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <KebabMenu>
                          {(close) => (
                            <>
                              {m.status !== 'completed' && (
                                <MenuItem icon={CheckCircle2} label="Mark completed" tone="success"
                                  onClick={async () => {
                                    close();
                                    try {
                                      await api.patch(`/vehicle-maintenance/${m.id}`, { status: 'completed' });
                                      toast.success('Marked completed');
                                      await load();
                                    } catch (e) { toast.error(getErr(e)); }
                                  }} />
                              )}
                              <MenuItem icon={Pencil} label="Edit"
                                onClick={() => {
                                  close();
                                  setEditingMaintenance({
                                    ...m,
                                    completed_date: m.completed_date ?? '',
                                    mileage_at_service: m.mileage_at_service ?? '',
                                    vendor: m.vendor ?? '',
                                    reference: m.reference ?? '',
                                    notes: m.notes ?? '',
                                    set_vehicle_maintenance: false,
                                  });
                                }} />
                              {m.status !== 'completed' && (
                                <>
                                  <MenuSeparator />
                                  <MenuItem icon={Trash2} label="Delete" tone="danger"
                                    onClick={() => { close(); requestDeleteMaintenance(m); }} />
                                </>
                              )}
                            </>
                          )}
                        </KebabMenu>
                      </td>
                    </tr>
                  ))}
                  {!filteredMaintenance.length && !loading && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <Wrench className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        No maintenance records.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE CARD LIST */}
          <div className="md:hidden space-y-3">
            {filteredMaintenance.map((m) => (
              <div key={m.id} className="card !p-0 overflow-hidden">
                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-slate-900 truncate">{m.title}</div>
                      {m.description && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{m.description}</div>
                      )}
                      <div className="text-[11px] text-slate-700 mt-1">
                        {m.vehicle?.plate_no ?? '—'} ·{' '}
                        <span className="text-slate-600">{titleCase(m.type)}</span>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <MaintenanceStatusPill status={m.status} priority={m.priority} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] mt-2">
                    <div>
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Scheduled</div>
                      <div className="text-slate-700">{fmtDate(m.scheduled_date)}</div>
                      {m.completed_date && (
                        <div className="text-[10px] text-emerald-600">Done {fmtDate(m.completed_date)}</div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">Cost</div>
                      <div className="text-[14px] font-bold text-slate-800 tabular-nums">{fmtMoney(m.cost)}</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                  {m.status !== 'completed' && (
                    <button
                      onClick={async () => {
                        try {
                          await api.patch(`/vehicle-maintenance/${m.id}`, { status: 'completed' });
                          toast.success('Marked completed');
                          await load();
                        } catch (e) { toast.error(getErr(e)); }
                      }}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-600 active:bg-emerald-700 transition"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                    </button>
                  )}
                  <KebabMenu>
                    {(close) => (
                      <>
                        {m.status !== 'completed' && (
                          <MenuItem icon={CheckCircle2} label="Mark completed" tone="success"
                            onClick={async () => {
                              close();
                              try {
                                await api.patch(`/vehicle-maintenance/${m.id}`, { status: 'completed' });
                                toast.success('Marked completed');
                                await load();
                              } catch (e) { toast.error(getErr(e)); }
                            }} />
                        )}
                        <MenuItem icon={Pencil} label="Edit"
                          onClick={() => {
                            close();
                            setEditingMaintenance({
                              ...m,
                              completed_date: m.completed_date ?? '',
                              mileage_at_service: m.mileage_at_service ?? '',
                              vendor: m.vendor ?? '',
                              reference: m.reference ?? '',
                              notes: m.notes ?? '',
                              set_vehicle_maintenance: false,
                            });
                          }} />
                        {m.status !== 'completed' && (
                          <>
                            <MenuSeparator />
                            <MenuItem icon={Trash2} label="Delete" tone="danger"
                              onClick={() => { close(); requestDeleteMaintenance(m); }} />
                          </>
                        )}
                      </>
                    )}
                  </KebabMenu>
                </div>
              </div>
            ))}
            {!filteredMaintenance.length && !loading && (
              <div className="card py-14 text-center text-slate-400">
                <Wrench className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[12px] font-semibold text-slate-600">No maintenance records.</div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: ISSUES
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'issues' && (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Search issues…"
            showFilters={showFilters}
            onToggleFilters={() => setShowFilters((v) => !v)}
            hasActiveFilter={statusFilter !== 'all' || vehicleFilter !== 'all'}
          />

          {showFilters && (
            <div className="card !p-3 -mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Vehicle</label>
                <select
                  className="input"
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                >
                  <option value="all">All vehicles</option>
                  {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_no}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="open">Open</option>
                  <option value="in_review">In review</option>
                  <option value="resolved">Resolved</option>
                  <option value="dismissed">Dismissed</option>
                </select>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {filteredIssues.map((i) => (
              <div key={i.id} className="card !p-4">
                <div className="flex items-start gap-3">
                  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ring-1 ${
                    i.severity === 'critical' ? 'bg-rose-50 text-rose-600 ring-rose-100'
                    : i.severity === 'major' ? 'bg-orange-50 text-orange-600 ring-orange-100'
                    : i.severity === 'moderate' ? 'bg-amber-50 text-amber-600 ring-amber-100'
                    : 'bg-sky-50 text-sky-600 ring-sky-100'
                  }`}>
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-slate-800 truncate">{i.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Car className="h-3 w-3" /> {i.vehicle?.plate_no}
                          </span>
                          {i.reporter && <span>Reported by {i.reporter.full_name}</span>}
                          <span>{fmtDate(i.created_at?.slice(0, 10))}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`inline-flex items-center rounded-full ring-1 font-bold uppercase tracking-wider px-2 py-0.5 text-[10px] ${SEVERITY[i.severity] ?? SEVERITY.moderate}`}>
                          {i.severity}
                        </span>
                        <IssueStatusPill status={i.status} />
                      </div>
                    </div>

                    <div className="mt-2 text-[12px] text-slate-700">{i.description}</div>

                    {i.resolution_notes && (
                      <div className="mt-2 rounded-lg bg-emerald-50 ring-1 ring-emerald-100 px-3 py-2 text-[11px] text-emerald-800">
                        <strong>Resolution:</strong> {i.resolution_notes}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-[11px] text-slate-500">
                        {i.mileage_when_reported != null && (
                          <span className="inline-flex items-center gap-1 mr-3">
                            <Gauge className="h-3 w-3" /> {fmtNum(i.mileage_when_reported)} km
                          </span>
                        )}
                        {i.repair_cost != null && (
                          <span className="inline-flex items-center gap-1 mr-3">
                            <DollarSign className="h-3 w-3" /> {fmtMoney(i.repair_cost)}
                          </span>
                        )}
                        {i.booking && <span>Booking {i.booking.booking_no}</span>}
                      </div>
                      {canManage && (
                        <div className="flex gap-2 flex-wrap">
                          {i.status !== 'resolved' && i.status !== 'dismissed' && (
                            <button
                              onClick={() => setEditingIssue({
                                id: i.id,
                                vehicle_id: i.vehicle?.id,
                                title: i.title,
                                description: i.description,
                                severity: i.severity,
                                status: 'resolved',
                                repair_cost: i.repair_cost ?? '',
                                resolution_notes: '',
                              })}
                              className="btn-success btn-sm"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                            </button>
                          )}
                          <button onClick={() => setEditingIssue({ ...i })} className="btn-outline btn-sm">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {i.status !== 'resolved' && (
                            <button onClick={() => requestDeleteIssue(i)} className="btn-danger btn-sm">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {!filteredIssues.length && !loading && (
              <div className="card py-14 text-center">
                <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-emerald-400" />
                <div className="text-[13px] font-semibold text-slate-600">No issues reported</div>
                <div className="text-[11px] text-slate-500 mt-1">Everything is running smoothly.</div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: LOGS
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'logs' && canManage && (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Search activity…"
            showFilters={showFilters}
            onToggleFilters={() => setShowFilters((v) => !v)}
            hasActiveFilter={vehicleFilter !== 'all'}
          />

          {showFilters && (
            <div className="card !p-3 -mt-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="label">Vehicle</label>
                  <select
                    className="input"
                    value={vehicleFilter}
                    onChange={(e) => setVehicleFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                  >
                    <option value="all">All vehicles</option>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_no}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="card !p-5">
            {filteredLogs.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-sm">No activity recorded.</div>
            ) : (
              <div className="space-y-1.5">
                {filteredLogs.map((l) => (
                  <div key={l.id} className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50 transition">
                    <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ${
                      l.event === 'created' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                      : l.event === 'deleted' ? 'bg-rose-50 text-rose-600 ring-rose-100'
                      : l.event === 'booked' ? 'bg-sky-50 text-sky-600 ring-sky-100'
                      : l.event === 'maintenance' ? 'bg-amber-50 text-amber-600 ring-amber-100'
                      : l.event === 'issue' ? 'bg-orange-50 text-orange-600 ring-orange-100'
                      : l.event === 'issue_resolved' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                      : 'bg-slate-50 text-slate-600 ring-slate-100'
                    }`}>
                      <Activity className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 truncate">{l.summary}</div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                        {l.vehicle && <span>{l.vehicle.plate_no}</span>}
                        {l.user && <span>· {l.user.full_name}</span>}
                        <span>· {titleCase(l.event)}</span>
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                      {fmtDateTime(l.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         VEHICLE CREATE / EDIT MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingVehicle}
        onClose={() => setEditingVehicle(null)}
        title={editingVehicle?.id ? 'Edit Vehicle' : 'Add Vehicle'}
        maxWidth="max-w-3xl"
      >
        {editingVehicle && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="label">Plate No. <span className="text-red-500">*</span></label>
                <input className="input uppercase" value={editingVehicle.plate_no}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, plate_no: e.target.value })} />
              </div>
              <div>
                <label className="label">VIN</label>
                <input className="input" value={editingVehicle.vin}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, vin: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={editingVehicle.status}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, status: e.target.value })}>
                  {Object.entries(VEHICLE_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="label">Make <span className="text-red-500">*</span></label>
                <input className="input" placeholder="Toyota"
                  value={editingVehicle.make}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, make: e.target.value })} />
              </div>
              <div>
                <label className="label">Model <span className="text-red-500">*</span></label>
                <input className="input" placeholder="Hilux"
                  value={editingVehicle.model}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, model: e.target.value })} />
              </div>
              <div>
                <label className="label">Year</label>
                <input type="number" className="input tabular-nums"
                  value={editingVehicle.year}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, year: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Color</label>
                <input className="input" value={editingVehicle.color}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, color: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="label">Seats</label>
                <input type="number" min={1} className="input tabular-nums"
                  value={editingVehicle.seats}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, seats: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Daily Rate <span className="text-red-500">*</span></label>
                <input type="number" min={0} className="input tabular-nums"
                  value={editingVehicle.daily_rate}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, daily_rate: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Mileage (km)</label>
                <input type="number" min={0} className="input tabular-nums"
                  value={editingVehicle.current_mileage}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, current_mileage: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Fuel Type</label>
                <select className="input"
                  value={editingVehicle.fuel_type}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, fuel_type: e.target.value })}>
                  <option value="petrol">Petrol</option>
                  <option value="diesel">Diesel</option>
                  <option value="electric">Electric</option>
                  <option value="hybrid">Hybrid</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="label">Next Service Due</label>
                <input type="date" className="input"
                  value={editingVehicle.next_service_due}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, next_service_due: e.target.value })} />
              </div>
              <div>
                <label className="label">Next Service Mileage</label>
                <input type="number" min={0} className="input tabular-nums"
                  value={editingVehicle.next_service_mileage}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, next_service_mileage: e.target.value })} />
              </div>
              <div>
                <label className="label">Insurance Expiry</label>
                <input type="date" className="input"
                  value={editingVehicle.insurance_expiry}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, insurance_expiry: e.target.value })} />
                {editingVehicle.insurance_expiry && (() => {
                  const { state, days } = expiryStatus(editingVehicle.insurance_expiry);
                  if (state === 'expired') return <p className="mt-1 text-[10px] text-rose-600 font-semibold">Expired {Math.abs(days!)}d ago</p>;
                  if (state === 'soon')    return <p className="mt-1 text-[10px] text-amber-600 font-semibold">{days}d left</p>;
                  return null;
                })()}
              </div>
              <div>
                <label className="label">Fitness Expiry</label>
                <input type="date" className="input"
                  value={editingVehicle.fitness_expiry}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, fitness_expiry: e.target.value })} />
                {editingVehicle.fitness_expiry && (() => {
                  const { state, days } = expiryStatus(editingVehicle.fitness_expiry);
                  if (state === 'expired') return <p className="mt-1 text-[10px] text-rose-600 font-semibold">Expired {Math.abs(days!)}d ago</p>;
                  if (state === 'soon')    return <p className="mt-1 text-[10px] text-amber-600 font-semibold">{days}d left</p>;
                  return null;
                })()}
              </div>
            </div>

            <div>
              <label className="label">Assigned Driver</label>
              <select className="input"
                value={editingVehicle.assigned_driver_id}
                onChange={(e) => setEditingVehicle({ ...editingVehicle, assigned_driver_id: e.target.value })}>
                <option value="">— None —</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.full_name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Notes</label>
              <textarea className="input" rows={2}
                value={editingVehicle.notes}
                onChange={(e) => setEditingVehicle({ ...editingVehicle, notes: e.target.value })} />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingVehicle(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveVehicle} disabled={loading} className="btn-primary w-full sm:w-auto">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingVehicle.id ? 'Save Changes' : 'Add Vehicle'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         VEHICLE DETAIL MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!viewingVehicle}
        onClose={() => setViewingVehicle(null)}
        title={viewingVehicle ? `${viewingVehicle.plate_no} · ${viewingVehicle.make} ${viewingVehicle.model}` : ''}
        maxWidth="max-w-2xl"
      >
        {viewingVehicle && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <DetailTile label="Status" value={<StatusPill map={VEHICLE_STATUS} value={viewingVehicle.status} />} />
              <DetailTile label="Mileage" value={`${fmtNum(viewingVehicle.current_mileage)} km`} />
              <DetailTile label="Daily Rate" value={fmtMoney(viewingVehicle.daily_rate)} />
              <DetailTile label="Seats" value={viewingVehicle.seats} />
            </div>

            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              <DetailRow
                label="Next Service Due"
                value={viewingVehicle.next_service_due ? fmtDate(viewingVehicle.next_service_due) : '—'}
                tone={viewingVehicle.service_overdue ? 'danger' : undefined}
              />
              <DetailRow
                label="Insurance Expiry"
                value={(() => {
                  const { state, days } = expiryStatus(viewingVehicle.insurance_expiry);
                  if (state === 'none') return '—';
                  const d = fmtDate(viewingVehicle.insurance_expiry);
                  if (state === 'expired') return `${d} · expired ${Math.abs(days!)}d ago`;
                  if (state === 'soon')    return `${d} · ${days}d left`;
                  return d;
                })()}
                tone={
                  expiryStatus(viewingVehicle.insurance_expiry).state === 'expired' ? 'danger'
                  : expiryStatus(viewingVehicle.insurance_expiry).state === 'soon' ? 'warning'
                  : undefined
                }
              />
              <DetailRow
                label="Fitness Expiry"
                value={(() => {
                  const { state, days } = expiryStatus(viewingVehicle.fitness_expiry);
                  if (state === 'none') return '—';
                  const d = fmtDate(viewingVehicle.fitness_expiry);
                  if (state === 'expired') return `${d} · expired ${Math.abs(days!)}d ago`;
                  if (state === 'soon')    return `${d} · ${days}d left`;
                  return d;
                })()}
                tone={
                  expiryStatus(viewingVehicle.fitness_expiry).state === 'expired' ? 'danger'
                  : expiryStatus(viewingVehicle.fitness_expiry).state === 'soon' ? 'warning'
                  : undefined
                }
              />
              <DetailRow label="Fuel Type" value={titleCase(viewingVehicle.fuel_type) || '—'} />
              <DetailRow label="VIN" value={viewingVehicle.vin || '—'} mono />
              <DetailRow label="Driver" value={viewingVehicle.assigned_driver?.full_name || 'Unassigned'} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => { setTab('issues'); setVehicleFilter(viewingVehicle.id); setViewingVehicle(null); }}
                className="rounded-xl bg-rose-50 ring-1 ring-rose-100 p-3 text-left hover:bg-rose-100 transition"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Open Issues</div>
                <div className="text-[18px] font-extrabold text-rose-800 mt-1 tabular-nums">{viewingVehicle.open_issues_count ?? 0}</div>
              </button>
              <button
                onClick={() => { setTab('maintenance'); setVehicleFilter(viewingVehicle.id); setViewingVehicle(null); }}
                className="rounded-xl bg-amber-50 ring-1 ring-amber-100 p-3 text-left hover:bg-amber-100 transition"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Upcoming Jobs</div>
                <div className="text-[18px] font-extrabold text-amber-800 mt-1 tabular-nums">{viewingVehicle.upcoming_maintenance ?? 0}</div>
              </button>
            </div>

            {viewingVehicle.notes && (
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100 text-[12px] text-slate-700">
                {viewingVehicle.notes}
              </div>
            )}

            {canManage && (
              <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-4 border-t border-slate-100">
                <div className="flex gap-2">
                  <button onClick={() => { openNewMaintenance(viewingVehicle.id); setViewingVehicle(null); }} className="btn-outline btn-sm">
                    <Wrench className="h-3.5 w-3.5" /> Schedule
                  </button>
                  <button onClick={() => { openNewIssue(viewingVehicle.id); setViewingVehicle(null); }} className="btn-outline btn-sm">
                    <AlertTriangle className="h-3.5 w-3.5" /> Report Issue
                  </button>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { openEditVehicle(viewingVehicle); setViewingVehicle(null); }} className="btn-primary w-full sm:w-auto">
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         BOOKING MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!creatingBooking}
        onClose={() => setCreatingBooking(null)}
        title="New Booking"
        maxWidth="max-w-2xl"
      >
        {creatingBooking && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Vehicle <span className="text-red-500">*</span></label>
                <select className="input"
                  value={creatingBooking.vehicle_id}
                  onChange={(e) => setCreatingBooking({ ...creatingBooking, vehicle_id: e.target.value })}>
                  <option value="">— Select vehicle —</option>
                  {vehicles
                    .filter((v) => v.status === 'available')
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate_no} · {v.make} {v.model} · {fmtMoney(v.daily_rate)}/day
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="label">
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <input
                  className="input"
                  placeholder="Type the customer's full name"
                  value={creatingBooking.customer_name}
                  disabled={isCustomer}
                  onChange={(e) => setCreatingBooking({ ...creatingBooking, customer_name: e.target.value })}
                />
                {isCustomer && (
                  <p className="mt-1 text-[10px] text-slate-500">
                    Bookings are recorded under your name automatically.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Start <span className="text-red-500">*</span></label>
                <input type="datetime-local" className="input"
                  value={creatingBooking.start_datetime}
                  onChange={(e) => setCreatingBooking({ ...creatingBooking, start_datetime: e.target.value })} />
              </div>
              <div>
                <label className="label">End <span className="text-red-500">*</span></label>
                <input type="datetime-local" className="input"
                  value={creatingBooking.end_datetime}
                  onChange={(e) => setCreatingBooking({ ...creatingBooking, end_datetime: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Pickup Location <span className="text-red-500">*</span></label>
                <input className="input"
                  value={creatingBooking.pickup_location}
                  onChange={(e) => setCreatingBooking({ ...creatingBooking, pickup_location: e.target.value })} />
              </div>
              <div>
                <label className="label">Dropoff Location</label>
                <input className="input"
                  value={creatingBooking.dropoff_location}
                  onChange={(e) => setCreatingBooking({ ...creatingBooking, dropoff_location: e.target.value })} />
              </div>
            </div>

            <label className="flex items-center gap-3 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 p-3">
              <input type="checkbox"
                checked={creatingBooking.with_driver}
                onChange={(e) => setCreatingBooking({
                  ...creatingBooking,
                  with_driver: e.target.checked,
                  driver_name: e.target.checked ? creatingBooking.driver_name : '',
                })}
                className="h-4 w-4 rounded border-slate-300 shrink-0" />
              <span className="text-[12px] font-semibold text-slate-700">
                Include a driver <span className="text-slate-500 font-normal">(+MWK 2,500 / day)</span>
              </span>
            </label>

            {creatingBooking.with_driver && (
              <div>
                <label className="label">Driver Name <span className="text-red-500">*</span></label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    className="input pl-10"
                    placeholder="Type the driver's full name"
                    value={creatingBooking.driver_name}
                    onChange={(e) => setCreatingBooking({ ...creatingBooking, driver_name: e.target.value })}
                  />
                </div>
                {drivers.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className="text-[10px] text-slate-500 mr-1">Quick pick:</span>
                    {drivers.slice(0, 4).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setCreatingBooking({ ...creatingBooking, driver_name: d.full_name })}
                        className="rounded-full bg-slate-100 hover:bg-sky-100 hover:text-sky-700 px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition"
                      >
                        {d.full_name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="label">Notes</label>
              <textarea className="input" rows={2}
                value={creatingBooking.notes}
                onChange={(e) => setCreatingBooking({ ...creatingBooking, notes: e.target.value })} />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setCreatingBooking(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveBooking} disabled={loading} className="btn-primary w-full sm:w-auto">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Booking'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         MAINTENANCE MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingMaintenance}
        onClose={() => setEditingMaintenance(null)}
        title={editingMaintenance?.id ? 'Edit Maintenance' : 'Schedule Maintenance'}
        maxWidth="max-w-2xl"
      >
        {editingMaintenance && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="label">Vehicle <span className="text-red-500">*</span></label>
                <select className="input"
                  value={editingMaintenance.vehicle_id}
                  disabled={!!editingMaintenance.id}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, vehicle_id: e.target.value })}>
                  <option value="">— Select —</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate_no} · {v.make}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Type</label>
                <select className="input"
                  value={editingMaintenance.type}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, type: e.target.value })}>
                  {MAINTENANCE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Priority</label>
                <select className="input"
                  value={editingMaintenance.priority}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className="label">Title <span className="text-red-500">*</span></label>
              <input className="input" placeholder="e.g. 40,000 km service"
                value={editingMaintenance.title}
                onChange={(e) => setEditingMaintenance({ ...editingMaintenance, title: e.target.value })} />
            </div>

            <div>
              <label className="label">Description</label>
              <textarea className="input" rows={2}
                value={editingMaintenance.description}
                onChange={(e) => setEditingMaintenance({ ...editingMaintenance, description: e.target.value })} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="label">Scheduled <span className="text-red-500">*</span></label>
                <input type="date" className="input"
                  value={editingMaintenance.scheduled_date}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, scheduled_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Completed Date</label>
                <input type="date" className="input"
                  value={editingMaintenance.completed_date}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, completed_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input"
                  value={editingMaintenance.status}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, status: e.target.value })}>
                  <option value="scheduled">Scheduled</option>
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Cost (MWK)</label>
                <input type="number" min={0} className="input tabular-nums"
                  value={editingMaintenance.cost}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, cost: e.target.value })} />
              </div>
              <div>
                <label className="label">Mileage at Service</label>
                <input type="number" min={0} className="input tabular-nums"
                  value={editingMaintenance.mileage_at_service}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, mileage_at_service: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Vendor / Garage</label>
                <input className="input"
                  value={editingMaintenance.vendor}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, vendor: e.target.value })} />
              </div>
              <div>
                <label className="label">Reference / Invoice #</label>
                <input className="input"
                  value={editingMaintenance.reference}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, reference: e.target.value })} />
              </div>
            </div>

            {!editingMaintenance.id && (
              <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 p-3">
                <input type="checkbox"
                  checked={!!editingMaintenance.set_vehicle_maintenance}
                  onChange={(e) => setEditingMaintenance({ ...editingMaintenance, set_vehicle_maintenance: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 mt-0.5 shrink-0" />
                <span className="text-[12px] text-slate-700">
                  Mark vehicle as <strong>in maintenance</strong> — it won't be bookable until completed
                </span>
              </label>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingMaintenance(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveMaintenance} disabled={loading} className="btn-primary w-full sm:w-auto">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingMaintenance.id ? 'Save' : 'Schedule'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         ISSUE MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingIssue}
        onClose={() => setEditingIssue(null)}
        title={editingIssue?.id ? 'Update Issue' : 'Report Issue'}
        maxWidth="max-w-2xl"
      >
        {editingIssue && (
          <div className="space-y-4">
            {!editingIssue.id && (
              <div>
                <label className="label">Vehicle <span className="text-red-500">*</span></label>
                <select className="input"
                  value={editingIssue.vehicle_id}
                  onChange={(e) => setEditingIssue({ ...editingIssue, vehicle_id: e.target.value })}>
                  <option value="">— Select —</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate_no} · {v.make} {v.model}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="label">Title <span className="text-red-500">*</span></label>
              <input className="input" placeholder="e.g. Brakes squealing"
                value={editingIssue.title}
                onChange={(e) => setEditingIssue({ ...editingIssue, title: e.target.value })} />
            </div>

            <div>
              <label className="label">Description <span className="text-red-500">*</span></label>
              <textarea className="input" rows={3}
                value={editingIssue.description}
                onChange={(e) => setEditingIssue({ ...editingIssue, description: e.target.value })} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Severity <span className="text-red-500">*</span></label>
                <select className="input"
                  value={editingIssue.severity}
                  onChange={(e) => setEditingIssue({ ...editingIssue, severity: e.target.value })}>
                  {SEVERITY_ORDER.map((s) => (
                    <option key={s} value={s}>{titleCase(s)}</option>
                  ))}
                </select>
              </div>
              {editingIssue.id ? (
                <div>
                  <label className="label">Status</label>
                  <select className="input"
                    value={editingIssue.status}
                    onChange={(e) => setEditingIssue({ ...editingIssue, status: e.target.value })}>
                    <option value="open">Open</option>
                    <option value="in_review">In review</option>
                    <option value="resolved">Resolved</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="label">Mileage when reported</label>
                  <input type="number" min={0} className="input tabular-nums"
                    value={editingIssue.mileage_when_reported}
                    onChange={(e) => setEditingIssue({ ...editingIssue, mileage_when_reported: e.target.value })} />
                </div>
              )}
            </div>

            {editingIssue.id && editingIssue.status === 'resolved' && (
              <>
                <div>
                  <label className="label">Repair Cost (MWK)</label>
                  <input type="number" min={0} className="input tabular-nums"
                    value={editingIssue.repair_cost}
                    onChange={(e) => setEditingIssue({ ...editingIssue, repair_cost: e.target.value })} />
                </div>
                <div>
                  <label className="label">Resolution Notes</label>
                  <textarea className="input" rows={2}
                    value={editingIssue.resolution_notes}
                    onChange={(e) => setEditingIssue({ ...editingIssue, resolution_notes: e.target.value })} />
                </div>
              </>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingIssue(null)} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={saveIssue} disabled={loading} className="btn-primary w-full sm:w-auto">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingIssue.id ? 'Save' : 'Report'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CONFIRM
         ══════════════════════════════════════════════════════════════ */}
      <Modal open={!!confirm} onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.title ?? ''} maxWidth="max-w-md">
        {confirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${
                confirm.variant === 'danger' ? 'bg-red-50 text-red-600 ring-red-100'
                : confirm.variant === 'success' ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                : 'bg-sky-50 text-sky-600 ring-sky-100'
              }`}>
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1">{confirm.message}</p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setConfirm(null)} disabled={confirmBusy} className="btn-outline w-full sm:w-auto">Cancel</button>
              <button onClick={runConfirm} disabled={confirmBusy}
                className={`w-full sm:w-auto ${confirm.variant === 'danger' ? 'btn-danger' : confirm.variant === 'success' ? 'btn-success' : 'btn-primary'}`}>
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

const TONES: Record<string, { bg: string; text: string; ring: string; gradient: string }> = {
  sky:     { bg: 'bg-sky-50',     text: 'text-sky-600',     ring: 'ring-sky-100',     gradient: 'from-sky-500 to-sky-400' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', ring: 'ring-emerald-100', gradient: 'from-emerald-500 to-emerald-400' },
  amber:   { bg: 'bg-amber-50',   text: 'text-amber-600',   ring: 'ring-amber-100',   gradient: 'from-amber-500 to-amber-400' },
  rose:    { bg: 'bg-rose-50',    text: 'text-rose-600',    ring: 'ring-rose-100',    gradient: 'from-rose-500 to-rose-400' },
};

function StatCard({ label, value, sub, icon: Icon, tone = 'sky' }: {
  label: string; value: any; sub?: string; icon: React.ElementType; tone?: keyof typeof TONES;
}) {
  const t = TONES[tone];
  return (
    <div className="card relative overflow-hidden !p-4">
      <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-start justify-between relative gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">{label}</div>
          <div className="mt-1 text-lg sm:text-xl lg:text-2xl font-extrabold text-slate-900 tabular-nums leading-tight break-words">{value}</div>
          {sub && <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 leading-tight break-words">{sub}</div>}
        </div>
        <div className={`grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
      </div>
    </div>
  );
}

function MiniTile({ label, count, tone, icon: Icon }: {
  label: string; count: number; tone: keyof typeof TONES; icon: React.ElementType;
}) {
  const t = TONES[tone];
  return (
    <div className={`rounded-xl border p-3 ${t.bg} ring-1 ${t.ring} border-transparent flex items-center gap-3`}>
      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white ${t.text} shadow-sm`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-slate-600 font-bold truncate">{label}</div>
        <div className="text-[15px] sm:text-[16px] font-extrabold text-slate-800 tabular-nums">{count}</div>
      </div>
    </div>
  );
}

function AlertTile({ tone, icon: Icon, title, value, sub, onClick }: {
  tone: keyof typeof TONES; icon: React.ElementType; title: string; value: string; sub?: string; onClick: () => void;
}) {
  const t = TONES[tone];
  return (
    <button onClick={onClick} className="card !p-4 text-left relative overflow-hidden hover:shadow-md transition">
      <div className={`absolute -right-4 -top-4 h-16 w-16 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-center gap-3 relative">
        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold truncate">{title}</div>
          <div className="text-[14px] sm:text-[15px] font-bold text-slate-800 tabular-nums break-words">{value}</div>
          {sub && <div className="text-[10px] text-slate-500 truncate">{sub}</div>}
        </div>
        <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
      </div>
    </button>
  );
}

function FilterBar({ search, onSearch, placeholder, showFilters, onToggleFilters, hasActiveFilter }: {
  search: string;
  onSearch: (v: string) => void;
  placeholder: string;
  showFilters: boolean;
  onToggleFilters: () => void;
  hasActiveFilter: boolean;
}) {
  return (
    <div className="card !p-3">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input className="input pl-10 pr-10" placeholder={placeholder}
            value={search} onChange={(e) => onSearch(e.target.value)} />
          {search && (
            <button onClick={() => onSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100">
              <X className="h-3.5 w-3.5 text-slate-500" />
            </button>
          )}
        </div>
        <button onClick={onToggleFilters}
          className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}>
          <Filter className="h-4 w-4" />
          <span className="hidden sm:inline">Filters</span>
          {hasActiveFilter && <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />}
        </button>
      </div>
    </div>
  );
}

function StatusPill({ map, value }: { map: Record<string, { label: string; cls: string }>; value: string }) {
  const cfg = map[value] ?? { label: value, cls: 'bg-slate-100 text-slate-600 ring-slate-200' };
  return (
    <span className={`inline-flex items-center rounded-full ring-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

function MaintenanceStatusPill({ status, priority }: { status: string; priority: string }) {
  const map: Record<string, string> = {
    scheduled:   'bg-sky-50 text-sky-700 ring-sky-200',
    in_progress: 'bg-amber-50 text-amber-700 ring-amber-200',
    completed:   'bg-emerald-50 text-emerald-700 ring-emerald-200',
    cancelled:   'bg-slate-100 text-slate-600 ring-slate-200',
  };
  const cls = map[status] ?? map.scheduled;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span className={`inline-flex items-center rounded-full ring-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${cls}`}>
        {titleCase(status)}
      </span>
      {(priority === 'high' || priority === 'urgent') && (
        <span className={`text-[9px] font-bold uppercase tracking-wider ${
          priority === 'urgent' ? 'text-rose-600' : 'text-amber-600'
        }`}>
          {priority} priority
        </span>
      )}
    </div>
  );
}

function IssueStatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    open:      'bg-amber-50 text-amber-700 ring-amber-200',
    in_review: 'bg-sky-50 text-sky-700 ring-sky-200',
    resolved:  'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dismissed: 'bg-slate-100 text-slate-600 ring-slate-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full ring-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${map[status] ?? map.open}`}>
      {titleCase(status)}
    </span>
  );
}

function DetailTile({ label, value }: { label: string; value: any }) {
  return (
    <div className="rounded-lg bg-slate-50 px-2.5 py-2 min-w-0">
      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">{label}</div>
      <div className="text-[12px] sm:text-[13px] font-bold mt-0.5 text-slate-800 tabular-nums break-words">{value}</div>
    </div>
  );
}

function DetailRow({ label, value, tone, mono }: { label: string; value: string; tone?: 'danger' | 'warning'; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5">
      <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 shrink-0">{label}</span>
      <span className={`text-[11px] sm:text-[12px] text-right break-words ${
        tone === 'danger' ? 'text-rose-600 font-semibold'
        : tone === 'warning' ? 'text-amber-600 font-semibold'
        : mono ? 'font-mono text-slate-700'
        : 'text-slate-800'
      }`}>{value}</span>
    </div>
  );
}

function VehicleCard({ vehicle, canManage, onView, onEdit, onDelete, onSchedule, onReportIssue }: {
  vehicle: AnyObj;
  canManage: boolean;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSchedule: () => void;
  onReportIssue: () => void;
}) {
  const v = vehicle;
  const ins = expiryStatus(v.insurance_expiry);
  const fit = expiryStatus(v.fitness_expiry);
  const complianceAlert = ins.state === 'expired' || ins.state === 'soon' || fit.state === 'expired' || fit.state === 'soon';
  const attention = v.service_overdue || complianceAlert ||
    (v.open_issues_count ?? 0) > 0 || v.status === 'out_of_service' || v.status === 'maintenance';

  return (
    <div className="card relative overflow-hidden">
      <div className={`absolute top-0 left-0 right-0 h-1 ${
        v.status === 'available' ? 'bg-gradient-to-r from-sky-500 to-emerald-500'
        : v.status === 'on_trip' ? 'bg-sky-500'
        : v.status === 'maintenance' ? 'bg-amber-500'
        : 'bg-rose-500'
      }`} />

      <div className="flex items-start gap-3 pt-1">
        <div className={`grid h-11 w-11 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-xl ring-1 ${
          v.status === 'available' ? 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white ring-transparent shadow-md shadow-sky-500/20'
          : v.status === 'on_trip' ? 'bg-sky-100 text-sky-700 ring-sky-200'
          : v.status === 'maintenance' ? 'bg-amber-100 text-amber-700 ring-amber-200'
          : 'bg-rose-100 text-rose-700 ring-rose-200'
        }`}>
          <Car className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <div className="text-[14px] font-extrabold text-slate-900 truncate">{v.plate_no}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {v.make} {v.model} · {v.year}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <StatusPill map={VEHICLE_STATUS} value={v.status} />
              {canManage && (
                <KebabMenu>
                  {(close) => (
                    <>
                      <MenuItem icon={Eye} label="View details" onClick={() => { close(); onView(); }} />
                      <MenuItem icon={Pencil} label="Edit" onClick={() => { close(); onEdit(); }} />
                      <MenuSeparator />
                      <MenuItem icon={Wrench} label="Schedule maintenance" onClick={() => { close(); onSchedule(); }} />
                      <MenuItem icon={AlertTriangle} label="Report issue" onClick={() => { close(); onReportIssue(); }} />
                      <MenuSeparator />
                      <MenuItem icon={Trash2} label="Delete" tone="danger" onClick={() => { close(); onDelete(); }} />
                    </>
                  )}
                </KebabMenu>
              )}
            </div>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
            <div className="min-w-0">
              <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Rate</div>
              <div className="font-semibold text-emerald-700 tabular-nums truncate">{fmtMoney(v.daily_rate)}</div>
            </div>
            <div className="min-w-0">
              <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Mileage</div>
              <div className="font-semibold text-slate-700 tabular-nums truncate">{fmtNum(v.current_mileage)} km</div>
            </div>
            <div className="min-w-0">
              <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Seats</div>
              <div className="font-semibold text-slate-700 tabular-nums">{v.seats}</div>
            </div>
          </div>

          {attention && (
            <div className="mt-3 flex items-center gap-2 flex-wrap text-[10px]">
              {v.service_overdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200 px-2 py-0.5 font-semibold">
                  <Wrench className="h-2.5 w-2.5" /> Service overdue
                </span>
              )}
              {ins.state === 'expired' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-200 px-2 py-0.5 font-semibold">
                  <ShieldAlert className="h-2.5 w-2.5" /> Insurance expired {Math.abs(ins.days!)}d ago
                </span>
              )}
              {ins.state === 'soon' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200 px-2 py-0.5 font-semibold">
                  <ShieldAlert className="h-2.5 w-2.5" /> Insurance: {ins.days}d left
                </span>
              )}
              {fit.state === 'expired' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-200 px-2 py-0.5 font-semibold">
                  <FileText className="h-2.5 w-2.5" /> Fitness expired {Math.abs(fit.days!)}d ago
                </span>
              )}
              {fit.state === 'soon' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200 px-2 py-0.5 font-semibold">
                  <FileText className="h-2.5 w-2.5" /> Fitness: {fit.days}d left
                </span>
              )}
              {(v.open_issues_count ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 text-orange-700 ring-1 ring-orange-200 px-2 py-0.5 font-semibold">
                  <AlertTriangle className="h-2.5 w-2.5" /> {v.open_issues_count} issue{v.open_issues_count === 1 ? '' : 's'}
                </span>
              )}
            </div>
          )}

          {v.assigned_driver && (
            <div className="mt-2 text-[11px] text-slate-500 flex items-center gap-1 truncate">
              <Users className="h-3 w-3 shrink-0" />
              <span className="truncate">Driver: <strong className="text-slate-700">{v.assigned_driver.full_name}</strong></span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KebabMenu({ children, estimatedHeight = 300 }: {
  children: (close: () => void) => React.ReactNode;
  estimatedHeight?: number;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top?: number; bottom?: number; right: number; maxHeight: number } | null>(null);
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

    if (flipUp) {
      setCoords({ bottom: vh - rect.top + gap, right, maxHeight: Math.max(140, Math.min(spaceAbove, estimatedHeight)) });
    } else {
      setCoords({ top: rect.bottom + gap, right, maxHeight: Math.max(140, Math.min(spaceBelow, estimatedHeight)) });
    }
  }, [estimatedHeight]);

  const toggle = () => {
    if (open) { setOpen(false); return; }
    computePosition();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const h = () => computePosition();
    window.addEventListener('scroll', h, true);
    window.addEventListener('resize', h);
    const c = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          btnRef.current && !btnRef.current.contains(e.target as Node)) close();
    };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', c);
    document.addEventListener('keydown', k);
    return () => {
      window.removeEventListener('scroll', h, true);
      window.removeEventListener('resize', h);
      document.removeEventListener('mousedown', c);
      document.removeEventListener('keydown', k);
    };
  }, [open, computePosition, close]);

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
          className="fixed z-[100] w-56 overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200 py-1.5"
          style={{ top: coords.top, bottom: coords.bottom, right: coords.right, maxHeight: coords.maxHeight }}>
          {children(close)}
        </div>
      )}
    </>
  );
}

function MenuItem({ icon: Icon, label, onClick, tone = 'default' }: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  tone?: 'default' | 'danger' | 'success';
}) {
  const tones: Record<string, string> = {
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