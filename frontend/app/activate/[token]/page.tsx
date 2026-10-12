'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, getErr } from '@/lib/api';
import { toast } from 'sonner';
import { Loader2, User as UserIcon, Lock, Eye, EyeOff, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';

export default function ActivatePage() {
  const params = useParams();
  const router = useRouter();
  const token = String(params?.token || '');

  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const { data } = await api.get('/auth/check-activation', {
          params: { token },
        });
        setFullName(data.full_name || '');
        setUsername(data.suggested_username || '');
      } catch (e) {
        setError(getErr(e, 'This activation link is invalid or has expired.'));
      } finally {
        setChecking(false);
      }
    })();
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return toast.error('Password must be at least 6 characters.');
    if (password !== confirm) return toast.error('Passwords do not match.');

    setSaving(true);
    try {
      await api.post('/auth/activate', {
        token,
        username,
        password,
        password_confirmation: confirm,
      });
      setDone(true);
      toast.success('Account activated. You can now log in.');
      setTimeout(() => router.push('/login'), 1500);
    } catch (err) {
      toast.error(getErr(err, 'Activation failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center
                    bg-gradient-to-br from-sky-50 via-white to-emerald-50/60 px-6 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-6">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-lg shadow-sky-500/25">
            {done ? <CheckCircle2 className="h-7 w-7" /> : error ? <AlertTriangle className="h-7 w-7" /> : <ShieldCheck className="h-7 w-7" />}
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 tracking-tight">
            {done ? 'Account activated' : error ? 'Activation failed' : 'Activate your account'}
          </h1>
          {fullName && !done && !error && (
            <p className="mt-1 text-sm text-slate-500 text-center">
              Welcome, <strong>{fullName}</strong>. Choose your username and password to continue.
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-card p-6">
          {checking ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
              <span className="text-sm text-slate-500">Verifying link…</span>
            </div>
          ) : error ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-100">
                {error}
              </div>
              <button
                onClick={() => router.push('/login')}
                className="w-full rounded-xl border-2 border-slate-200 text-slate-600 font-semibold text-sm py-2.5
                           hover:border-sky-400 hover:text-sky-700 transition"
              >
                Go to login
              </button>
            </div>
          ) : done ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
                Your account is ready. Redirecting to login…
              </div>
              <button
                onClick={() => router.push('/login')}
                className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 text-white font-semibold text-sm py-3 shadow-lg shadow-sky-500/20"
              >
                Continue to login
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    pattern="[a-zA-Z0-9_.-]+"
                    minLength={3}
                    maxLength={30}
                    className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 py-2.5 text-sm
                               text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Letters, numbers, dot, dash, underscore.</p>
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
                  <button type="button" onClick={() => setShow((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">
                  Confirm Password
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
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 rounded-xl
                           bg-gradient-to-r from-sky-500 to-emerald-500
                           hover:from-sky-600 hover:to-emerald-600
                           active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed
                           text-white font-semibold text-sm py-3
                           shadow-lg shadow-sky-500/20 transition-all"
              >
                {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Activating…</> : 'Activate Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}