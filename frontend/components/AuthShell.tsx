'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { ShieldCheck, Lock, Fingerprint } from 'lucide-react';

interface AuthShellProps {
  children: React.ReactNode;
}

/**
 * Shared outer shell for every public auth screen (login, activate,
 * reset-password, change-password). Renders:
 *   • branded header (logo + system name + tagline)
 *   • trust strip
 *   • the caller's card content (children)
 *   • security notice
 *   • footer
 *
 * Keeps every auth page visually identical without duplicating chrome.
 */
export function AuthShell({ children }: AuthShellProps) {
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex items-center justify-center
                    bg-gradient-to-br from-sky-50 via-white to-emerald-50/60 relative py-8 px-4">

      {/* Decorative blobs */}
      <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 h-[26rem] w-[26rem] rounded-full bg-emerald-200/40 blur-3xl pointer-events-none" />

      {/* Grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(#0f172a 1px, transparent 1px), linear-gradient(90deg, #0f172a 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />

      <div className="relative w-full max-w-sm">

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

        {/* ── Card content ── */}
        <div className="rounded-2xl bg-white/85 backdrop-blur-sm border border-white/60 shadow-xl shadow-sky-500/5 p-5">
          {children}
        </div>

        {/* ── Security notice ── */}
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
    </div>
  );
}