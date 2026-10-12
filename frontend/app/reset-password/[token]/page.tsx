'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { api, getErr } from '@/lib/api';
import { toast } from 'sonner';
import { Loader2, Lock, Eye, EyeOff, CheckCircle2, AlertTriangle, KeyRound } from 'lucide-react';

export default function ResetPasswordPage() {
  const params = useParams();
  const search = useSearchParams();
  const router = useRouter();
  const token = String(params?.token || '');
  const email = search?.get('email') || '';

  const [checking, setChecking] = useState(true);
  const [valid, setValid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token || !email) {
      setError('This reset link is missing required information.');
      setChecking(false);
      return;
    }
    (async () => {
      try {
        const { data } = await api.post('/auth/check-reset-token', { token, email });
        if (data.valid) {
          setValid(true);
          setFullName(data.full_name || '');
        } else {
          setError(data.error || 'Invalid reset link.');
        }
      } catch (e) {
        setError(getErr(e, 'This reset link is invalid or has expired.'));
      } finally {
        setChecking(false);
      }
    })();
  }, [token, email]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return toast.error('Password must be at least 6 characters.');
    if (password !== confirm) return toast.error('Passwords do not match.');

    setSaving(true);
    try {
      await api.post('/auth/reset-password', {
        email,
        token,
        password,
        password_confirmation: confirm,
      });
      setDone(true);
      toast.success('Password reset successfully.');
      setTimeout(() => router.push('/login'), 2000);
    } catch (err) {
      toast.error(getErr(err, 'Failed to reset password'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex items-center justify-center
                    bg-gradient-to-br from-sky-50 via-white to-emerald-50/60 px-4 relative">
      <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl" />
      <div className="absolute -bottom-40 -right-40 h-[26rem] w-[26rem] rounded-full bg-emerald-200/40 blur-3xl" />

      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center mb-5">
          <div className="relative h-14 w-14">
            <Image src="/logo.png" alt="Little Dove" fill sizes="56px" priority className="object-contain" />
          </div>
          <h1 className="mt-2.5 text-xl font-bold text-slate-900">Little Dove</h1>
          <p className="text-[9px] uppercase tracking-[0.25em] text-slate-400 font-semibold mt-0.5">
            Reset Password
          </p>
        </div>

        <div className="rounded-2xl bg-white/85 backdrop-blur-sm border border-white/60 shadow-xl shadow-sky-500/5 p-5">
          {checking ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
              <span className="text-xs text-slate-500">Verifying link…</span>
            </div>
          ) : error ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700 ring-1 ring-red-100 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                onClick={() => router.push('/login')}
                className="w-full rounded-xl border-2 border-slate-200 text-slate-600 font-semibold text-sm py-2.5 hover:border-sky-400 hover:text-sky-700 transition"
              >
                Back to login
              </button>
            </div>
          ) : done ? (
            <div className="text-center py-4">
              <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">Password updated</h4>
              <p className="text-xs text-slate-500">Redirecting to login…</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-4">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-sm">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Set a new password</h3>
                  {fullName && <p className="text-[11px] text-slate-500">Hi {fullName}</p>}
                </div>
              </div>

              <form onSubmit={submit} className="space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type={show ? 'text' : 'password'}
                      required
                      autoFocus
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-9 py-2 text-sm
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
                  <p className="mt-1 text-[10px] text-slate-500">At least 6 characters.</p>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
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
                      className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-3 py-2 text-sm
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
                             text-white font-semibold text-sm py-2.5
                             shadow-lg shadow-sky-500/25 transition-all"
                >
                  {saving ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
                  ) : (
                    <>Reset Password</>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}