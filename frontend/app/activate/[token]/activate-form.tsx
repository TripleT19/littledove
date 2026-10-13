'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, getErr } from '@/lib/api';
import { toast } from 'sonner';
import { AuthShell } from '@/components/AuthShell';
import {
  Loader2, User as UserIcon, Lock, Eye, EyeOff,
  CheckCircle2, AlertTriangle, ArrowRight, ShieldCheck,
} from 'lucide-react';

export function ActivateForm() {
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
    if (!token) {
      setError('This activation link is missing required information.');
      setChecking(false);
      return;
    }
    (async () => {
      try {
        const { data } = await api.get('/auth/check-activation', { params: { token } });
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
      setTimeout(() => router.push('/login'), 1800);
    } catch (err) {
      toast.error(getErr(err, 'Activation failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthShell>
      {checking ? (
        <div className="flex flex-col items-center gap-2.5 py-5">
          <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
          <span className="text-[11px] text-slate-500">Verifying link…</span>
        </div>
      ) : error ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-red-50 text-red-600 ring-1 ring-red-100">
              <AlertTriangle className="h-3.5 w-3.5" />
            </div>
            <h3 className="text-[13px] font-bold text-slate-900">Activation failed</h3>
          </div>
          <div className="rounded-lg bg-red-50 p-2.5 text-[11px] text-red-700 ring-1 ring-red-100 leading-relaxed">
            {error}
          </div>
          <button
            onClick={() => router.push('/login')}
            className="w-full rounded-xl border-2 border-slate-200 text-slate-600 font-semibold text-[12px] py-2 hover:border-sky-400 hover:text-sky-700 transition"
          >
            Back to login
          </button>
        </div>
      ) : done ? (
        <div className="text-center py-3">
          <div className="mx-auto mb-2.5 grid h-11 w-11 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h4 className="text-[13px] font-bold text-slate-900 mb-0.5">Account activated</h4>
          <p className="text-[11px] text-slate-500">Redirecting to login…</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-3">
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[13px] font-bold text-slate-900 leading-tight">Activate your account</h3>
              {fullName && (
                <p className="text-[10px] text-slate-500 truncate">
                  Welcome, <strong className="text-slate-700">{fullName}</strong>
                </p>
              )}
            </div>
          </div>

          <form onSubmit={submit} className="space-y-2.5">
            <div>
              <label className="block text-[9.5px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Username
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  pattern="[a-zA-Z0-9_.-]+"
                  minLength={3}
                  maxLength={30}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-3 py-2 text-[13px]
                             text-slate-800 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
              </div>
              <p className="mt-0.5 text-[9.5px] text-slate-500">Letters, numbers, dot, dash, underscore.</p>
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
                Confirm Password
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
                <><Loader2 className="h-4 w-4 animate-spin" /> Activating…</>
              ) : (
                <>Activate Account <ArrowRight className="h-4 w-4" /></>
              )}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}