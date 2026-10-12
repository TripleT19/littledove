'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getErr } from '@/lib/api';
import { getUser, saveAuth, logout } from '@/lib/auth';
import { toast } from 'sonner';
import { Lock, Loader2, Eye, EyeOff, ShieldCheck, LogOut } from 'lucide-react';

export default function ChangePasswordPage() {
  const router = useRouter();
  const [user, setUser] = useState<any | null>(null);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const u = getUser();
    if (!u) { router.replace('/login'); return; }
    if (!u.must_change_password) { router.replace('/dashboard'); return; }
    setUser(u);
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return toast.error('Password must be at least 6 characters.');
    if (password !== confirm) return toast.error('Passwords do not match.');
    if (password === current) return toast.error('New password must differ from the current one.');

    setLoading(true);
    try {
      const { data } = await api.post('/auth/change-password', {
        current_password: current,
        password,
        password_confirmation: confirm,
      });

      /* Update the cached user so the layout stops forcing the redirect */
      const fresh = { ...user, must_change_password: false, ...(data.user || {}) };
      saveAuth(localStorage.getItem('ld_token') || '', fresh);

      toast.success('Password updated successfully.');
      router.push('/dashboard');
    } catch (err) {
      toast.error(getErr(err, 'Failed to update password'));
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  return (
    <div className="h-screen w-screen overflow-hidden flex items-center justify-center
                    bg-gradient-to-br from-sky-50 via-white to-emerald-50/60 px-6">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-6">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-lg shadow-sky-500/25">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 tracking-tight">
            Set a new password
          </h1>
          <p className="mt-1 text-sm text-slate-500 text-center">
            Hi <strong>{user.full_name}</strong>, for security please set your own password before continuing.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-card p-6">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">
                Current Password {user.username ? `(default: littledove)` : ''}
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={show ? 'text' : 'password'}
                  required
                  autoFocus
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 py-2.5 text-sm
                             text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">
                New Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 py-2.5 text-sm
                             text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">At least 6 characters.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 py-2.5 text-sm
                             text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl
                         bg-gradient-to-r from-sky-500 to-emerald-500
                         hover:from-sky-600 hover:to-emerald-600
                         active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed
                         text-white font-semibold text-sm py-3
                         shadow-lg shadow-sky-500/20 transition-all"
            >
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save New Password'}
            </button>

            <button
              type="button"
              onClick={() => { logout(); router.replace('/login'); }}
              className="w-full flex items-center justify-center gap-2 rounded-xl
                         border-2 border-slate-200 text-slate-600 font-semibold text-sm py-2.5
                         hover:border-red-300 hover:text-red-600 transition"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}