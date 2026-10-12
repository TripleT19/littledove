import { Suspense } from 'react';
import InvoiceView from './InvoiceView';

export default function InvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen grid place-items-center bg-slate-100">
          <div className="flex flex-col items-center gap-3">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-sky-500 border-t-transparent" />
            <span className="text-xs text-slate-500">Loading invoice…</span>
          </div>
        </div>
      }
    >
      <InvoiceView />
    </Suspense>
  );
}