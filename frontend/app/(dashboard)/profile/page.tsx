'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { api, getErr } from '@/lib/api';
import { fmtDateTime } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { getUser, saveAuth, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Save, Lock, Mail, Phone, User as UserIcon,
  AtSign, Store, ShieldCheck, KeyRound, Eye, EyeOff,
  CheckCircle2, XCircle, AlertTriangle,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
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

/* ══════════════════════════════════════════════════════════════════════
   PASSWORD STRENGTH ENGINE
   ─────────────────────────────────────────────────────────────────────
   Checks 5 criteria, computes a 0–100 score, returns a strength level
   (Weak / Fair / Good / Strong), the matching colour scheme, and a
   list of requirement items the user can see checked off live.
   ══════════════════════════════════════════════════════════════════════ */
interface StrengthResult {
  score: number;                    // 0–100
  level: 'empty' | 'weak' | 'fair' | 'good' | 'strong';
  label: string;                    // display label
  barColor: string;                 // tailwind gradient for progress bar
  textColor: string;                // tailwind text color for the label
  bgColor: string;                  // tailwind bg for the badge
  ringColor: string;                // tailwind ring for the badge
  checks: {
    label: string;
    passed: boolean;
    hint: string;
  }[];
  allPassed: boolean;
}

function evaluatePassword(pwd: string): StrengthResult {
  const checks = [
    {
      label: 'At least 8 characters',
      passed: pwd.length >= 8,
      hint: 'Use a longer password — 12+ is even better.',
    },
    {
      label: 'Lowercase letter',
      passed: /[a-z]/.test(pwd),
      hint: 'Add at least one lowercase letter.',
    },
    {
      label: 'Uppercase letter',
      passed: /[A-Z]/.test(pwd),
      hint: 'Add at least one uppercase letter.',
    },
    {
      label: 'A number',
      passed: /[0-9]/.test(pwd),
      hint: 'Add at least one digit (0–9).',
    },
    {
      label: 'A special character',
      passed: /[^A-Za-z0-9]/.test(pwd),
      hint: 'Add a symbol such as ! @ # $ % & *',
    },
  ];

  if (!pwd) {
    return {
      score: 0,
      level: 'empty',
      label: 'Empty',
      barColor: 'bg-slate-200',
      textColor: 'text-slate-400',
      bgColor: 'bg-slate-50',
      ringColor: 'ring-slate-200',
      checks,
      allPassed: false,
    };
  }

  const passedCount = checks.filter((c) => c.passed).length;

  /* Base score from criteria met */
  let score = (passedCount / checks.length) * 70;

  /* Bonus for longer passwords (up to +20) */
  if (pwd.length >= 12) score += 12;
  else if (pwd.length >= 10) score += 8;
  else if (pwd.length >= 8) score += 4;

  /* Penalty for excessive repetition */
  if (/(.)\1{2,}/.test(pwd)) score -= 10;

  /* Small bonus for length beyond 16 */
  if (pwd.length >= 16) score += 8;

  score = Math.max(0, Math.min(100, Math.round(score)));

  let level: StrengthResult['level'] = 'weak';
  let label = 'Weak';
  let barColor = 'bg-gradient-to-r from-red-500 to-red-400';
  let textColor = 'text-red-700';
  let bgColor = 'bg-red-50';
  let ringColor = 'ring-red-200';

  if (score >= 85 && passedCount === checks.length) {
    level = 'strong';
    label = 'Strong';
    barColor = 'bg-gradient-to-r from-emerald-500 to-emerald-400';
    textColor = 'text-emerald-700';
    bgColor = 'bg-emerald-50';
    ringColor = 'ring-emerald-200';
  } else if (score >= 65) {
    level = 'good';
    label = 'Good';
    barColor = 'bg-gradient-to-r from-sky-500 to-emerald-500';
    textColor = 'text-sky-700';
    bgColor = 'bg-sky-50';
    ringColor = 'ring-sky-200';
  } else if (score >= 40) {
    level = 'fair';
    label = 'Fair';
    barColor = 'bg-gradient-to-r from-amber-500 to-amber-400';
    textColor = 'text-amber-700';
    bgColor = 'bg-amber-50';
    ringColor = 'ring-amber-200';
  }

  return {
    score,
    level,
    label,
    barColor,
    textColor,
    bgColor,
    ringColor,
    checks,
    allPassed: passedCount === checks.length && pwd.length >= 8,
  };
}

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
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
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [pwdTouched, setPwdTouched] = useState(false);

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
     DERIVED — password strength + match
     ══════════════════════════════════════════════════════════════════ */
  const strength = useMemo(() => evaluatePassword(newPwd), [newPwd]);

  const passwordsMatch = useMemo(() => {
    if (!newPwd || !confirmPwd) return null;
    return newPwd === confirmPwd;
  }, [newPwd, confirmPwd]);

  const canSubmitPassword = useMemo(
    () =>
      !!currentPwd &&
      !!newPwd &&
      !!confirmPwd &&
      strength.allPassed &&
      passwordsMatch === true,
    [currentPwd, newPwd, confirmPwd, strength.allPassed, passwordsMatch]
  );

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
    if (!currentPwd) return toast.error('Enter your current password');
    if (!strength.allPassed)
      return toast.error('New password does not meet all requirements');
    if (passwordsMatch !== true) return toast.error('Passwords do not match');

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
      setPwdTouched(false);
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
            <span className="hidden sm:inline">Refresh</span>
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
                  <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{profile.email || '—'}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <AtSign className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{profile.username || '—'}</span>
                </div>
                {profile.phone && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{profile.phone}</span>
                  </div>
                )}
                {profile.outlet && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Store className="h-3.5 w-3.5 text-slate-400 shrink-0" />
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
                    className="btn-primary w-full sm:w-auto"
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

                {/* Current password */}
                <div>
                  <label className="label">Current Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showCurrentPwd ? 'text' : 'password'}
                      autoComplete="current-password"
                      className="input pl-10 pr-10"
                      value={currentPwd}
                      onChange={(e) => setCurrentPwd(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showCurrentPwd ? 'Hide password' : 'Show password'}
                    >
                      {showCurrentPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* New password */}
                <div>
                  <label className="label">New Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="input pl-10 pr-10"
                      value={newPwd}
                      onChange={(e) => { setNewPwd(e.target.value); setPwdTouched(true); }}
                      onBlur={() => setPwdTouched(true)}
                      placeholder="Type a strong password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showNewPwd ? 'Hide password' : 'Show password'}
                    >
                      {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* ── Strength meter (only shows once user starts typing) ── */}
                  {pwdTouched && newPwd.length > 0 && (
                    <div className="mt-3 space-y-2.5">
                      {/* Progress bar + score label */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className={`text-[11px] font-bold uppercase tracking-wider ${strength.textColor}`}>
                            Password strength
                          </span>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${strength.bgColor} ${strength.textColor} ${strength.ringColor}`}>
                            {strength.level === 'strong' && <CheckCircle2 className="h-3 w-3" />}
                            {strength.level === 'good'   && <ShieldCheck className="h-3 w-3" />}
                            {strength.level === 'fair'   && <AlertTriangle className="h-3 w-3" />}
                            {strength.level === 'weak'   && <XCircle className="h-3 w-3" />}
                            {strength.label}
                            <span className="ml-0.5 opacity-60">{strength.score}%</span>
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${strength.barColor}`}
                            style={{ width: `${Math.max(4, strength.score)}%` }}
                          />
                        </div>
                      </div>

                      {/* Requirements checklist */}
                      <div className="rounded-xl bg-slate-50 ring-1 ring-slate-100 p-3">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                          Requirements
                        </div>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {strength.checks.map((c) => (
                            <li
                              key={c.label}
                              className={`flex items-center gap-2 text-[11px] ${
                                c.passed ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {c.passed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                              )}
                              <span className={c.passed ? 'font-medium' : ''}>{c.label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>

                {/* Confirm password */}
                <div>
                  <label className="label">Confirm New Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showConfirmPwd ? 'text' : 'password'}
                      autoComplete="new-password"
                      className={`input pl-10 pr-10 ${
                        passwordsMatch === true
                          ? '!border-emerald-400 !ring-emerald-200'
                          : passwordsMatch === false
                            ? '!border-red-400 !ring-red-200'
                            : ''
                      }`}
                      value={confirmPwd}
                      onChange={(e) => setConfirmPwd(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showConfirmPwd ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Match indicator */}
                  {confirmPwd.length > 0 && (
                    <div className="mt-1.5">
                      {passwordsMatch === true && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Passwords match
                        </div>
                      )}
                      {passwordsMatch === false && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-red-600">
                          <XCircle className="h-3.5 w-3.5" />
                          Passwords do not match
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    Use a unique password you don't use anywhere else.
                  </div>
                  <button
                    onClick={changePassword}
                    disabled={savingPwd || !canSubmitPassword}
                    className="btn-primary w-full sm:w-auto"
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