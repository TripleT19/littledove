import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { ActivateForm } from './activate-form';

/* Fallback shown while the token streams in. Must be synchronous
   and deterministic — no Math.random(), Date.now(), or fetch(). */
function ActivateFallback() {
  return (
    <div className="min-h-screen w-screen flex items-center justify-center
                    bg-gradient-to-br from-sky-50 via-white to-emerald-50/60 px-6 py-10">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
        <span className="text-sm text-slate-500">Loading activation…</span>
      </div>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <Suspense fallback={<ActivateFallback />}>
      <ActivateForm />
    </Suspense>
  );
}