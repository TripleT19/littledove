import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { ResetPasswordForm } from './reset-password-form';

/* Fallback shown while the token + email query stream in.
   Must be synchronous and deterministic — no Date.now(), no fetch(). */
function ResetPasswordFallback() {
  return (
    <div className="h-screen w-screen overflow-hidden flex items-center justify-center
                    bg-gradient-to-br from-sky-50 via-white to-emerald-50/60 px-4">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
        <span className="text-sm text-slate-500">Loading…</span>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetPasswordFallback />}>
      <ResetPasswordForm />
    </Suspense>
  );
}