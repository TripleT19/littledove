'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { api, getErr } from '@/lib/api';
import { saveAuth } from '@/lib/auth';
import { toast } from 'sonner';
import {
  User as UserIcon, Lock, Loader2, Eye, EyeOff, ArrowRight,
  ShieldCheck, Fingerprint, AlertTriangle, Mail, KeyRound, X, CheckCircle2,
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [year, setYear] = useState<number | null>(null);

  /* Forgot password modal */
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotDevLink, setForgotDevLink] = useState<string | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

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
      const { data } = await api.post('/auth/forgot-password', { email: forgotEmail.trim() });
      setForgotSent(true);
      if (data.reset_link) setForgotDevLink(data.reset_link);
      toast.success('Reset link sent to your email.');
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
    setForgotDevLink(null);
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex items-center justify-center
                    bg-gradient-to-br from-sky-50 via-white to-emerald-50/60 relative">

      {/* Decorative blobs */}
      <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl" />
      <div className="absolute -bottom-40 -right-40 h-[26rem] w-[26rem] rounded-full bg-emerald-200/40 blur-3xl" />

      {/* Grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            'linear-gradient(#0f172a 1px, transparent 1px), linear-gradient(90deg, #0f172a 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />

      <div className="relative w-full max-w-sm px-4">

        {/* ── Brand ── */}
        <div className="flex flex-col items-center mb-4">
          <div className="relative h-14 w-14">
            <Image
              src="/logo.png"
              alt="Little Dove"
              fill
              sizes="56px"
              priority
              className="object-contain drop-shadow-lg"
            />
          </div>
          <h1 className="mt-2.5 text-xl font-bold text-slate-900 tracking-tight">
            Little Dove
          </h1>
          <p className="text-[9px] uppercase tracking-[0.25em] text-slate-400 font-semibold mt-0.5">
            Multi-Service System
          </p>
        </div>

        {/* ── Trust strip ── */}
        <div className="flex items-center justify-center gap-3 mb-3 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3 w-3 text-emerald-500" /> Encrypted
          </span>
          <span className="h-2.5 w-px bg-slate-200" />
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3 text-sky-500" /> Secure
          </span>
          <span className="h-2.5 w-px bg-slate-200" />
          <span className="inline-flex items-center gap-1">
            <Fingerprint className="h-3 w-3 text-purple-500" /> Verified
          </span>
        </div>

        {/* ── Login card ── */}
        <div className="rounded-2xl bg-white/85 backdrop-blur-sm border border-white/60 shadow-xl shadow-sky-500/5 p-5">
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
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
                  className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-3 py-2 text-sm
                             text-slate-800 placeholder:text-slate-400 placeholder:text-xs
                             focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 hover:underline transition"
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
                  className="w-full rounded-xl border-2 border-slate-200 bg-white pl-9 pr-9 py-2 text-sm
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
                         text-white font-semibold text-sm py-2.5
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
        </div>

        {/* ── Compact security notice ── */}
        <div className="mt-3 rounded-xl border border-amber-200/70 bg-amber-50/80 p-2.5 flex items-start gap-2">
          <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700 ring-1 ring-amber-200">
            <ShieldCheck className="h-3 w-3" />
          </div>
          <p className="text-[10.5px] text-amber-900/90 leading-snug">
            <strong className="text-amber-950">Secure Little Dove system.</strong>{' '}
            Activity is logged. <strong className="text-amber-950">Never share your credentials</strong>{' '}
            — we will never ask for your password.
          </p>
        </div>

        {/* ── Footer ── */}
        <div className="mt-3 flex items-center justify-center gap-2 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
            Online
          </span>
          <span className="h-2.5 w-px bg-slate-200" />
          <span>256-bit TLS</span>
          <span className="h-2.5 w-px bg-slate-200" />
          <span>{year ? `© ${year}` : '©'} Little Dove</span>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
         FORGOT PASSWORD MODAL
         ═══════════════════════════════════════════════════════════ */}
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
                <h4 className="text-sm font-bold text-slate-900 mb-1">
                  Check your inbox
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  If <strong className="text-slate-700">{forgotEmail}</strong> is registered,
                  you'll receive an email with a link to reset your password.
                  The link expires in 60 minutes.
                </p>

                {forgotDevLink && (
                  <div className="mt-3 rounded-lg bg-sky-50 p-2.5 text-left ring-1 ring-sky-100">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-sky-700 mb-1">
                      Dev link (local only)
                    </div>
                    <a
                      href={forgotDevLink}
                      className="text-[10px] text-sky-700 break-all hover:underline font-mono"
                    >
                      {forgotDevLink}
                    </a>
                  </div>
                )}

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
    </div>
  );
}