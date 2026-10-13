'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Wallet, Plus, Search, Filter, X, Loader2, RefreshCw, Pencil, Trash2,
  Calendar, Users, Building2, DollarSign, TrendingUp, TrendingDown,
  AlertTriangle, Clock, CheckCircle2, XCircle, Eye, MoreVertical,
  ClipboardList, FileText, ChevronRight, ArrowUpRight, ArrowDownRight,
  HelpCircle, Receipt, Hammer, User as UserIcon, BookOpen, Printer,
  ArrowRight, Layers,
} from 'lucide-react';
import { api, getErr } from '@/lib/api';
import { fmtMoney, fmtNum, fmtDate, titleCase } from '@/lib/dates';
import { getUser, User } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { ResponsiveTabs } from '@/components/ResponsiveTabs';
import { toast } from 'sonner';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
type AnyObj = Record<string, any>;
type TabKey = 'overview' | 'projects' | 'contractors' | 'entries' | 'payments';

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: 'overview',    label: 'Overview',     icon: TrendingUp },
  { key: 'projects',    label: 'Projects',     icon: Building2 },
  { key: 'contractors', label: 'Contractors',  icon: Users },
  { key: 'entries',     label: 'Work Entries', icon: Hammer },
  { key: 'payments',    label: 'Payments',     icon: Wallet },
];

const PROJECT_STATUS_STYLES: Record<string, string> = {
  planning:    'bg-slate-100 text-slate-700 ring-slate-200',
  in_progress: 'bg-sky-50 text-sky-700 ring-sky-200',
  on_hold:     'bg-amber-50 text-amber-700 ring-amber-200',
  completed:   'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled:   'bg-rose-50 text-rose-700 ring-rose-200',
};

const ENTRY_STATUS_STYLES: Record<string, string> = {
  pending:     'bg-amber-50 text-amber-700 ring-amber-200',
  in_progress: 'bg-sky-50 text-sky-700 ring-sky-200',
  completed:   'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

const todayISO = () => new Date().toISOString().slice(0, 10);

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function LedgerPage() {
  const [me, setMe] = useState<User | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');

  /* Data */
  const [stats, setStats]             = useState<AnyObj | null>(null);
  const [projects, setProjects]       = useState<AnyObj[]>([]);
  const [contractors, setContractors] = useState<AnyObj[]>([]);
  const [entries, setEntries]         = useState<AnyObj[]>([]);
  const [payments, setPayments]       = useState<AnyObj[]>([]);
  const [outlets, setOutlets]         = useState<AnyObj[]>([]);

  const [loading, setLoading]         = useState(false);
  const [refreshing, setRefreshing]   = useState(false);

  /* Filters */
  const [search, setSearch]                     = useState('');
  const [projectFilter, setProjectFilter]       = useState<number | 'all'>('all');
  const [contractorFilter, setContractorFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter]         = useState<string>('all');
  const [fromDate, setFromDate]                 = useState('');
  const [toDate, setToDate]                     = useState('');
  const [showFilters, setShowFilters]           = useState(false);

  /* Modals */
  const [editingProject, setEditingProject]           = useState<AnyObj | null>(null);
  const [editingContractor, setEditingContractor]     = useState<AnyObj | null>(null);
  const [editingEntry, setEditingEntry]               = useState<AnyObj | null>(null);
  const [editingPayment, setEditingPayment]           = useState<AnyObj | null>(null);
  const [viewingStatement, setViewingStatement]       = useState<AnyObj | null>(null);
  const [viewingProject, setViewingProject]           = useState<AnyObj | null>(null);
  const [confirm, setConfirm]                         = useState<AnyObj | null>(null);
  const [confirmBusy, setConfirmBusy]                 = useState(false);

  const canManage = me && ['admin', 'coo', 'manager'].includes(me.role);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);
  }, []);

  useEffect(() => {
    api.get('/outlets').then((r) => {
      const raw = Array.isArray(r.data) ? r.data : (r.data?.data ?? []);
      setOutlets(raw);
    }).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    try {
      const params: any = {};
      if (projectFilter !== 'all')    params.project_id = projectFilter;
      if (contractorFilter !== 'all') params.contractor_id = contractorFilter;
      if (fromDate) params.from = fromDate;
      if (toDate)   params.to = toDate;

      const [statsR, projR, conR, entR, payR] = await Promise.all([
        api.get('/ledger/stats').catch(() => ({ data: null })),
        api.get('/ledger/projects').catch(() => ({ data: [] })),
        api.get('/ledger/contractors').catch(() => ({ data: [] })),
        api.get('/ledger/work-entries', { params }).catch(() => ({ data: [] })),
        api.get('/ledger/payments', { params }).catch(() => ({ data: [] })),
      ]);

      const arr = (r: any) => Array.isArray(r?.data) ? r.data : (r?.data?.data ?? []);
      setStats(statsR.data);
      setProjects(arr(projR));
      setContractors(arr(conR));
      setEntries(arr(entR));
      setPayments(arr(payR));
    } catch {
      toast.error('Failed to load ledger data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [me, projectFilter, contractorFilter, fromDate, toDate]);

  useEffect(() => { if (me) load(); }, [me, load]);

  const refresh = () => { setRefreshing(true); load(); };

  /* ══════════════════════════════════════════════════════════════════
     DERIVED
     ══════════════════════════════════════════════════════════════════ */
  const filteredProjects = useMemo(() => {
    let r = [...projects];
    const q = search.trim().toLowerCase();
    if (q) r = r.filter((p) =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q)
    );
    if (statusFilter !== 'all') r = r.filter((p) => p.status === statusFilter);
    return r;
  }, [projects, search, statusFilter]);

  const filteredContractors = useMemo(() => {
    let r = [...contractors];
    const q = search.trim().toLowerCase();
    if (q) r = r.filter((c) =>
      (c.name || '').toLowerCase().includes(q) ||
      (c.specialty || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
    );
    return r;
  }, [contractors, search]);

  const filteredEntries = useMemo(() => {
    let r = [...entries];
    const q = search.trim().toLowerCase();
    if (q) r = r.filter((e) =>
      (e.description || '').toLowerCase().includes(q) ||
      (e.contractor?.name || '').toLowerCase().includes(q) ||
      (e.project?.name || '').toLowerCase().includes(q)
    );
    if (statusFilter !== 'all') r = r.filter((e) => e.status === statusFilter);
    return r;
  }, [entries, search, statusFilter]);

  const filteredPayments = useMemo(() => {
    let r = [...payments];
    const q = search.trim().toLowerCase();
    if (q) r = r.filter((p) =>
      (p.contractor?.name || '').toLowerCase().includes(q) ||
      (p.project?.name || '').toLowerCase().includes(q) ||
      (p.reference || '').toLowerCase().includes(q)
    );
    return r;
  }, [payments, search]);

  const topDebtors = useMemo(() =>
    [...contractors]
      .filter((c) => Number(c.balance) > 0.01)
      .sort((a, b) => Number(b.balance) - Number(a.balance))
      .slice(0, 6),
  [contractors]);

  const filteredPaymentsTotal = useMemo(
    () => filteredPayments.reduce((s, p) => s + Number(p.amount ?? 0), 0),
    [filteredPayments]
  );

  /* ══════════════════════════════════════════════════════════════════
     CONFIRM
     ══════════════════════════════════════════════════════════════════ */
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try { await confirm.onConfirm(); setConfirm(null); } finally { setConfirmBusy(false); }
  };

  /* ══════════════════════════════════════════════════════════════════
     PROJECT ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const openNewProject = () => {
    setEditingProject({
      id: null,
      name: '', description: '', type: 'building', status: 'planning',
      budget: 0,
      start_date: todayISO(),
      expected_end_date: '', actual_end_date: '',
      outlet_id: '', notes: '',
    });
  };

  const openEditProject = (p: AnyObj) => {
    setEditingProject({
      id: p.id,
      name: p.name, description: p.description || '', type: p.type, status: p.status,
      budget: p.budget,
      start_date: p.start_date || '',
      expected_end_date: p.expected_end_date || '',
      actual_end_date: p.actual_end_date || '',
      outlet_id: p.outlet?.id || '', notes: p.notes || '',
    });
  };

  const saveProject = async () => {
    if (!editingProject) return;
    if (!editingProject.name?.trim()) return toast.error('Project name is required');
    setLoading(true);
    try {
      const payload = {
        name: editingProject.name.trim(),
        description: editingProject.description?.trim() || null,
        type: editingProject.type,
        status: editingProject.status,
        budget: Number(editingProject.budget) || 0,
        start_date: editingProject.start_date || null,
        expected_end_date: editingProject.expected_end_date || null,
        actual_end_date: editingProject.actual_end_date || null,
        outlet_id: editingProject.outlet_id || null,
        notes: editingProject.notes?.trim() || null,
      };
      if (editingProject.id) {
        await api.patch(`/ledger/projects/${editingProject.id}`, payload);
        toast.success('Project updated');
      } else {
        await api.post('/ledger/projects', payload);
        toast.success('Project created');
      }
      setEditingProject(null);
      await load();
    } catch (e) { toast.error(getErr(e)); }
    finally { setLoading(false); }
  };

  const requestDeleteProject = (p: AnyObj) =>
    setConfirm({
      title: `Delete project "${p.name}"?`,
      message: p.entries_count > 0 || p.payments_count > 0
        ? 'This project has work entries or payments and cannot be deleted. Mark it cancelled instead.'
        : 'This cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/ledger/projects/${p.id}`);
          toast.success('Project deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     CONTRACTOR ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const openNewContractor = () => {
    setEditingContractor({
      id: null, name: '', phone: '', email: '', specialty: '', notes: '', is_active: true,
    });
  };

  const openEditContractor = (c: AnyObj) => {
    setEditingContractor({
      id: c.id,
      name: c.name, phone: c.phone || '', email: c.email || '',
      specialty: c.specialty || '', notes: c.notes || '',
      is_active: c.is_active,
    });
  };

  const saveContractor = async () => {
    if (!editingContractor) return;
    if (!editingContractor.name?.trim()) return toast.error('Name is required');
    setLoading(true);
    try {
      const payload = {
        name: editingContractor.name.trim(),
        phone: editingContractor.phone?.trim() || null,
        email: editingContractor.email?.trim() || null,
        specialty: editingContractor.specialty?.trim() || null,
        notes: editingContractor.notes?.trim() || null,
        is_active: !!editingContractor.is_active,
      };
      if (editingContractor.id) {
        await api.patch(`/ledger/contractors/${editingContractor.id}`, payload);
        toast.success('Contractor updated');
      } else {
        await api.post('/ledger/contractors', payload);
        toast.success('Contractor added');
      }
      setEditingContractor(null);
      await load();
    } catch (e) { toast.error(getErr(e)); }
    finally { setLoading(false); }
  };

  const requestDeleteContractor = (c: AnyObj) =>
    setConfirm({
      title: `Delete ${c.name}?`,
      message: c.entries_count > 0 || c.payments_count > 0
        ? 'This contractor has work entries or payments and cannot be deleted. Mark them inactive instead.'
        : 'This cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/ledger/contractors/${c.id}`);
          toast.success('Contractor deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const openStatement = async (c: AnyObj) => {
    setLoading(true);
    try {
      const params: any = {};
      if (fromDate) params.from = fromDate;
      if (toDate)   params.to = toDate;
      if (projectFilter !== 'all') params.project_id = projectFilter;
      const { data } = await api.get(`/ledger/contractors/${c.id}/statement`, { params });
      setViewingStatement(data);
    } catch (e) { toast.error(getErr(e)); }
    finally { setLoading(false); }
  };

  /* ══════════════════════════════════════════════════════════════════
     WORK ENTRY ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const openNewEntry = () => {
    setEditingEntry({
      id: null,
      project_id: projects[0]?.id || '',
      contractor_id: contractors[0]?.id || '',
      description: '',
      amount: '',
      entry_date: todayISO(),
      status: 'completed',
      notes: '',
    });
  };

  const openEditEntry = (e: AnyObj) => {
    setEditingEntry({
      id: e.id,
      project_id: e.project?.id || '',
      contractor_id: e.contractor?.id || '',
      description: e.description,
      amount: e.amount,
      entry_date: e.entry_date,
      status: e.status,
      notes: e.notes || '',
    });
  };

  const saveEntry = async () => {
    if (!editingEntry) return;
    if (!editingEntry.project_id) return toast.error('Select a project');
    if (!editingEntry.contractor_id) return toast.error('Select a contractor');
    if (!editingEntry.description?.trim()) return toast.error('Description is required');
    if (!editingEntry.amount || Number(editingEntry.amount) <= 0) return toast.error('Amount must be positive');

    setLoading(true);
    try {
      const payload = {
        project_id: Number(editingEntry.project_id),
        contractor_id: Number(editingEntry.contractor_id),
        description: editingEntry.description.trim(),
        amount: Number(editingEntry.amount),
        entry_date: editingEntry.entry_date,
        status: editingEntry.status,
        notes: editingEntry.notes?.trim() || null,
      };
      if (editingEntry.id) {
        await api.patch(`/ledger/work-entries/${editingEntry.id}`, payload);
        toast.success('Work entry updated');
      } else {
        await api.post('/ledger/work-entries', payload);
        toast.success('Work entry recorded');
      }
      setEditingEntry(null);
      await load();
    } catch (e) { toast.error(getErr(e)); }
    finally { setLoading(false); }
  };

  const requestDeleteEntry = (e: AnyObj) =>
    setConfirm({
      title: 'Delete this work entry?',
      message: `${fmtMoney(e.amount)} — ${e.description}`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/ledger/work-entries/${e.id}`);
          toast.success('Work entry deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     PAYMENT ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const openNewPayment = (contractorId?: number, projectId?: number) => {
    setEditingPayment({
      id: null,
      project_id: projectId ?? projects[0]?.id ?? '',
      contractor_id: contractorId ?? contractors[0]?.id ?? '',
      amount: '',
      payment_date: todayISO(),
      payment_method: 'cash',
      reference: '',
      notes: '',
    });
  };

  const openEditPayment = (p: AnyObj) => {
    setEditingPayment({
      id: p.id,
      project_id: p.project?.id || '',
      contractor_id: p.contractor?.id || '',
      amount: p.amount,
      payment_date: p.payment_date,
      payment_method: p.payment_method,
      reference: p.reference || '',
      notes: p.notes || '',
    });
  };

  const savePayment = async () => {
    if (!editingPayment) return;
    if (!editingPayment.project_id) return toast.error('Select a project');
    if (!editingPayment.contractor_id) return toast.error('Select a contractor');
    if (!editingPayment.amount || Number(editingPayment.amount) <= 0) return toast.error('Amount must be positive');

    setLoading(true);
    try {
      const payload = {
        project_id: Number(editingPayment.project_id),
        contractor_id: Number(editingPayment.contractor_id),
        amount: Number(editingPayment.amount),
        payment_date: editingPayment.payment_date,
        payment_method: editingPayment.payment_method,
        reference: editingPayment.reference?.trim() || null,
        notes: editingPayment.notes?.trim() || null,
      };
      if (editingPayment.id) {
        await api.patch(`/ledger/payments/${editingPayment.id}`, payload);
        toast.success('Payment updated');
      } else {
        await api.post('/ledger/payments', payload);
        toast.success('Payment recorded');
      }
      setEditingPayment(null);
      await load();
    } catch (e) { toast.error(getErr(e)); }
    finally { setLoading(false); }
  };

  const requestDeletePayment = (p: AnyObj) =>
    setConfirm({
      title: 'Delete this payment?',
      message: `${fmtMoney(p.amount)} paid to ${p.contractor?.name || '—'}. This will increase their outstanding balance.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/ledger/payments/${p.id}`);
          toast.success('Payment deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     ROLE GUARD
     ══════════════════════════════════════════════════════════════════ */
  if (me && !canManage) {
    return (
      <div className="card py-16 text-center">
        <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto mb-3" />
        <div className="text-sm font-bold text-slate-800">Restricted</div>
        <p className="text-[12px] text-slate-500 mt-1 max-w-sm mx-auto">
          The project ledger is only available to managers, the COO, and admins.
        </p>
        <Link href="/dashboard" className="btn-primary mt-4 inline-flex">Back to Dashboard</Link>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up space-y-6">

      <PageHeader
        title="Project Ledger"
        subtitle="Track projects, contractors, work done and payments — full debit/credit history"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={refresh} disabled={refreshing} className="btn-outline">
              {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </button>
            <button onClick={openNewContractor} className="btn-outline">
              <Users className="h-4 w-4" /> New Contractor
            </button>
            <button onClick={() => openNewPayment()} className="btn-outline" disabled={!projects.length || !contractors.length}>
              <Wallet className="h-4 w-4" /> Record Payment
            </button>
            <button onClick={openNewEntry} className="btn-accent" disabled={!projects.length || !contractors.length}>
              <Hammer className="h-4 w-4" /> Log Work
            </button>
          </div>
        }
      />

      {/* STATS STRIP */}
      {stats && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Work Committed"
            value={fmtMoney(stats.financials?.work_total ?? 0)}
            sub={`Across ${stats.entries?.total ?? 0} work entries`}
            icon={Hammer}
            tone="sky"
          />
          <StatCard
            label="Total Paid Out"
            value={fmtMoney(stats.financials?.paid_total ?? 0)}
            sub={`Budget total ${fmtMoney(stats.projects?.budget ?? 0)}`}
            icon={TrendingUp}
            tone="emerald"
          />
          <StatCard
            label="Outstanding"
            value={fmtMoney(stats.contractors?.total_owed ?? 0)}
            sub={`Owed to ${stats.contractors?.with_balance ?? 0} contractor${(stats.contractors?.with_balance ?? 0) === 1 ? '' : 's'}`}
            icon={AlertTriangle}
            tone={(stats.contractors?.total_owed ?? 0) > 0 ? 'amber' : 'emerald'}
          />
          <StatCard
            label="Active Projects"
            value={fmtNum(stats.projects?.active ?? 0)}
            sub={`${stats.projects?.completed ?? 0} completed · ${stats.projects?.on_hold ?? 0} on hold`}
            icon={Building2}
            tone="sky"
          />
        </div>
      )}

      {/* TABS — responsive */}
      <ResponsiveTabs
        tabs={TABS}
        active={tab}
        onChange={(k) => { setTab(k); setStatusFilter('all'); }}
      />

      {/* FILTER BAR */}
      <div className="card !p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              className="input pl-10 pr-10"
              placeholder="Search by name, description, reference…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100">
                <X className="h-3.5 w-3.5 text-slate-500" />
              </button>
            )}
          </div>
          <button onClick={() => setShowFilters((v) => !v)}
            className={`btn-outline ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}>
            <Filter className="h-4 w-4" /> Filters
            {(projectFilter !== 'all' || contractorFilter !== 'all' || statusFilter !== 'all' || fromDate || toDate) && (
              <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />
            )}
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 pt-3 border-t border-slate-100 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="label">Project</label>
              <select className="input" value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
                <option value="all">All projects</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Contractor</label>
              <select className="input" value={contractorFilter}
                onChange={(e) => setContractorFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
                <option value="all">All contractors</option>
                {contractors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Date range</label>
              <div className="flex items-center gap-2">
                <input type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                <span className="text-slate-400 text-xs">→</span>
                <input type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
              </div>
            </div>
            {(projectFilter !== 'all' || contractorFilter !== 'all' || fromDate || toDate) && (
              <div className="flex items-end">
                <button
                  onClick={() => { setProjectFilter('all'); setContractorFilter('all'); setFromDate(''); setToDate(''); }}
                  className="btn-outline btn-sm">
                  <X className="h-3.5 w-3.5" /> Clear filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         TAB: OVERVIEW
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Commitments vs payments */}
            <div className="card !p-5">
              <SectionTitle icon={TrendingUp} title="Work vs Payments" tone="sky" />
              <div className="mt-4">
                <StackedBar
                  segments={[
                    { label: 'Paid',        value: stats?.financials?.paid_total ?? 0, color: 'from-emerald-500 to-emerald-400' },
                    { label: 'Outstanding', value: Math.max(0, stats?.contractors?.total_owed ?? 0), color: 'from-amber-500 to-amber-400' },
                  ]}
                  total={(stats?.financials?.paid_total ?? 0) + Math.max(0, stats?.contractors?.total_owed ?? 0)}
                  formatter={fmtMoney}
                />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <MiniStat label="Committed"   value={fmtMoney(stats?.financials?.work_total ?? 0)}  tone="slate" />
                <MiniStat label="Paid"        value={fmtMoney(stats?.financials?.paid_total ?? 0)}  tone="emerald" />
                <MiniStat label="Outstanding" value={fmtMoney(stats?.contractors?.total_owed ?? 0)} tone="amber" />
              </div>
            </div>

            {/* Budget usage */}
            <div className="card !p-5">
              <SectionTitle icon={DollarSign} title="Budget Usage" tone="emerald" />
              <div className="mt-4 flex items-center gap-4">
                <div className="text-3xl font-extrabold text-slate-900 tabular-nums">
                  {stats?.financials?.budget_used ?? 0}%
                </div>
                <div className="flex-1">
                  <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        (stats?.financials?.budget_used ?? 0) >= 90
                          ? 'bg-gradient-to-r from-amber-500 to-red-500'
                          : 'bg-gradient-to-r from-sky-500 to-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, stats?.financials?.budget_used ?? 0)}%` }}
                    />
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500">
                    {fmtMoney(stats?.financials?.work_total ?? 0)} committed of {fmtMoney(stats?.financials?.budget_total ?? 0)} budgeted
                  </div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <MiniStat label="Budget"    value={fmtMoney(stats?.financials?.budget_total ?? 0)} tone="slate" />
                <MiniStat label="Committed" value={fmtMoney(stats?.financials?.work_total ?? 0)}  tone="sky" />
                <MiniStat
                  label="Remaining"
                  value={fmtMoney(Math.max(0, (stats?.financials?.budget_total ?? 0) - (stats?.financials?.work_total ?? 0)))}
                  tone={((stats?.financials?.budget_total ?? 0) - (stats?.financials?.work_total ?? 0)) >= 0 ? 'emerald' : 'rose'}
                />
              </div>
            </div>
          </div>

          {/* Top debtors */}
          <div className="card !p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="grid h-7 w-7 place-items-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-100">
                  <AlertTriangle className="h-3.5 w-3.5" />
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Top Outstanding Balances
                </div>
              </div>
              <button
                onClick={() => setTab('contractors')}
                className="text-[11px] text-sky-600 font-semibold hover:text-sky-700 inline-flex items-center gap-1"
              >
                View all <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            {topDebtors.length === 0 ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                <div className="text-[12px] font-semibold text-slate-700">All settled</div>
                <div className="text-[11px] text-slate-500 mt-0.5">No outstanding balances</div>
              </div>
            ) : (
              <div className="space-y-2">
                {topDebtors.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => openStatement(c)}
                    className="w-full flex items-center gap-3 rounded-xl border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition px-3 py-2.5 text-left"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[13px]">
                      {c.name?.charAt(0).toUpperCase() || '?'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 truncate">{c.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {c.specialty || '—'} · {c.projects_count} project{c.projects_count === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[13px] font-bold text-amber-700 tabular-nums">{fmtMoney(c.balance)}</div>
                      <div className="text-[10px] text-slate-500">
                        of {fmtMoney(c.work_total)} · paid {fmtMoney(c.paid_total)}
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recent activity */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card !p-5">
              <SectionTitle icon={Hammer} title="Recent Work Entries" tone="sky"
                action={{ label: 'View all', onClick: () => setTab('entries') }} />
              <div className="mt-4 space-y-2">
                {entries.slice(0, 5).map((e) => (
                  <div key={e.id} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 transition">
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                      <Hammer className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 truncate">{e.description}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {e.contractor?.name} · {e.project?.name}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[12px] font-bold text-slate-800 tabular-nums">{fmtMoney(e.amount)}</div>
                      <div className="text-[10px] text-slate-500">{fmtDate(e.entry_date)}</div>
                    </div>
                  </div>
                ))}
                {entries.length === 0 && <EmptyMini message="No work entries yet" />}
              </div>
            </div>

            <div className="card !p-5">
              <SectionTitle icon={Wallet} title="Recent Payments" tone="emerald"
                action={{ label: 'View all', onClick: () => setTab('payments') }} />
              <div className="mt-4 space-y-2">
                {payments.slice(0, 5).map((p) => (
                  <div key={p.id} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 transition">
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 truncate">
                        Paid {p.contractor?.name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {p.project?.name} · {p.method_label}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[12px] font-bold text-emerald-700 tabular-nums">{fmtMoney(p.amount)}</div>
                      <div className="text-[10px] text-slate-500">{fmtDate(p.payment_date)}</div>
                    </div>
                  </div>
                ))}
                {payments.length === 0 && <EmptyMini message="No payments yet" />}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: PROJECTS
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'projects' && (
        <>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="text-[12px] text-slate-600">
              {filteredProjects.length} project{filteredProjects.length === 1 ? '' : 's'}
            </div>
            <button onClick={openNewProject} className="btn-accent">
              <Plus className="h-4 w-4" /> New Project
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {filteredProjects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                money={fmtMoney}
                onView={() => setViewingProject(p)}
                onEdit={() => openEditProject(p)}
                onDelete={() => requestDeleteProject(p)}
                onLogWork={() => setEditingEntry({
                  id: null,
                  project_id: p.id,
                  contractor_id: contractors[0]?.id || '',
                  description: '', amount: '',
                  entry_date: todayISO(),
                  status: 'completed', notes: '',
                })}
                onPay={() => setEditingPayment({
                  id: null,
                  project_id: p.id,
                  contractor_id: contractors[0]?.id || '',
                  amount: '',
                  payment_date: todayISO(),
                  payment_method: 'cash',
                  reference: '', notes: '',
                })}
              />
            ))}
            {!filteredProjects.length && !loading && (
              <div className="lg:col-span-2 card py-14 text-center">
                <Building2 className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <div className="text-[13px] font-semibold text-slate-600">No projects yet</div>
                <button onClick={openNewProject} className="btn-primary mt-4 inline-flex">
                  <Plus className="h-4 w-4" /> Create first project
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: CONTRACTORS
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'contractors' && (
        <>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="text-[12px] text-slate-600">
              {filteredContractors.length} contractor{filteredContractors.length === 1 ? '' : 's'}
            </div>
            <button onClick={openNewContractor} className="btn-accent">
              <Plus className="h-4 w-4" /> New Contractor
            </button>
          </div>

          <div className="card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Contractor</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5 hidden md:table-cell">Specialty</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Work Total</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Paid</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Balance</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContractors.map((c) => {
                    const hasBalance = Number(c.balance) > 0.01;
                    const overpaid = Number(c.balance) < -0.01;
                    return (
                      <tr key={c.id}
                        className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 cursor-pointer"
                        onClick={() => openStatement(c)}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-8 w-8 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[12px]">
                              {c.name?.charAt(0).toUpperCase() || '?'}
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-slate-800 truncate">{c.name}</div>
                              {c.phone && <div className="text-[10px] text-slate-500 truncate">{c.phone}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 hidden md:table-cell truncate">
                          {c.specialty || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {fmtMoney(c.work_total)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold tabular-nums whitespace-nowrap">
                          {fmtMoney(c.paid_total)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                          hasBalance ? 'text-amber-700' : overpaid ? 'text-sky-700' : 'text-slate-400'
                        }`}>
                          {hasBalance ? fmtMoney(c.balance) : overpaid ? `${fmtMoney(Math.abs(c.balance))} over` : '✓ Settled'}
                        </td>
                        <td className="px-2 py-2.5 text-right" onClick={(ev) => ev.stopPropagation()}>
                          <KebabMenu>
                            {(close) => (
                              <>
                                <MenuItem icon={BookOpen} label="View ledger"
                                  onClick={() => { close(); openStatement(c); }} />
                                <MenuItem icon={Wallet} label="Record payment" tone="success"
                                  onClick={() => { close(); openNewPayment(c.id); }} />
                                <MenuItem icon={Hammer} label="Log work"
                                  onClick={() => { close(); setEditingEntry({
                                    id: null,
                                    project_id: projects[0]?.id || '',
                                    contractor_id: c.id,
                                    description: '', amount: '',
                                    entry_date: todayISO(),
                                    status: 'completed', notes: '',
                                  }); }} />
                                <MenuSeparator />
                                <MenuItem icon={Pencil} label="Edit"
                                  onClick={() => { close(); openEditContractor(c); }} />
                                <MenuItem icon={Trash2} label="Delete" tone="danger"
                                  onClick={() => { close(); requestDeleteContractor(c); }} />
                              </>
                            )}
                          </KebabMenu>
                        </td>
                      </tr>
                    );
                  })}
                  {!filteredContractors.length && !loading && (
                    <tr>
                      <td colSpan={6} className="py-14 text-center text-slate-400">
                        <Users className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        No contractors yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: WORK ENTRIES
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'entries' && (
        <>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="text-[12px] text-slate-600">
              {filteredEntries.length} entr{filteredEntries.length === 1 ? 'y' : 'ies'}
              {statusFilter !== 'all' && ` · filtered by ${titleCase(statusFilter)}`}
            </div>
            <button onClick={openNewEntry} className="btn-accent" disabled={!projects.length || !contractors.length}>
              <Plus className="h-4 w-4" /> Log Work
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['all', 'pending', 'in_progress', 'completed'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  statusFilter === s
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s === 'all' ? 'All' : titleCase(s)}
              </button>
            ))}
          </div>

          <div className="card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Date</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Description</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Project</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Contractor</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Amount</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((e) => (
                    <tr key={e.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{fmtDate(e.entry_date)}</td>
                      <td className="px-3 py-2.5 text-slate-800 font-semibold truncate max-w-[260px]">
                        {e.description}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 truncate max-w-[160px]">
                        {e.project?.name || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 truncate max-w-[160px]">
                        {e.contractor?.name || '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center rounded-full ring-1 font-bold uppercase tracking-wider px-2 py-0.5 text-[10px] ${ENTRY_STATUS_STYLES[e.status] ?? ENTRY_STATUS_STYLES.completed}`}>
                          {e.status_label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-800 tabular-nums whitespace-nowrap">
                        {fmtMoney(e.amount)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <KebabMenu>
                          {(close) => (
                            <>
                              <MenuItem icon={Pencil} label="Edit" onClick={() => { close(); openEditEntry(e); }} />
                              <MenuSeparator />
                              <MenuItem icon={Trash2} label="Delete" tone="danger"
                                onClick={() => { close(); requestDeleteEntry(e); }} />
                            </>
                          )}
                        </KebabMenu>
                      </td>
                    </tr>
                  ))}
                  {!filteredEntries.length && !loading && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <Hammer className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        No work entries found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         TAB: PAYMENTS
         ══════════════════════════════════════════════════════════════ */}
      {tab === 'payments' && (
        <>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="text-[12px] text-slate-600">
              {filteredPayments.length} payment{filteredPayments.length === 1 ? '' : 's'} ·{' '}
              <strong className="text-emerald-700">{fmtMoney(filteredPaymentsTotal)}</strong>{' '}
              total
            </div>
            <button onClick={() => openNewPayment()} className="btn-accent" disabled={!projects.length || !contractors.length}>
              <Plus className="h-4 w-4" /> Record Payment
            </button>
          </div>

          <div className="card overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">Date</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Contractor</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Project</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Method</th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5 hidden md:table-cell">Reference</th>
                    <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Amount</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{fmtDate(p.payment_date)}</td>
                      <td className="px-3 py-2.5 text-slate-800 font-semibold truncate max-w-[200px]">
                        {p.contractor?.name || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 truncate max-w-[180px]">
                        {p.project?.name || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {p.method_label}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 hidden md:table-cell font-mono text-[11px] truncate max-w-[120px]">
                        {p.reference || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                        {fmtMoney(p.amount)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <KebabMenu>
                          {(close) => (
                            <>
                              <MenuItem icon={Pencil} label="Edit" onClick={() => { close(); openEditPayment(p); }} />
                              <MenuSeparator />
                              <MenuItem icon={Trash2} label="Delete" tone="danger"
                                onClick={() => { close(); requestDeletePayment(p); }} />
                            </>
                          )}
                        </KebabMenu>
                      </td>
                    </tr>
                  ))}
                  {!filteredPayments.length && !loading && (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <Wallet className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                        No payments recorded
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
         PROJECT MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingProject}
        onClose={() => setEditingProject(null)}
        title={editingProject?.id ? 'Edit Project' : 'New Project'}
        maxWidth="max-w-2xl"
      >
        {editingProject && (
          <div className="space-y-4">
            <div>
              <label className="label">Project Name <span className="text-red-500">*</span></label>
              <input className="input" placeholder="e.g. Kitchen renovation"
                value={editingProject.name}
                onChange={(e) => setEditingProject({ ...editingProject, name: e.target.value })} />
            </div>

            <div>
              <label className="label">Description</label>
              <textarea className="input" rows={2}
                value={editingProject.description}
                onChange={(e) => setEditingProject({ ...editingProject, description: e.target.value })} />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="label">Type</label>
                <select className="input" value={editingProject.type}
                  onChange={(e) => setEditingProject({ ...editingProject, type: e.target.value })}>
                  {stats?.meta?.project_types?.map((t: any) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={editingProject.status}
                  onChange={(e) => setEditingProject({ ...editingProject, status: e.target.value })}>
                  {stats?.meta?.project_statuses?.map((s: any) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Budget (MWK)</label>
                <input type="number" min={0} className="input"
                  value={editingProject.budget}
                  onChange={(e) => setEditingProject({ ...editingProject, budget: Number(e.target.value) || 0 })} />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="label">Start Date</label>
                <input type="date" className="input"
                  value={editingProject.start_date}
                  onChange={(e) => setEditingProject({ ...editingProject, start_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Expected End</label>
                <input type="date" className="input"
                  value={editingProject.expected_end_date}
                  onChange={(e) => setEditingProject({ ...editingProject, expected_end_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Actual End</label>
                <input type="date" className="input"
                  value={editingProject.actual_end_date}
                  onChange={(e) => setEditingProject({ ...editingProject, actual_end_date: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="label">Outlet (optional)</label>
              <select className="input" value={editingProject.outlet_id}
                onChange={(e) => setEditingProject({ ...editingProject, outlet_id: e.target.value })}>
                <option value="">— None —</option>
                {outlets.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>

            <div>
              <label className="label">Notes</label>
              <textarea className="input" rows={2}
                value={editingProject.notes}
                onChange={(e) => setEditingProject({ ...editingProject, notes: e.target.value })} />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingProject(null)} className="btn-outline">Cancel</button>
              <button onClick={saveProject} disabled={loading} className="btn-primary">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingProject.id ? 'Save Changes' : 'Create Project'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CONTRACTOR MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingContractor}
        onClose={() => setEditingContractor(null)}
        title={editingContractor?.id ? 'Edit Contractor' : 'New Contractor'}
        maxWidth="max-w-lg"
      >
        {editingContractor && (
          <div className="space-y-4">
            <div>
              <label className="label">Name <span className="text-red-500">*</span></label>
              <input className="input" placeholder="Full name"
                value={editingContractor.name}
                onChange={(e) => setEditingContractor({ ...editingContractor, name: e.target.value })} />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Phone</label>
                <input className="input" value={editingContractor.phone}
                  onChange={(e) => setEditingContractor({ ...editingContractor, phone: e.target.value })} />
              </div>
              <div>
                <label className="label">Email</label>
                <input type="email" className="input" value={editingContractor.email}
                  onChange={(e) => setEditingContractor({ ...editingContractor, email: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="label">Specialty</label>
              <input className="input" placeholder="e.g. Mason, Plumber, Electrician"
                value={editingContractor.specialty}
                onChange={(e) => setEditingContractor({ ...editingContractor, specialty: e.target.value })} />
            </div>

            <div>
              <label className="label">Notes</label>
              <textarea className="input" rows={2}
                value={editingContractor.notes}
                onChange={(e) => setEditingContractor({ ...editingContractor, notes: e.target.value })} />
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox"
                checked={!!editingContractor.is_active}
                onChange={(e) => setEditingContractor({ ...editingContractor, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300" />
              <span className="text-[12px] font-semibold text-slate-700">Active</span>
            </label>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingContractor(null)} className="btn-outline">Cancel</button>
              <button onClick={saveContractor} disabled={loading} className="btn-primary">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingContractor.id ? 'Save' : 'Add Contractor'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         WORK ENTRY MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingEntry}
        onClose={() => setEditingEntry(null)}
        title={editingEntry?.id ? 'Edit Work Entry' : 'Log Work'}
        maxWidth="max-w-lg"
      >
        {editingEntry && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Project <span className="text-red-500">*</span></label>
                <select className="input" value={editingEntry.project_id}
                  onChange={(e) => setEditingEntry({ ...editingEntry, project_id: e.target.value })}>
                  <option value="">— Select —</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Contractor <span className="text-red-500">*</span></label>
                <select className="input" value={editingEntry.contractor_id}
                  onChange={(e) => setEditingEntry({ ...editingEntry, contractor_id: e.target.value })}>
                  <option value="">— Select —</option>
                  {contractors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="label">Description of work <span className="text-red-500">*</span></label>
              <input className="input" placeholder="e.g. Plastering of kitchen walls"
                value={editingEntry.description}
                onChange={(e) => setEditingEntry({ ...editingEntry, description: e.target.value })} />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="label">Amount (MWK) <span className="text-red-500">*</span></label>
                <input type="number" min={0} className="input"
                  value={editingEntry.amount}
                  onChange={(e) => setEditingEntry({ ...editingEntry, amount: e.target.value })} />
              </div>
              <div>
                <label className="label">Date</label>
                <input type="date" className="input"
                  value={editingEntry.entry_date}
                  onChange={(e) => setEditingEntry({ ...editingEntry, entry_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={editingEntry.status}
                  onChange={(e) => setEditingEntry({ ...editingEntry, status: e.target.value })}>
                  {stats?.meta?.entry_statuses?.map((s: any) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="label">Notes</label>
              <textarea className="input" rows={2}
                value={editingEntry.notes}
                onChange={(e) => setEditingEntry({ ...editingEntry, notes: e.target.value })} />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingEntry(null)} className="btn-outline">Cancel</button>
              <button onClick={saveEntry} disabled={loading} className="btn-primary">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingEntry.id ? 'Save' : 'Log Work'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         PAYMENT MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editingPayment}
        onClose={() => setEditingPayment(null)}
        title={editingPayment?.id ? 'Edit Payment' : 'Record Payment'}
        maxWidth="max-w-lg"
      >
        {editingPayment && (() => {
          const cid = Number(editingPayment.contractor_id);
          const pid = Number(editingPayment.project_id);
          let projectBalance: number | null = null;
          if (cid && pid) {
            const workInProject = entries
              .filter((e) => e.contractor?.id === cid && e.project?.id === pid)
              .reduce((s, e) => s + Number(e.amount), 0);
            const paidInProject = payments
              .filter((p) => p.contractor?.id === cid && p.project?.id === pid)
              .reduce((s, p) => s + Number(p.amount), 0);
            projectBalance = workInProject - paidInProject;
          }
          return (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Contractor <span className="text-red-500">*</span></label>
                  <select className="input" value={editingPayment.contractor_id}
                    onChange={(e) => setEditingPayment({ ...editingPayment, contractor_id: e.target.value })}>
                    <option value="">— Select —</option>
                    {contractors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Project <span className="text-red-500">*</span></label>
                  <select className="input" value={editingPayment.project_id}
                    onChange={(e) => setEditingPayment({ ...editingPayment, project_id: e.target.value })}>
                    <option value="">— Select —</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </div>

              {projectBalance !== null && projectBalance !== 0 && (
                <div className={`rounded-xl px-3 py-2.5 ring-1 flex items-center gap-2 ${
                  projectBalance > 0.01
                    ? 'bg-amber-50 ring-amber-100 text-amber-800'
                    : 'bg-sky-50 ring-sky-100 text-sky-800'
                }`}>
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="text-[11px]">
                    {projectBalance > 0
                      ? <>Outstanding for this contractor on this project: <strong>{fmtMoney(projectBalance)}</strong></>
                      : <>Overpaid by <strong>{fmtMoney(Math.abs(projectBalance))}</strong> on this project</>
                    }
                  </span>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="label">Amount (MWK) <span className="text-red-500">*</span></label>
                  <input type="number" min={0} className="input"
                    value={editingPayment.amount}
                    onChange={(e) => setEditingPayment({ ...editingPayment, amount: e.target.value })} />
                </div>
                <div>
                  <label className="label">Date</label>
                  <input type="date" className="input"
                    value={editingPayment.payment_date}
                    onChange={(e) => setEditingPayment({ ...editingPayment, payment_date: e.target.value })} />
                </div>
                <div>
                  <label className="label">Method</label>
                  <select className="input" value={editingPayment.payment_method}
                    onChange={(e) => setEditingPayment({ ...editingPayment, payment_method: e.target.value })}>
                    {stats?.meta?.payment_methods?.map((m: any) => (
                      <option key={m.key} value={m.key}>{m.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Reference (optional)</label>
                  <input className="input" placeholder="e.g. cheque #, transaction id"
                    value={editingPayment.reference}
                    onChange={(e) => setEditingPayment({ ...editingPayment, reference: e.target.value })} />
                </div>
                <div>
                  <label className="label">Notes</label>
                  <input className="input" value={editingPayment.notes}
                    onChange={(e) => setEditingPayment({ ...editingPayment, notes: e.target.value })} />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button onClick={() => setEditingPayment(null)} className="btn-outline">Cancel</button>
                <button onClick={savePayment} disabled={loading} className="btn-primary">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editingPayment.id ? 'Save' : 'Record Payment'}
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         STATEMENT MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!viewingStatement}
        onClose={() => setViewingStatement(null)}
        title={viewingStatement ? `Ledger · ${viewingStatement.contractor?.name}` : ''}
        maxWidth="max-w-4xl"
      >
        {viewingStatement && (
          <div className="space-y-4">
            {/* Header */}
            <div className="rounded-xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 border border-sky-100 p-4 flex flex-wrap items-start gap-4">
              <div className="h-12 w-12 shrink-0 grid place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-lg shadow-md shadow-sky-500/20">
                {viewingStatement.contractor?.name?.charAt(0).toUpperCase() || '?'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-bold text-slate-900">{viewingStatement.contractor?.name}</div>
                <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                  {viewingStatement.contractor?.specialty && <span>{viewingStatement.contractor.specialty}</span>}
                  {viewingStatement.contractor?.phone && <span>· {viewingStatement.contractor.phone}</span>}
                  {viewingStatement.contractor?.email && <span>· {viewingStatement.contractor.email}</span>}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Balance</div>
                <div className={`text-lg font-extrabold tabular-nums ${
                  viewingStatement.summary?.balance > 0.01 ? 'text-amber-700'
                  : viewingStatement.summary?.balance < -0.01 ? 'text-sky-700'
                  : 'text-emerald-700'
                }`}>
                  {fmtMoney(Math.abs(viewingStatement.summary?.balance ?? 0))}
                  {viewingStatement.summary?.balance < -0.01 && ' over'}
                </div>
              </div>
            </div>

            {/* Summary tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Work Total</div>
                <div className="text-[14px] font-bold text-slate-900 mt-1 tabular-nums">{fmtMoney(viewingStatement.summary?.work_total ?? 0)}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">{viewingStatement.summary?.entries_count ?? 0} entries</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-emerald-700 font-bold">Paid</div>
                <div className="text-[14px] font-bold text-emerald-700 mt-1 tabular-nums">{fmtMoney(viewingStatement.summary?.paid_total ?? 0)}</div>
                <div className="text-[10px] text-emerald-600 mt-0.5">{viewingStatement.summary?.payments_count ?? 0} payments</div>
              </div>
              <div className={`rounded-xl border p-3 text-center ${
                (viewingStatement.summary?.balance ?? 0) > 0.01 ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-slate-50/60'
              }`}>
                <div className={`text-[10px] uppercase tracking-wider font-bold ${
                  (viewingStatement.summary?.balance ?? 0) > 0.01 ? 'text-amber-700' : 'text-slate-500'
                }`}>Outstanding</div>
                <div className={`text-[14px] font-bold mt-1 tabular-nums ${
                  (viewingStatement.summary?.balance ?? 0) > 0.01 ? 'text-amber-700' : 'text-slate-500'
                }`}>
                  {fmtMoney(Math.max(0, viewingStatement.summary?.balance ?? 0))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Projects</div>
                <div className="text-[14px] font-bold text-slate-900 mt-1 tabular-nums">{viewingStatement.summary?.projects_count ?? 0}</div>
              </div>
            </div>

            {/* Per-project breakdown */}
            {viewingStatement.by_project?.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    Per-Project Breakdown
                  </div>
                </div>
                <table className="w-full text-[12px]">
                  <thead className="bg-slate-50/50">
                    <tr className="border-b border-slate-100">
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2">Project</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Work</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Paid</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewingStatement.by_project.map((bp: any) => (
                      <tr key={bp.project_id} className="border-t border-slate-100">
                        <td className="px-4 py-2.5 text-slate-800 font-semibold truncate max-w-[220px]">
                          {bp.project_name}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {fmtMoney(bp.work_total)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold tabular-nums whitespace-nowrap">
                          {fmtMoney(bp.paid_total)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                          Number(bp.balance) > 0.01 ? 'text-amber-700'
                          : Number(bp.balance) < -0.01 ? 'text-sky-700'
                          : 'text-slate-400'
                        }`}>
                          {Number(bp.balance) > 0.01
                            ? fmtMoney(bp.balance)
                            : Number(bp.balance) < -0.01
                              ? `${fmtMoney(Math.abs(bp.balance))} over`
                              : '✓ Settled'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Ledger table */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Full Ledger
                </div>
                <div className="text-[10px] text-slate-500">
                  {viewingStatement.ledger?.length ?? 0} transaction{(viewingStatement.ledger?.length ?? 0) === 1 ? '' : 's'}
                </div>
              </div>
              {(!viewingStatement.ledger || viewingStatement.ledger.length === 0) ? (
                <div className="py-10 text-center text-slate-400 text-[12px]">
                  No transactions in this range.
                </div>
              ) : (
                <div className="max-h-[400px] overflow-y-auto">
                  <table className="w-full text-[12px]">
                    <thead className="bg-slate-50/50 sticky top-0 z-10">
                      <tr className="border-b border-slate-100">
                        <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2">Date</th>
                        <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Description</th>
                        <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2 hidden md:table-cell">Project</th>
                        <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Debit</th>
                        <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Credit</th>
                        <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewingStatement.ledger.map((row: any) => (
                        <tr
                          key={row.id}
                          className={`border-t border-slate-100 ${
                            row.type === 'payment' ? 'bg-emerald-50/20' : ''
                          }`}
                        >
                          <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                            {fmtDate(row.date)}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="text-slate-800 font-semibold truncate max-w-[260px]">
                              {row.description}
                            </div>
                            {row.reference && (
                              <div className="text-[10px] text-slate-500 font-mono truncate">
                                {row.reference}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 hidden md:table-cell truncate max-w-[160px]">
                            {row.project?.name || '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-800 tabular-nums whitespace-nowrap">
                            {row.debit > 0 ? fmtMoney(row.debit) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold tabular-nums whitespace-nowrap">
                            {row.credit > 0 ? fmtMoney(row.credit) : '—'}
                          </td>
                          <td className={`px-3 py-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                            Number(row.running_balance) > 0.01 ? 'text-amber-700'
                            : Number(row.running_balance) < -0.01 ? 'text-sky-700'
                            : 'text-slate-500'
                          }`}>
                            {fmtMoney(row.running_balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50/70">
                        <td colSpan={3} className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Totals
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {fmtMoney(viewingStatement.summary?.work_total ?? 0)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                          {fmtMoney(viewingStatement.summary?.paid_total ?? 0)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-extrabold tabular-nums whitespace-nowrap ${
                          (viewingStatement.summary?.balance ?? 0) > 0.01 ? 'text-amber-700'
                          : (viewingStatement.summary?.balance ?? 0) < -0.01 ? 'text-sky-700'
                          : 'text-emerald-700'
                        }`}>
                          {fmtMoney(viewingStatement.summary?.balance ?? 0)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            <div className="flex justify-between gap-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => {
                  setViewingStatement(null);
                  openNewPayment(viewingStatement.contractor?.id);
                }}
                className="btn-success"
              >
                <Wallet className="h-4 w-4" /> Record Payment
              </button>
              <button
                onClick={() => {
                  setViewingStatement(null);
                  setEditingEntry({
                    id: null,
                    project_id: projects[0]?.id || '',
                    contractor_id: viewingStatement.contractor?.id || '',
                    description: '', amount: '',
                    entry_date: todayISO(),
                    status: 'completed', notes: '',
                  });
                }}
                className="btn-primary"
              >
                <Hammer className="h-4 w-4" /> Log Work
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         PROJECT DETAIL MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!viewingProject}
        onClose={() => setViewingProject(null)}
        title={viewingProject ? viewingProject.name : ''}
        maxWidth="max-w-3xl"
      >
        {viewingProject && (
          <div className="space-y-4">
            <div className="rounded-xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 border border-sky-100 p-4 flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-bold text-slate-900">{viewingProject.name}</div>
                <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3 w-3" /> {viewingProject.type_label}
                  </span>
                  {viewingProject.outlet?.name && (
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3 w-3" /> {viewingProject.outlet.name}
                    </span>
                  )}
                  {viewingProject.start_date && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" /> {fmtDate(viewingProject.start_date)}
                      {viewingProject.expected_end_date && ` → ${fmtDate(viewingProject.expected_end_date)}`}
                    </span>
                  )}
                </div>
                {viewingProject.description && (
                  <div className="text-[11px] text-slate-600 mt-2">{viewingProject.description}</div>
                )}
              </div>
              <span className={`shrink-0 inline-flex items-center rounded-full ring-1 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                PROJECT_STATUS_STYLES[viewingProject.status] ?? PROJECT_STATUS_STYLES.planning
              }`}>
                {viewingProject.status_label}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Budget</div>
                <div className="text-[14px] font-bold text-slate-900 mt-1 tabular-nums">{fmtMoney(viewingProject.budget)}</div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-sky-700 font-bold">Committed</div>
                <div className="text-[14px] font-bold text-sky-700 mt-1 tabular-nums">{fmtMoney(viewingProject.work_total)}</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-emerald-700 font-bold">Paid</div>
                <div className="text-[14px] font-bold text-emerald-700 mt-1 tabular-nums">{fmtMoney(viewingProject.paid_total)}</div>
              </div>
              <div className={`rounded-xl border p-3 text-center ${
                Number(viewingProject.balance) > 0.01 ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-slate-50/60'
              }`}>
                <div className={`text-[10px] uppercase tracking-wider font-bold ${
                  Number(viewingProject.balance) > 0.01 ? 'text-amber-700' : 'text-slate-500'
                }`}>Outstanding</div>
                <div className={`text-[14px] font-bold mt-1 tabular-nums ${
                  Number(viewingProject.balance) > 0.01 ? 'text-amber-700' : 'text-slate-500'
                }`}>
                  {fmtMoney(Math.max(0, viewingProject.balance))}
                </div>
              </div>
            </div>

            <div className="card !p-4 !bg-slate-50">
              <div className="flex items-center justify-between text-[11px] mb-2">
                <span className="font-bold uppercase tracking-wider text-slate-600">Budget Usage</span>
                <span className="font-bold text-slate-800">{viewingProject.budget_used_pct}%</span>
              </div>
              <div className="h-3 rounded-full bg-white overflow-hidden ring-1 ring-slate-200">
                <div
                  className={`h-full ${
                    viewingProject.budget_used_pct >= 90
                      ? 'bg-gradient-to-r from-amber-500 to-red-500'
                      : 'bg-gradient-to-r from-sky-500 to-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, viewingProject.budget_used_pct)}%` }}
                />
              </div>
              <div className="mt-2 text-[10px] text-slate-500">
                {fmtMoney(viewingProject.work_total)} committed · {fmtMoney(Math.max(0, viewingProject.budget_remaining))} remaining
              </div>
            </div>

            {viewingProject.contractors?.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    Contractors on this project
                  </div>
                </div>
                <table className="w-full text-[12px]">
                  <thead className="bg-slate-50/50">
                    <tr className="border-b border-slate-100">
                      <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2">Contractor</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Work</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Paid</th>
                      <th className="text-right text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewingProject.contractors.map((c: any) => (
                      <tr key={c.id} className="border-t border-slate-100">
                        <td className="px-4 py-2.5 text-slate-800 font-semibold truncate max-w-[220px]">
                          {c.name}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {fmtMoney(c.work)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold tabular-nums whitespace-nowrap">
                          {fmtMoney(c.paid)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                          Number(c.balance) > 0.01 ? 'text-amber-700' : 'text-slate-400'
                        }`}>
                          {Number(c.balance) > 0.01 ? fmtMoney(c.balance) : '✓ Settled'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-between gap-2 pt-4 border-t border-slate-100">
              <div className="flex gap-2">
                <button onClick={() => {
                  const p = viewingProject;
                  setViewingProject(null);
                  setEditingEntry({
                    id: null, project_id: p.id,
                    contractor_id: contractors[0]?.id || '',
                    description: '', amount: '',
                    entry_date: todayISO(),
                    status: 'completed', notes: '',
                  });
                }} className="btn-outline btn-sm">
                  <Hammer className="h-3.5 w-3.5" /> Log Work
                </button>
                <button onClick={() => {
                  const p = viewingProject;
                  setViewingProject(null);
                  setEditingPayment({
                    id: null, project_id: p.id,
                    contractor_id: contractors[0]?.id || '',
                    amount: '', payment_date: todayISO(),
                    payment_method: 'cash',
                    reference: '', notes: '',
                  });
                }} className="btn-outline btn-sm">
                  <Wallet className="h-3.5 w-3.5" /> Record Payment
                </button>
              </div>
              <button onClick={() => { openEditProject(viewingProject); setViewingProject(null); }} className="btn-primary">
                <Pencil className="h-4 w-4" /> Edit
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* CONFIRM MODAL */}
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
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button onClick={() => setConfirm(null)} disabled={confirmBusy} className="btn-outline">Cancel</button>
              <button onClick={runConfirm} disabled={confirmBusy}
                className={confirm.variant === 'danger' ? 'btn-danger' : confirm.variant === 'success' ? 'btn-success' : 'btn-primary'}>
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
};

function StatCard({ label, value, sub, icon: Icon, tone = 'sky' }: {
  label: string; value: string | number; sub?: string;
  icon: React.ElementType; tone?: keyof typeof TONES;
}) {
  const t = TONES[tone];
  return (
    <div className="card card-hover relative overflow-hidden !p-4">
      <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-start justify-between relative gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">{label}</div>
          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums leading-tight break-words">
            {value}
          </div>
          {sub && <div className="text-[10px] text-slate-500 mt-0.5 leading-tight break-words">{sub}</div>}
        </div>
        <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

function SectionTitle({
  icon: Icon, title, tone = 'sky', action,
}: {
  icon: React.ElementType; title: string; tone?: string;
  action?: { label: string; onClick: () => void };
}) {
  const t = TONES[tone] || TONES.sky;
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className={`grid h-7 w-7 place-items-center rounded-lg ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{title}</div>
      </div>
      {action && (
        <button
          onClick={action.onClick}
          className="text-[11px] text-sky-600 font-semibold hover:text-sky-700 inline-flex items-center gap-0.5"
        >
          {action.label} <ChevronRight className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function MiniStat({ label, value, tone = 'slate' }: {
  label: string; value: string; tone?: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky';
}) {
  const toneCls: Record<string, string> = {
    slate:   'text-slate-800',
    emerald: 'text-emerald-700',
    amber:   'text-amber-700',
    rose:    'text-rose-700',
    sky:     'text-sky-700',
  };
  return (
    <div className="rounded-lg bg-slate-50 px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">{label}</div>
      <div className={`text-[12px] font-bold mt-0.5 tabular-nums break-words ${toneCls[tone]}`}>{value}</div>
    </div>
  );
}

function StackedBar({
  segments, total, formatter,
}: {
  segments: { label: string; value: number; color: string }[];
  total: number;
  formatter: (n: number) => string;
}) {
  const safeTotal = total || 1;
  return (
    <div className="space-y-3">
      <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
        {segments.map((s) => (
          <div
            key={s.label}
            className={`bg-gradient-to-r ${s.color}`}
            style={{ width: `${(s.value / safeTotal) * 100}%` }}
            title={`${s.label}: ${formatter(s.value)}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {segments.map((s) => {
          const pct = safeTotal > 0 ? (s.value / safeTotal) * 100 : 0;
          return (
            <div key={s.label} className="flex items-center justify-between text-[11px] gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`h-2 w-2 rounded-full bg-gradient-to-r ${s.color} shrink-0`} />
                <span className="text-slate-600 truncate">{s.label}</span>
              </div>
              <div className="text-right whitespace-nowrap min-w-0">
                <div className="font-bold text-slate-800 text-[11px] tabular-nums truncate">
                  {formatter(s.value)}
                </div>
                <div className="text-[10px] text-slate-400">{pct.toFixed(1)}%</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EmptyMini({ message }: { message: string }) {
  return (
    <div className="py-6 text-center text-slate-400 text-[12px]">{message}</div>
  );
}

function ProjectCard({
  project, money, onView, onEdit, onDelete, onLogWork, onPay,
}: {
  project: AnyObj;
  money: (n: number) => string;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onLogWork: () => void;
  onPay: () => void;
}) {
  const p = project;
  const statusCls = PROJECT_STATUS_STYLES[p.status] ?? PROJECT_STATUS_STYLES.planning;
  const progress = p.budget > 0 ? Math.min(100, (p.work_total / p.budget) * 100) : 0;
  const hasBalance = Number(p.balance) > 0.01;

  return (
    <div className="card relative overflow-hidden">
      <div className={`absolute top-0 left-0 right-0 h-1 ${
        p.status === 'completed' ? 'bg-emerald-500'
        : p.status === 'in_progress' ? 'bg-sky-500'
        : p.status === 'on_hold' ? 'bg-amber-500'
        : p.status === 'cancelled' ? 'bg-rose-500'
        : 'bg-slate-300'
      }`} />

      <div className="flex items-start justify-between gap-3 pt-1 mb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-[14px] font-bold text-slate-900 truncate">{p.name}</div>
            <span className={`shrink-0 inline-flex items-center rounded-full ring-1 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${statusCls}`}>
              {p.status_label}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
            <span>{p.type_label}</span>
            {p.outlet?.name && <span>· {p.outlet.name}</span>}
          </div>
        </div>
        <KebabMenu>
          {(close) => (
            <>
              <MenuItem icon={Eye} label="View details" onClick={() => { close(); onView(); }} />
              <MenuItem icon={Pencil} label="Edit" onClick={() => { close(); onEdit(); }} />
              <MenuSeparator />
              <MenuItem icon={Hammer} label="Log work" onClick={() => { close(); onLogWork(); }} />
              <MenuItem icon={Wallet} label="Record payment" tone="success" onClick={() => { close(); onPay(); }} />
              <MenuSeparator />
              <MenuItem icon={Trash2} label="Delete" tone="danger" onClick={() => { close(); onDelete(); }} />
            </>
          )}
        </KebabMenu>
      </div>

      <div className="grid grid-cols-3 gap-2 text-[11px] mb-3">
        <div>
          <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Budget</div>
          <div className="font-bold text-slate-800 tabular-nums">{money(p.budget)}</div>
        </div>
        <div>
          <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Committed</div>
          <div className="font-bold text-sky-700 tabular-nums">{money(p.work_total)}</div>
        </div>
        <div>
          <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Paid</div>
          <div className="font-bold text-emerald-700 tabular-nums">{money(p.paid_total)}</div>
        </div>
      </div>

      {p.budget > 0 && (
        <div className="mb-3">
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className="text-slate-500 font-semibold">Budget used</span>
            <span className={`font-bold ${progress >= 90 ? 'text-amber-700' : 'text-slate-700'}`}>
              {p.budget_used_pct}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                progress >= 90
                  ? 'bg-gradient-to-r from-amber-500 to-red-500'
                  : 'bg-gradient-to-r from-sky-500 to-emerald-500'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className={`rounded-lg px-2.5 py-1.5 text-[11px] ring-1 flex items-center gap-1.5 ${
        hasBalance
          ? 'bg-amber-50 ring-amber-100 text-amber-800'
          : 'bg-emerald-50 ring-emerald-100 text-emerald-700'
      }`}>
        {hasBalance ? (
          <>
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span><strong>{money(p.balance)}</strong> outstanding to {p.contractors?.length || 0} contractor{(p.contractors?.length || 0) === 1 ? '' : 's'}</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="h-3 w-3 shrink-0" />
            <span>All settled — {p.contractors?.length || 0} contractor{(p.contractors?.length || 0) === 1 ? '' : 's'}</span>
          </>
        )}
      </div>
    </div>
  );
}

function KebabMenu({ children, estimatedHeight = 320 }: {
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
        className={`grid place-items-center h-8 w-8 rounded-lg transition ${
          open ? 'bg-sky-100 text-sky-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
        }`} aria-label="Actions">
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && coords && (
        <div ref={menuRef}
          className="fixed z-[100] w-56 overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200 py-1.5"
          style={{
            top: coords.top,
            bottom: coords.bottom,
            right: coords.right,
            maxHeight: coords.maxHeight,
          }}>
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