'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getErr } from '@/lib/api';
import { getUser, logout } from '@/lib/auth';
import { toast } from 'sonner';
import { AuthShell } from '@/components/AuthShell';
import {
  Loader2, Lock, Eye, EyeOff, KeyRound,
  CheckCircle2, LogOut, ArrowRight,
} from 'lucide-react';

export default function ChangePasswordPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const me = getUser();
    if (!me) {
      router.replace('/login');
      return;
    }
    setChecking(false);
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return toast.error('Password must be at least 6 characters.');
    if (password !== confirm) return toast.error('Passwords do not match.');
    if (password === current) return toast.error('New password must differ from the current one.');

    setSaving(true);
    try {
      await api.post('/auth/change-password', {
        current_password: current,
        password,
        password_confirmation: confirm,
      });
      setDone(true);
      toast.success('Password updated.');
      setTimeout(() => router.push('/dashboard'), 1500);
    } catch (err) {
      toast.error(getErr(err, 'Failed to update password'));
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    logout();
    router.push('/login');
  };

  return (
    <AuthShell>
      {checking ? (
        <div className="flex flex-col items-center gap-2.5 py-5">
          <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
          <span className="text-[11px] text-slate-500">Loading…</span>
        </div>
      ) : done ? (
        <div className="text-center py-3">
          <div className="mx-auto mb-2.5 grid h-11 w-11 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h4 className="text-[13px] font-bold text-slate-900 mb-0.5">Password updated</h4>
          <p className="text-[11px] text-slate-500">Redirecting to dashboard…</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-3">
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-sm">
              <KeyRound className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[13px] font-bold text-slate-900 leading-tight">Change your password</h3>
              <p className="text-[10px] text-slate-500 truncate">Choose a strong password you'll remember.</p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-2.5">
            <div>
              <label className="block text-[9.5px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Current Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type={show ? 'text' : 'password'}
                  required
                  autoFocus
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-9 py-2 text-[13px]
                             text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-[9.5px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                New Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-9 py-2 text-[13px]
                             text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <p className="mt-0.5 text-[9.5px] text-slate-500">At least 6 characters.</p>
            </div>

            <div>
              <label className="block text-[9.5px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-3 py-2 text-[13px]
                             text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 rounded-xl
                         bg-gradient-to-r from-sky-500 to-emerald-500
                         hover:from-sky-600 hover:to-emerald-600
                         active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed
                         text-white font-semibold text-[13px] py-2
                         shadow-lg shadow-sky-500/25 transition-all"
            >
              {saving ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Updating…</>
              ) : (
                <>Update Password <ArrowRight className="h-4 w-4" /></>
              )}
            </button>
          </form>

          <div className="mt-3 pt-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-slate-200 text-slate-600 font-semibold text-[11px] py-1.5 hover:border-slate-300 hover:bg-slate-50 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out instead
            </button>
          </div>
        </>
      )}
    </AuthShell>
  );
}