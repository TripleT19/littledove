'use client';

import { useEffect, useState, useCallback } from 'react';
import { api, getErr } from '@/lib/api';
import { fmtDateTime } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { getUser, saveAuth, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Save, Lock, Mail, Phone, User as UserIcon,
  AtSign, Store, ShieldCheck, KeyRound, Eye, EyeOff, AlertTriangle,
} from 'lucide-react';

interface Profile {
  id: number;
  full_name: string;
  email: string | null;
  username: string | null;
  phone: string | null;
  role: string;
  is_active: boolean;
  created_at?: string;
  password_changed_at?: string | null;
  outlet?: { id: number; name: string } | null;
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  /* Editable fields */
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');

  /* Password change */
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  /* ══════════════════════════════════════════════════════════════════ */
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/profile');
      setProfile(data);
      setFullName(data.full_name || '');
      setUsername(data.username || '');
      setPhone(data.phone || '');
    } catch (e) {
      toast.error(getErr(e, 'Failed to load profile'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* ══════════════════════════════════════════════════════════════════
     SAVE PROFILE
     ══════════════════════════════════════════════════════════════════ */
  const saveProfile = async () => {
    if (!fullName.trim()) return toast.error('Full name is required');
    if (username && !/^[a-zA-Z0-9_.-]{3,30}$/.test(username))
      return toast.error('Username must be 3–30 characters (letters, numbers, . _ -)');

    setSaving(true);
    try {
      const { data } = await api.patch('/profile', {
        full_name: fullName.trim(),
        username: username.trim().toLowerCase() || null,
        phone: phone.trim() || null,
      });

      /* Update local cache so the sidebar refresh reflects the new name */
      const cached = getUser();
      if (cached) {
        const updated: User = {
          ...cached,
          full_name: data.user.full_name,
          username: data.user.username,
          phone: data.user.phone,
        };
        saveAuth(localStorage.getItem('ld_token') || '', updated);
      }

      toast.success('Profile updated');
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to update profile'));
    } finally {
      setSaving(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     CHANGE PASSWORD
     ══════════════════════════════════════════════════════════════════ */
  const changePassword = async () => {
    if (newPwd.length < 6) return toast.error('New password must be at least 6 characters');
    if (newPwd !== confirmPwd) return toast.error('Passwords do not match');

    setSavingPwd(true);
    try {
      await api.post('/profile/password', {
        current_password: currentPwd,
        password: newPwd,
        password_confirmation: confirmPwd,
      });
      toast.success('Password updated');
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      await load();
    } catch (e) {
      toast.error(getErr(e, 'Failed to change password'));
    } finally {
      setSavingPwd(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="My Profile"
        subtitle="Manage your personal information and password"
        action={
          <button onClick={load} disabled={loading} className="btn-outline">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Refresh
          </button>
        }
      />

      {!profile && loading && (
        <div className="card text-center py-14">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
        </div>
      )}

      {profile && (
        <div className="grid gap-5 lg:grid-cols-3">

          {/* ══════════════════════════════════════════════════════════
             LEFT — identity card
             ══════════════════════════════════════════════════════════ */}
          <div className="card lg:col-span-1">
            <div className="flex flex-col items-center text-center">
              <div className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white text-3xl font-bold shadow-lg shadow-sky-500/25">
                {profile.full_name.charAt(0).toUpperCase()}
              </div>
              <div className="mt-4 text-lg font-bold text-slate-900">
                {profile.full_name}
              </div>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-0.5 text-xs font-semibold text-sky-700 ring-1 ring-sky-100 capitalize">
                {profile.role}
              </div>

              <div className="mt-4 w-full space-y-2 text-left">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">{profile.email || '—'}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <AtSign className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">{profile.username || '—'}</span>
                </div>
                {profile.phone && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{profile.phone}</span>
                  </div>
                )}
                {profile.outlet && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Store className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate">{profile.outlet.name}</span>
                  </div>
                )}
              </div>

              {profile.password_changed_at && (
                <div className="mt-4 w-full rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500 ring-1 ring-slate-100">
                  Last password change:{' '}
                  <strong className="text-slate-700">
                    {fmtDateTime(profile.password_changed_at)}
                  </strong>
                </div>
              )}
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════
             RIGHT — profile + password forms
             ══════════════════════════════════════════════════════════ */}
          <div className="lg:col-span-2 space-y-5">

            {/* ── Personal Information ── */}
            <div className="card">
              <div className="flex items-center gap-2 mb-4">
                <UserIcon className="h-4 w-4 text-sky-500" />
                <h3 className="font-semibold text-slate-800">Personal Information</h3>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="label">Full Name</label>
                  <input
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Username</label>
                  <div className="relative">
                    <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      className="input pl-10"
                      placeholder="your.username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      pattern="[a-zA-Z0-9_.-]{3,30}"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    3–30 characters · letters, numbers, dot, dash, underscore. Use this to log in.
                  </p>
                </div>

                <div>
                  <label className="label">Email (cannot be changed)</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      className="input pl-10 bg-slate-50 text-slate-500 cursor-not-allowed"
                      value={profile.email || '— not set —'}
                      disabled
                      readOnly
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Contact your administrator if this needs to change.
                  </p>
                </div>

                <div>
                  <label className="label">Phone</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      className="input pl-10"
                      placeholder="+265 …"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    onClick={saveProfile}
                    disabled={saving}
                    className="btn-primary"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Changes
                  </button>
                </div>
              </div>
            </div>

            {/* ── Change Password ── */}
            <div className="card">
              <div className="flex items-center gap-2 mb-4">
                <KeyRound className="h-4 w-4 text-sky-500" />
                <h3 className="font-semibold text-slate-800">Change Password</h3>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="label">Current Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showPwd ? 'text' : 'password'}
                      className="input pl-10 pr-10"
                      value={currentPwd}
                      onChange={(e) => setCurrentPwd(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="label">New Password</label>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      className="input"
                      minLength={6}
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">Confirm New Password</label>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      className="input"
                      minLength={6}
                      value={confirmPwd}
                      onChange={(e) => setConfirmPwd(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    Choose a strong, unique password.
                  </div>
                  <button
                    onClick={changePassword}
                    disabled={savingPwd || !currentPwd || !newPwd || !confirmPwd}
                    className="btn-primary"
                  >
                    {savingPwd ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                    Update Password
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}