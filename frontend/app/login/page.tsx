'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getErr } from '@/lib/api';
import { saveAuth } from '@/lib/auth';
import { toast } from 'sonner';
import { AuthShell } from '@/components/AuthShell';
import {
  User as UserIcon, Lock, Loader2, Eye, EyeOff, ArrowRight,
  Mail, KeyRound, X, CheckCircle2,
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { identifier, password });
      saveAuth(data.token, data.user);

      if (data.must_change_password) {
        toast.success('Please choose a new password to continue.');
        router.push('/change-password');
        return;
      }

      toast.success(`Welcome back, ${data.user.full_name}`);
      router.push('/dashboard');
    } catch (err) {
      toast.error(getErr(err, 'Invalid credentials'));
    } finally {
      setLoading(false);
    }
  };

  const submitForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return toast.error('Enter your email address.');
    setForgotLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: forgotEmail.trim() });
      setForgotSent(true);
      toast.success('If that email is registered, a reset link has been sent.');
    } catch (err) {
      toast.error(getErr(err, 'Failed to send reset link'));
    } finally {
      setForgotLoading(false);
    }
  };

  const closeForgot = () => {
    setForgotOpen(false);
    setForgotEmail('');
    setForgotSent(false);
  };

  return (
    <>
      <AuthShell>
        <form onSubmit={submit} className="space-y-2.5">
          <div>
            <label className="block text-[9.5px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Username or Email
            </label>
            <div className="relative">
              <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="chef.amina or you@littledove.com"
                className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-3 py-2 text-[13px]
                           text-slate-800 placeholder:text-slate-400 placeholder:text-[11px]
                           focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[9.5px] font-bold text-slate-600 uppercase tracking-wider">
                Password
              </label>
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-[10px] font-semibold text-sky-600 hover:text-sky-700 hover:underline transition"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-9 py-2 text-[13px]
                           text-slate-800 placeholder:text-slate-400
                           focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl
                       bg-gradient-to-r from-sky-500 to-emerald-500
                       hover:from-sky-600 hover:to-emerald-600
                       active:scale-[0.99]
                       disabled:opacity-60 disabled:cursor-not-allowed
                       text-white font-semibold text-[13px] py-2
                       shadow-lg shadow-sky-500/25
                       focus:outline-none focus:ring-4 focus:ring-sky-200
                       transition-all"
          >
            {loading ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</>
            ) : (
              <>Sign In <ArrowRight className="h-4 w-4" /></>
            )}
          </button>
        </form>
      </AuthShell>

      {/* FORGOT PASSWORD MODAL */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={(e) => { if (e.target === e.currentTarget) closeForgot(); }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl animate-fade-up">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-sm">
                  <KeyRound className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Reset Password</h3>
              </div>
              <button
                onClick={closeForgot}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!forgotSent ? (
              <>
                <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                  Enter the email registered with your account and we'll send
                  you a link to reset your password.
                </p>
                <form onSubmit={submitForgot} className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="email"
                        required
                        autoFocus
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="you@littledove.com"
                        className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-3 py-2 text-sm
                                   text-slate-800 placeholder:text-slate-400
                                   focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full flex items-center justify-center gap-2 rounded-xl
                               bg-gradient-to-r from-sky-500 to-emerald-500
                               hover:from-sky-600 hover:to-emerald-600
                               active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed
                               text-white font-semibold text-sm py-2.5
                               shadow-lg shadow-sky-500/25 transition-all"
                  >
                    {forgotLoading ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</>
                    ) : (
                      <><Mail className="h-4 w-4" /> Send reset link</>
                    )}
                  </button>
                </form>

                <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-[10.5px] text-slate-500 ring-1 ring-slate-100">
                  If your account doesn't have an email on file, ask your
                  administrator to reset your password.
                </div>
              </>
            ) : (
              <div className="text-center py-2">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-900 mb-1">Check your inbox</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  If <strong className="text-slate-700">{forgotEmail}</strong> is registered,
                  you'll receive an email with a link to reset your password.
                  The link expires in 60 minutes.
                </p>
                <button
                  onClick={closeForgot}
                  className="mt-4 w-full rounded-xl border-2 border-slate-200 text-slate-700 font-semibold text-sm py-2.5 hover:border-sky-400 hover:text-sky-700 transition"
                >
                  Back to login
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}