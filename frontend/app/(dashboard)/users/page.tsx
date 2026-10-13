'use client';

import { useEffect, useState, useCallback, useMemo, useRef, useLayoutEffect } from 'react';
import { api, getErr } from '@/lib/api';
import { outletLabel } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { ResponsiveTabs } from '@/components/ResponsiveTabs';
import { getUser, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Search, Plus, Pencil, Trash2,
  UserCog, HelpCircle, Mail, Phone, ShieldCheck,
  Eye, EyeOff, X, Filter, Check, Users as UsersIcon,
  KeyRound, Send, Copy, AtSign, CircleDot, MoreVertical,
  Edit3, UserX, UserCheck,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
interface UserRow {
  id: number;
  full_name: string;
  email: string | null;
  username: string | null;
  phone: string | null;
  role: 'admin' | 'coo' | 'manager' | 'chef' | 'baker' | 'driver' | 'customer';
  is_active: boolean;
  must_change_password: boolean;
  activated_at: string | null;
  outlet_id: number | null;
  outlet?: { id: number; name: string } | null;
  created_at?: string;
  delivery_method?: 'email' | 'default_password';
}

interface Outlet { id: number; name: string; type: string; }

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary';
  onConfirm: () => Promise<void> | void;
}

interface Credentials {
  name: string;
  username: string | null;
  password?: string;
  email: string | null;
  delivery: 'email' | 'default_password';
}

type Tab = 'staff' | 'customers';

const STAFF_ROLES = ['admin', 'coo', 'manager', 'chef', 'baker', 'driver'] as const;
const ALL_ROLES = [...STAFF_ROLES, 'customer'] as const;
const ROLES_REQUIRING_OUTLET = ['chef', 'baker', 'driver'];

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin', coo: 'COO', manager: 'Manager',
  chef: 'Chef', baker: 'Baker', driver: 'Driver', customer: 'Customer',
};

const ROLE_COLORS: Record<string, string> = {
  admin:    'bg-red-50 text-red-700 ring-red-200',
  coo:      'bg-purple-50 text-purple-700 ring-purple-200',
  manager:  'bg-sky-50 text-sky-700 ring-sky-200',
  chef:     'bg-amber-50 text-amber-700 ring-amber-200',
  baker:    'bg-orange-50 text-orange-700 ring-orange-200',
  driver:   'bg-emerald-50 text-emerald-700 ring-emerald-200',
  customer: 'bg-slate-100 text-slate-700 ring-slate-200',
};

/* ══════════════════════════════════════════════════════════════════════
   KEBAB MENU
   ══════════════════════════════════════════════════════════════════════ */
function KebabMenu({
  children, estimatedHeight = 240,
}: {
  children: (close: () => void) => React.ReactNode;
  estimatedHeight?: number;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number; bottom?: number; right: number; maxHeight: number; flipUp: boolean;
  } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const computePosition = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const margin = 12;
    const gap = 6;
    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const flipUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const right = Math.max(margin, viewportW - rect.right);

    if (flipUp) {
      const available = Math.min(spaceAbove, estimatedHeight);
      setCoords({ bottom: viewportH - rect.top + gap, right, maxHeight: Math.max(160, available), flipUp: true });
    } else {
      const available = Math.min(spaceBelow, estimatedHeight);
      setCoords({ top: rect.bottom + gap, right, maxHeight: Math.max(160, available), flipUp: false });
    }
  }, [estimatedHeight]);

  const toggle = () => {
    if (open) { setOpen(false); return; }
    computePosition();
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const handle = () => computePosition();
    window.addEventListener('scroll', handle, true);
    window.addEventListener('resize', handle);
    return () => {
      window.removeEventListener('scroll', handle, true);
      window.removeEventListener('resize', handle);
    };
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          btnRef.current && !btnRef.current.contains(e.target as Node)) close();
    };
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, close]);

  return (
    <>
      <button ref={btnRef} onClick={toggle}
        className={`grid place-items-center h-9 w-9 rounded-lg transition shrink-0 ${
          open ? 'bg-sky-100 text-sky-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
        }`}
        aria-label="Actions" aria-haspopup="menu" aria-expanded={open}>
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && coords && (
        <div ref={menuRef} role="menu"
          className="fixed z-[100] w-56 overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200 py-1.5 animate-fade-up scrollbar-thin"
          style={{
            top: coords.top, bottom: coords.bottom, right: coords.right,
            maxHeight: coords.maxHeight,
            transformOrigin: coords.flipUp ? 'bottom right' : 'top right',
          }}>
          {children(close)}
        </div>
      )}
    </>
  );
}

function MenuItem({
  icon: Icon, label, onClick, tone = 'default', disabled = false,
}: {
  icon: React.ElementType; label: string; onClick: () => void;
  tone?: 'default' | 'danger' | 'success'; disabled?: boolean;
}) {
  const tones = {
    default: 'text-slate-700 hover:bg-slate-50',
    danger:  'text-red-600 hover:bg-red-50',
    success: 'text-emerald-600 hover:bg-emerald-50',
  };
  return (
    <button role="menuitem" onClick={onClick} disabled={disabled}
      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${tones[tone]}`}>
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 text-left">{label}</span>
    </button>
  );
}

function MenuSeparator() { return <div className="my-1 h-px bg-slate-100" />; }

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function UsersPage() {
  const [me, setMe] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>('staff');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [showFilters, setShowFilters] = useState(false);

  const [editing, setEditing] = useState<UserRow | null>(null);
  const [creating, setCreating] = useState<Partial<UserRow> | null>(null);
  const [showPwd, setShowPwd] = useState(false);
  const [newPwd, setNewPwd] = useState('');

  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetUseDefault, setResetUseDefault] = useState(true);
  const [resetSaving, setResetSaving] = useState(false);

  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [sendingActivationFor, setSendingActivationFor] = useState<number | null>(null);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) setMe(cached);
  }, []);

  useEffect(() => {
    api.get('/outlets')
      .then((r) => {
        const raw = Array.isArray(r.data) ? r.data : (r.data?.data ?? []);
        setOutlets(raw.map((o: any) => ({ id: Number(o.id), name: o.name, type: o.type })));
      })
      .catch(() => toast.error('Failed to load outlets'));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/users');
      const raw = Array.isArray(data) ? data : (data?.data ?? []);
      setUsers(
        raw.map((u: any) => ({
          ...u,
          id: Number(u.id),
          is_active: !!u.is_active,
          must_change_password: !!u.must_change_password,
          outlet_id: u.outlet_id != null ? Number(u.outlet_id) : null,
        }))
      );
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* ══════════════════════════════════════════════════════════════════
     HELPERS
     ══════════════════════════════════════════════════════════════════ */
  const getOutletName = (id: number | string | null | undefined): string =>
    outletLabel(id, outlets);

  const isAdmin = me?.role === 'admin';

  const visible = useMemo(() => {
    let result = users;

    if (tab === 'staff') {
      result = result.filter((u) => STAFF_ROLES.includes(u.role as any));
    } else {
      result = result.filter((u) => u.role === 'customer');
    }

    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (u) =>
          u.full_name.toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.phone || '').toLowerCase().includes(q)
      );
    }

    if (tab === 'staff' && roleFilter !== 'all') {
      result = result.filter((u) => u.role === roleFilter);
    }

    if (activeFilter === 'active') result = result.filter((u) => u.is_active);
    else if (activeFilter === 'inactive') result = result.filter((u) => !u.is_active);

    return result;
  }, [users, tab, search, roleFilter, activeFilter]);

  const stats = useMemo(() => ({
    staff: users.filter((u) => STAFF_ROLES.includes(u.role as any)).length,
    customers: users.filter((u) => u.role === 'customer').length,
    active: users.filter((u) => u.is_active).length,
    pending: users.filter((u) => !u.activated_at).length,
  }), [users]);

  const hasActiveFilter = search || roleFilter !== 'all' || activeFilter !== 'all';

  /* ══════════════════════════════════════════════════════════════════
     CONFIRM
     ══════════════════════════════════════════════════════════════════ */
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try { await confirm.onConfirm(); setConfirm(null); } finally { setConfirmBusy(false); }
  };

  /* ══════════════════════════════════════════════════════════════════
     VALIDATION
     ══════════════════════════════════════════════════════════════════ */
  const validateRole = (role: string, outletId: number | null | undefined): string | null => {
    if (ROLES_REQUIRING_OUTLET.includes(role) && !outletId) {
      return `${ROLE_LABELS[role]} must be assigned to an outlet.`;
    }
    return null;
  };

  const roleNeedsOutlet = (role: string | undefined) =>
    role != null && ROLES_REQUIRING_OUTLET.includes(role);

  /* ══════════════════════════════════════════════════════════════════
     SAVE EDIT
     ══════════════════════════════════════════════════════════════════ */
  const saveEdit = async () => {
    if (!editing) return;
    if (!editing.full_name.trim()) return toast.error('Name is required');

    const roleError = validateRole(editing.role, editing.outlet_id);
    if (roleError) return toast.error(roleError);

    if (newPwd && newPwd.length > 0 && newPwd.length < 6) {
      return toast.error('Password must be at least 6 characters.');
    }

    if (editing.username && !/^[a-zA-Z0-9_.-]{3,30}$/.test(editing.username)) {
      return toast.error('Username must be 3–30 characters (letters, numbers, . _ -)');
    }

    if (editing.email && !/^\S+@\S+\.\S+$/.test(editing.email)) {
      return toast.error('Enter a valid email address.');
    }

    setSaving(true);
    try {
      const payload: any = {
        full_name: editing.full_name.trim(),
        email: editing.email?.trim() || null,
        username: editing.username?.trim().toLowerCase() || null,
        phone: editing.phone || null,
        role: editing.role,
        outlet_id:
          editing.role === 'customer'
            ? null
            : editing.outlet_id != null
              ? Number(editing.outlet_id)
              : null,
        is_active: editing.is_active,
      };
      if (newPwd && newPwd.length >= 6) payload.password = newPwd;

      await api.patch(`/users/${editing.id}`, payload);
      toast.success('User updated');
      setEditing(null);
      setNewPwd('');
      setShowPwd(false);
      await load();
    } catch (e) {
      toast.error(getErr(e));
    } finally {
      setSaving(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     SAVE NEW
     ─────────────────────────────────────────────────────────────────
     • delivery='email'            → credentials modal NOT shown (link was
                                     emailed). Show a success toast.
     • delivery='default_password' → show credentials modal so the admin
                                     can hand the temp password over.
     • If email delivery fails, backend sets email_sent=false — we then
       surface a warning toast; admin can use "Resend activation".
     ══════════════════════════════════════════════════════════════════ */
  const saveNew = async () => {
    if (!creating) return;
    if (!creating.full_name?.trim()) return toast.error('Name is required');

    const role = creating.role || 'customer';
    const roleError = validateRole(role, creating.outlet_id);
    if (roleError) return toast.error(roleError);

    const method = creating.delivery_method ?? 'default_password';
    if (method === 'email' && !creating.email?.trim()) {
      return toast.error('Email is required for the activation link flow.');
    }

    if (creating.email && !/^\S+@\S+\.\S+$/.test(creating.email)) {
      return toast.error('Enter a valid email address.');
    }

    setSaving(true);
    try {
      const { data } = await api.post('/users', {
        full_name: creating.full_name.trim(),
        email: creating.email?.trim() || null,
        phone: creating.phone || null,
        role,
        outlet_id:
          role === 'customer'
            ? null
            : creating.outlet_id != null
              ? Number(creating.outlet_id)
              : null,
        is_active: creating.is_active ?? true,
        delivery_method: method,
      });

      setCreating(null);

      /* Email-delivery flow → the backend sent the activation email.
         Only surface the modal when the email failed. */
      if (data.delivery === 'email') {
        if (data.email_sent) {
          toast.success(`Account created. Activation email sent to ${data.user.email}.`);
        } else {
          toast.warning(
            'Account created, but the activation email could not be sent. ' +
            'Use "Resend activation" from the user\'s menu to try again.'
          );
        }
      } else {
        /* Default-password flow → show credentials so admin can share */
        toast.success('User created');
        setCredentials({
          name: data.user.full_name,
          username: data.user.username,
          password: data.initial_password,
          email: data.user.email,
          delivery: data.delivery,
        });
      }

      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to create user'));
    } finally {
      setSaving(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     DELETE / TOGGLE
     ══════════════════════════════════════════════════════════════════ */
  const requestDelete = (u: UserRow) =>
    setConfirm({
      title: `Delete ${u.full_name}?`,
      message: 'This permanently removes the user and revokes their access. This cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/users/${u.id}`);
          toast.success('User deleted');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  const requestToggleActive = (u: UserRow) =>
    setConfirm({
      title: u.is_active ? `Deactivate ${u.full_name}?` : `Activate ${u.full_name}?`,
      message: u.is_active
        ? 'They will no longer be able to log in.'
        : 'They will regain access immediately.',
      confirmLabel: u.is_active ? 'Deactivate' : 'Activate',
      variant: u.is_active ? 'danger' : 'success',
      onConfirm: async () => {
        try {
          await api.patch(`/users/${u.id}`, { is_active: !u.is_active });
          toast.success(u.is_active ? 'User deactivated' : 'User activated');
          await load();
        } catch (e) { toast.error(getErr(e)); }
      },
    });

  /* ══════════════════════════════════════════════════════════════════
     RESET PASSWORD (admin-initiated)
     ─────────────────────────────────────────────────────────────────
     The backend emails the temporary password to the user. The
     credentials modal is shown ONLY when the email could not be sent.
     ══════════════════════════════════════════════════════════════════ */
  const submitResetPassword = async () => {
    if (!resetTarget) return;
    if (!resetUseDefault && resetPassword.length < 6) {
      return toast.error('Custom password must be at least 6 characters.');
    }
    setResetSaving(true);
    try {
      const { data } = await api.post(`/users/${resetTarget.id}/reset-password`, {
        password: resetUseDefault ? undefined : resetPassword,
      });

      setResetTarget(null);
      setResetPassword('');
      setResetUseDefault(true);

      if (data.email_sent) {
        /* Professional flow — nothing to show. */
        toast.success(`Password reset. Temporary password emailed to ${resetTarget.email}.`);
      } else {
        /* Fallback — no email on file or mail failed. Show the admin
           the temp password so they can pass it on securely. */
        toast.warning('Password reset. No email could be delivered — copy the temporary password.');
        setCredentials({
          name: resetTarget.full_name,
          username: resetTarget.username,
          password: data.temporary_password,
          email: resetTarget.email,
          delivery: 'default_password',
        });
      }

      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to reset password'));
    } finally {
      setResetSaving(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     SEND ACTIVATION — the backend now emails the link.
     The UI shows only a toast; no modal.
     ══════════════════════════════════════════════════════════════════ */
  const sendActivation = async (u: UserRow) => {
    setSendingActivationFor(u.id);
    try {
      const { data } = await api.post(`/users/${u.id}/send-activation`);
      toast.success(data.message || `Activation link sent to ${u.email}.`);
    } catch (e) {
      toast.error(getErr(e, 'Failed to send activation link'));
    } finally {
      setSendingActivationFor(null);
    }
  };

  /* Build kebab actions once, reused by table + mobile card */
  const renderActions = (u: UserRow, close: () => void) => {
    const isMe = u.id === me?.id;

    return (
      <>
        <MenuItem icon={Edit3} label="Edit user"
          onClick={() => { close(); setEditing({ ...u }); setNewPwd(''); setShowPwd(false); }} />

        <MenuItem icon={KeyRound} label="Reset password"
          onClick={() => {
            close();
            setResetTarget(u);
            setResetUseDefault(true);
            setResetPassword('');
          }} />

        {!u.activated_at && u.email && (
          <MenuItem icon={Send} label="Resend activation link"
            disabled={sendingActivationFor === u.id}
            onClick={() => { close(); sendActivation(u); }} />
        )}

        {!isMe && (
          <>
            <MenuSeparator />
            <MenuItem
              icon={u.is_active ? UserX : UserCheck}
              label={u.is_active ? 'Deactivate account' : 'Activate account'}
              tone={u.is_active ? 'default' : 'success'}
              onClick={() => { close(); requestToggleActive(u); }} />
            <MenuItem icon={Trash2} label="Delete user" tone="danger"
              onClick={() => { close(); requestDelete(u); }} />
          </>
        )}
      </>
    );
  };

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Manage Users"
        subtitle="Staff accounts, roles, and customer directory"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={load} disabled={loading} className="btn-outline">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {isAdmin && (
              <button
                className="btn-accent"
                onClick={() =>
                  setCreating({
                    full_name: '', email: '', username: '', phone: '',
                    role: tab === 'staff' ? 'manager' : 'customer',
                    outlet_id: null, is_active: true,
                    delivery_method: 'default_password',
                  })
                }
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add User</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
          </div>
        }
      />

      {/* Stat strip — 2 cols on mobile */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 mb-4">
        <StatCard label="Staff" value={stats.staff} icon={UserCog} tone="sky" />
        <StatCard label="Customers" value={stats.customers} icon={UsersIcon} tone="emerald" />
        <StatCard label="Active" value={stats.active} icon={ShieldCheck} tone="emerald" />
        <StatCard label="Pending" value={stats.pending} icon={CircleDot} tone="amber" />
      </div>

      {/* Tabs — responsive */}
      <div className="mb-4">
        <ResponsiveTabs
          tabs={[
            { key: 'staff'     as Tab, label: 'Staff Members', icon: UserCog },
            { key: 'customers' as Tab, label: 'Customers',     icon: UsersIcon },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {/* Toolbar */}
      <div className="card mb-4 !p-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              className="input pl-10 pr-10"
              placeholder="Search name, email, username…"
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

          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`btn-outline shrink-0 ${showFilters ? '!border-sky-400 !text-sky-700' : ''}`}
          >
            <Filter className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
            {hasActiveFilter && <span className="ml-1 h-2 w-2 rounded-full bg-sky-500" />}
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
            {tab === 'staff' && (
              <div>
                <label className="label">Role</label>
                <select className="input" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="all">All roles</option>
                  {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="label">Status</label>
              <select className="input" value={activeFilter} onChange={(e) => setActiveFilter(e.target.value as any)}>
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
        )}

        {hasActiveFilter && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Showing <strong>{visible.length}</strong> of {tab === 'staff' ? stats.staff : stats.customers}</span>
            <button
              onClick={() => { setSearch(''); setRoleFilter('all'); setActiveFilter('all'); }}
              className="text-sky-600 hover:text-sky-700 font-semibold"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* DESKTOP TABLE */}
      <div className="hidden md:block card overflow-visible !p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100">
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-4 py-2.5">User</th>
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Role</th>
                {tab === 'staff' && (
                  <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Outlet</th>
                )}
                <th className="text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2.5">Status</th>
                {isAdmin && <th className="w-12"></th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((u) => {
                const isMe = u.id === me?.id;
                const isPending = !u.activated_at;
                const mustChange = u.must_change_password && !isPending;

                return (
                  <tr key={u.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 transition">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <div className={`relative h-9 w-9 shrink-0 grid place-items-center rounded-full font-bold text-[13px] ${
                          u.is_active
                            ? 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white'
                            : 'bg-slate-200 text-slate-500'
                        }`}>
                          {u.full_name.charAt(0).toUpperCase()}
                          {u.is_active && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-slate-800 truncate">
                              {u.full_name}
                            </span>
                            {isMe && (
                              <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-100">
                                You
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 truncate">
                            {u.email && (
                              <span className="flex items-center gap-1 truncate">
                                <Mail className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate">{u.email}</span>
                              </span>
                            )}
                            {!u.email && u.username && (
                              <span className="flex items-center gap-1">
                                <AtSign className="h-2.5 w-2.5" />
                                {u.username}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-2.5">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${ROLE_COLORS[u.role] || ROLE_COLORS.customer}`}>
                        {ROLE_LABELS[u.role]}
                      </span>
                    </td>

                    {tab === 'staff' && (
                      <td className="px-3 py-2.5 text-[12px] text-slate-600">
                        {getOutletName(u.outlet_id)}
                      </td>
                    )}

                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                            Inactive
                          </span>
                        )}
                        {isPending && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-100">
                            <CircleDot className="h-2.5 w-2.5" /> Pending
                          </span>
                        )}
                        {mustChange && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 ring-1 ring-sky-100">
                            <KeyRound className="h-2.5 w-2.5" /> Pwd change
                          </span>
                        )}
                      </div>
                    </td>

                    {isAdmin && (
                      <td className="px-2 py-2.5 text-right">
                        <KebabMenu>
                          {(close) => renderActions(u, close)}
                        </KebabMenu>
                      </td>
                    )}
                  </tr>
                );
              })}
              {!visible.length && !loading && (
                <tr>
                  <td
                    colSpan={isAdmin ? (tab === 'staff' ? 5 : 4) : (tab === 'staff' ? 4 : 3)}
                    className="py-14 text-center text-slate-400"
                  >
                    <UsersIcon className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    {tab === 'staff'
                      ? users.some((u) => STAFF_ROLES.includes(u.role as any))
                        ? 'No staff members match the filters.'
                        : 'No staff members yet.'
                      : users.some((u) => u.role === 'customer')
                        ? 'No customers match the filters.'
                        : 'No customers yet.'}
                  </td>
                </tr>
              )}
              {loading && !users.length && (
                <tr>
                  <td colSpan={6} className="py-14 text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MOBILE CARDS */}
      <div className="md:hidden space-y-3">
        {visible.map((u) => {
          const isMe = u.id === me?.id;
          const isPending = !u.activated_at;
          const mustChange = u.must_change_password && !isPending;

          return (
            <div key={u.id} className="card !p-0 overflow-hidden">
              <div className="flex items-start gap-3 p-3.5">
                <div className={`relative h-11 w-11 shrink-0 grid place-items-center rounded-full font-bold text-[15px] ${
                  u.is_active
                    ? 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white'
                    : 'bg-slate-200 text-slate-500'
                }`}>
                  {u.full_name.charAt(0).toUpperCase()}
                  {u.is_active && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold text-slate-900 truncate">
                      {u.full_name}
                    </span>
                    {isMe && (
                      <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-100">
                        You
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {u.email || (u.username ? `@${u.username}` : '—')}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ${ROLE_COLORS[u.role] || ROLE_COLORS.customer}`}>
                      {ROLE_LABELS[u.role]}
                    </span>
                    {u.is_active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                        <span className="h-1 w-1 rounded-full bg-emerald-500" /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600 ring-1 ring-slate-200">
                        <span className="h-1 w-1 rounded-full bg-slate-400" /> Inactive
                      </span>
                    )}
                    {isPending && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-semibold text-amber-700 ring-1 ring-amber-100">
                        <CircleDot className="h-2.5 w-2.5" /> Pending
                      </span>
                    )}
                    {mustChange && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-semibold text-sky-700 ring-1 ring-sky-100">
                        <KeyRound className="h-2.5 w-2.5" /> Pwd
                      </span>
                    )}
                  </div>
                </div>

                {isAdmin && (
                  <KebabMenu estimatedHeight={300}>
                    {(close) => renderActions(u, close)}
                  </KebabMenu>
                )}
              </div>

              {tab === 'staff' && u.outlet_id != null && (
                <div className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/40">
                  <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                    Assigned Outlet
                  </div>
                  <div className="text-[12px] font-semibold text-slate-700 mt-0.5 truncate">
                    {getOutletName(u.outlet_id)}
                  </div>
                </div>
              )}

              {isAdmin && (
                <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
                  <button
                    onClick={() => { setEditing({ ...u }); setNewPwd(''); setShowPwd(false); }}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => {
                      setResetTarget(u);
                      setResetUseDefault(true);
                      setResetPassword('');
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Reset Pwd
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {!visible.length && !loading && (
          <div className="card py-14 text-center text-slate-400">
            <UsersIcon className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <div className="text-[12px] font-semibold text-slate-600">
              {tab === 'staff'
                ? users.some((u) => STAFF_ROLES.includes(u.role as any))
                  ? 'No staff members match the filters.'
                  : 'No staff members yet.'
                : users.some((u) => u.role === 'customer')
                  ? 'No customers match the filters.'
                  : 'No customers yet.'}
            </div>
          </div>
        )}

        {loading && !users.length && (
          <div className="card py-14 text-center">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
            <div className="text-[12px] text-slate-500 mt-2">Loading users…</div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         EDIT MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!editing}
        onClose={() => { setEditing(null); setNewPwd(''); setShowPwd(false); }}
        title="Edit User"
        maxWidth="max-w-2xl"
      >
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Full Name</label>
                <input className="input" value={editing.full_name}
                  onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Username</label>
                <div className="relative">
                  <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input className="input pl-10" placeholder="user.name"
                    value={editing.username ?? ''}
                    onChange={(e) => setEditing({ ...editing, username: e.target.value })} />
                </div>
              </div>
            </div>

            <div>
              <label className="label">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input type="email" className="input pl-10" placeholder="user@littledove.com"
                  value={editing.email ?? ''}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })} />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Used for password resets and activation links.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Phone (optional)</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input className="input pl-10" placeholder="+265 …"
                    value={editing.phone ?? ''}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Role</label>
                <select className="input" value={editing.role}
                  onChange={(e) => {
                    const newRole = e.target.value as UserRow['role'];
                    setEditing({
                      ...editing,
                      role: newRole,
                      outlet_id: newRole === 'customer' ? null : editing.outlet_id,
                    });
                  }}>
                  {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </div>
            </div>

            {editing.role !== 'customer' && (
              <div>
                <label className="label">
                  {roleNeedsOutlet(editing.role) ? 'Assigned Outlet *' : 'Assigned Outlet (optional)'}
                </label>
                <select className="input" value={editing.outlet_id ?? ''}
                  onChange={(e) => setEditing({ ...editing, outlet_id: e.target.value ? +e.target.value : null })}>
                  <option value="">
                    {roleNeedsOutlet(editing.role) ? '— Select an outlet —' : '— No outlet (manages all) —'}
                  </option>
                  {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </div>
            )}

            <div>
              <label className="label">New Password (optional)</label>
              <div className="relative">
                <input type={showPwd ? 'text' : 'password'} className="input pr-10"
                  placeholder="Leave blank to keep the current password"
                  value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
                <button type="button" onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={editing.is_active}
                onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 shrink-0" />
              <span className="text-sm text-slate-700">Account is active</span>
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => { setEditing(null); setNewPwd(''); setShowPwd(false); }}
                className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={saveEdit} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Changes'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CREATE MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal open={!!creating} onClose={() => setCreating(null)} title="Add User" maxWidth="max-w-2xl">
        {creating && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Full Name</label>
                <input className="input" autoFocus placeholder="e.g. Jane Banda"
                  value={creating.full_name ?? ''}
                  onChange={(e) => setCreating({ ...creating, full_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Email (optional)</label>
                <input type="email" className="input" placeholder="user@littledove.com"
                  value={creating.email ?? ''}
                  onChange={(e) => setCreating({ ...creating, email: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="label">Phone (optional)</label>
                <input className="input" placeholder="+265 …"
                  value={creating.phone ?? ''}
                  onChange={(e) => setCreating({ ...creating, phone: e.target.value })} />
              </div>
              <div>
                <label className="label">Role</label>
                <select className="input" value={creating.role ?? 'customer'}
                  onChange={(e) => {
                    const newRole = e.target.value as UserRow['role'];
                    setCreating({
                      ...creating,
                      role: newRole,
                      outlet_id: newRole === 'customer' ? null : creating.outlet_id,
                    });
                  }}>
                  {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </div>
            </div>

            {creating.role !== 'customer' && (
              <div>
                <label className="label">
                  {roleNeedsOutlet(creating.role) ? 'Assigned Outlet *' : 'Assigned Outlet (optional)'}
                </label>
                <select className="input" value={creating.outlet_id ?? ''}
                  onChange={(e) => setCreating({ ...creating, outlet_id: e.target.value ? +e.target.value : null })}>
                  <option value="">
                    {roleNeedsOutlet(creating.role) ? '— Select an outlet —' : '— No outlet (manages all) —'}
                  </option>
                  {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </div>
            )}

            {creating.role !== 'customer' && (
              <div>
                <label className="label">Account Delivery Method</label>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={!creating.email}
                    onClick={() => setCreating({ ...creating, delivery_method: 'email' })}
                    className={`rounded-xl border-2 px-3 py-2.5 text-[12px] sm:text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 ${
                      creating.delivery_method === 'email'
                        ? 'border-sky-400 bg-sky-50 text-sky-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                    }`}>
                    <Send className="h-3.5 w-3.5" />
                    Email link
                  </button>
                  <button type="button"
                    onClick={() => setCreating({ ...creating, delivery_method: 'default_password' })}
                    className={`rounded-xl border-2 px-3 py-2.5 text-[12px] sm:text-sm font-semibold transition flex items-center justify-center gap-1.5 ${
                      creating.delivery_method === 'default_password'
                        ? 'border-amber-400 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300'
                    }`}>
                    <KeyRound className="h-3.5 w-3.5" />
                    Default password
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  {creating.delivery_method === 'email'
                    ? 'We’ll email the user a secure activation link. No password is shown here.'
                    : 'We’ll assign the default password and require a change on first login.'}
                </p>
              </div>
            )}

            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={creating.is_active ?? true}
                onChange={(e) => setCreating({ ...creating, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 shrink-0" />
              <span className="text-sm text-slate-700">Account is active</span>
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setCreating(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={saveNew} disabled={saving} className="btn-primary w-full sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create User'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         RESET PASSWORD MODAL
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!resetTarget}
        onClose={() => { setResetTarget(null); setResetPassword(''); setResetUseDefault(true); }}
        title="Reset Password"
        maxWidth="max-w-md"
      >
        {resetTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">User</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-800">{resetTarget.full_name}</div>
              {resetTarget.username && <div className="text-[11px] text-slate-500">@{resetTarget.username}</div>}
              {resetTarget.email
                ? <div className="text-[11px] text-slate-500 mt-0.5">{resetTarget.email}</div>
                : <div className="text-[11px] text-amber-600 mt-0.5">No email on file — you'll see the temp password to share manually.</div>}
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={resetUseDefault}
                onChange={(e) => setResetUseDefault(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 shrink-0" />
              <span className="text-sm text-slate-700">
                Reset to the default password <strong>"littledove"</strong>
              </span>
            </label>

            {!resetUseDefault && (
              <div>
                <label className="label">New Password</label>
                <input type="text" className="input" placeholder="Min. 6 characters"
                  value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} />
              </div>
            )}

            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-100">
              {resetTarget.email ? (
                <>We'll <strong>email the temporary password</strong> to{' '}
                <strong>{resetTarget.email}</strong>. The user will be required to set a new
                password on their next login.</>
              ) : (
                <>No email on file — the temporary password will be shown here so you can
                share it over a secure channel. The user will be required to set a new
                password on their next login.</>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setResetTarget(null)} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={submitResetPassword} disabled={resetSaving} className="btn-primary w-full sm:w-auto">
                {resetSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Reset Password
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CREDENTIALS MODAL
         ─────────────────────────────────────────────────────────────
         Shown ONLY when the backend could not email the credentials:
           • Default-password creation flow
           • Password reset where no email was deliverable
         ══════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!credentials}
        onClose={() => setCredentials(null)}
        title="Share these credentials securely"
        maxWidth="max-w-lg"
      >
        {credentials && (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-100">
              These credentials are <strong>shown once</strong>. Copy them now and
              share them with <strong>{credentials.name}</strong> over a secure channel.
              They'll be asked to change the password on first login.
            </div>

            <div className="rounded-xl bg-sky-50 p-4 ring-1 ring-sky-100">
              <div className="text-[10px] uppercase tracking-wider text-sky-700 font-semibold">
                {credentials.name}
              </div>
              <div className="mt-3 space-y-2 text-sm">
                {credentials.username && <CopyRow label="Username" value={credentials.username} />}
                {credentials.email && <CopyRow label="Email" value={credentials.email} />}
                {credentials.password && <CopyRow label="Password" value={credentials.password} />}
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button onClick={() => setCredentials(null)} className="btn-primary w-full sm:w-auto">
                I've saved them
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ══════════════════════════════════════════════════════════════
         CONFIRM MODAL
         ══════════════════════════════════════════════════════════════ */}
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
                    : 'bg-sky-50 text-sky-600 ring-sky-100'
              }`}>
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-sm text-slate-600 pt-1">{confirm.message}</p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setConfirm(null)} disabled={confirmBusy} className="btn-outline w-full sm:w-auto">
                Cancel
              </button>
              <button onClick={runConfirm} disabled={confirmBusy}
                className={`w-full sm:w-auto ${
                  confirm.variant === 'danger' ? 'btn-danger'
                  : confirm.variant === 'success' ? 'btn-success'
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
};

function StatCard({
  label, value, icon: Icon, tone = 'sky',
}: {
  label: string; value: number; icon: React.ElementType; tone?: keyof typeof TONES;
}) {
  const t = TONES[tone];
  return (
    <div className="card card-hover relative overflow-hidden !p-3 sm:!p-4">
      <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br ${t.gradient} opacity-[0.08]`} />
      <div className="flex items-center justify-between relative gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold truncate">{label}</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">{value}</div>
        </div>
        <div className={`grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl ${t.bg} ${t.text} ring-1 ${t.ring}`}>
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
      </div>
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-500 text-xs uppercase tracking-wider">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-mono text-sm text-slate-800">{value}</span>
        <CopyButton value={value} compact />
      </div>
    </div>
  );
}

function CopyButton({ value, label, compact = false }: { value: string; label?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* noop */ }
  };
  if (compact) {
    return (
      <button onClick={copy}
        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
        title="Copy">
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    );
  }
  return (
    <button onClick={copy} className="btn-outline btn-sm w-full">
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : label || 'Copy'}
    </button>
  );
}