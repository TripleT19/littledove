'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ══════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════ */

type Variant = 'danger' | 'success' | 'primary' | 'warning' | 'info';

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: Variant;
}

interface AlertOptions {
  title: string;
  message?: string;
  variant?: Variant;
  buttonLabel?: string;
}

interface DialogState {
  type: 'confirm' | 'alert';
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: Variant;
  buttonLabel?: string;
  resolve: (v: boolean) => void;
}

interface Ctx {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  alert: (opts: AlertOptions) => Promise<void>;
}

const DialogCtx = createContext<Ctx | null>(null);

/* ══════════════════════════════════════════════════════════════
   HOOK
   ══════════════════════════════════════════════════════════════ */

export function useDialog(): Ctx {
  const ctx = useContext(DialogCtx);
  if (!ctx) {
    throw new Error('useDialog must be used inside <DialogProvider>');
  }
  return ctx;
}

/* ══════════════════════════════════════════════════════════════
   PROVIDER
   ══════════════════════════════════════════════════════════════ */

export function DialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DialogState | null>(null);

  const confirm = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setState({
          type: 'confirm',
          title: opts.title,
          message: opts.message,
          confirmLabel: opts.confirmLabel ?? 'Confirm',
          cancelLabel: opts.cancelLabel ?? 'Cancel',
          variant: opts.variant ?? 'primary',
          resolve,
        });
      }),
    [],
  );

  const alert = useCallback(
    (opts: AlertOptions) =>
      new Promise<void>((resolve) => {
        setState({
          type: 'alert',
          title: opts.title,
          message: opts.message,
          variant: opts.variant ?? 'primary',
          buttonLabel: opts.buttonLabel ?? 'OK',
          resolve: () => resolve(),
        });
      }),
    [],
  );

  const close = (result: boolean) => {
    if (state) {
      state.resolve(result);
      setState(null);
    }
  };

  return (
    <DialogCtx.Provider value={{ confirm, alert }}>
      {children}
      {state && (
        <Dialog
          state={state}
          onConfirm={() => close(true)}
          onCancel={() => close(false)}
        />
      )}
    </DialogCtx.Provider>
  );
}

/* ══════════════════════════════════════════════════════════════
   DIALOG
   ══════════════════════════════════════════════════════════════ */

function Dialog({
  state,
  onConfirm,
  onCancel,
}: {
  state: DialogState;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Enter' && state.type === 'alert') onConfirm();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onCancel, onConfirm, state.type]);

  const meta = variantMeta(state.variant ?? 'primary');
  const Icon = meta.icon;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-4">
          <div className="flex items-start gap-4">
            <div
              className={cn(
                'grid h-12 w-12 shrink-0 place-items-center rounded-xl ring-1',
                meta.iconBg,
                meta.iconRing,
                meta.iconColor,
              )}
            >
              <Icon className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <h3
                id="dialog-title"
                className="text-[16px] font-extrabold text-slate-900 leading-tight"
              >
                {state.title}
              </h3>
              {state.message && (
                <p className="mt-1.5 text-[13px] text-slate-600 leading-relaxed whitespace-pre-line">
                  {state.message}
                </p>
              )}
            </div>
            <button
              onClick={onCancel}
              className="shrink-0 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="px-6 pb-5 pt-1 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          {state.type === 'confirm' && (
            <button onClick={onCancel} className="btn-outline w-full sm:w-auto">
              {state.cancelLabel ?? 'Cancel'}
            </button>
          )}
          <button
            onClick={onConfirm}
            className={cn('w-full sm:w-auto', meta.buttonClass)}
            autoFocus
          >
            {state.type === 'alert'
              ? state.buttonLabel ?? 'OK'
              : state.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   VARIANTS
   ══════════════════════════════════════════════════════════════ */

function variantMeta(variant: Variant) {
  switch (variant) {
    case 'danger':
      return {
        icon: AlertTriangle,
        iconBg: 'bg-rose-50',
        iconRing: 'ring-rose-100',
        iconColor: 'text-rose-600',
        buttonClass: 'btn-danger',
      };
    case 'success':
      return {
        icon: CheckCircle2,
        iconBg: 'bg-emerald-50',
        iconRing: 'ring-emerald-100',
        iconColor: 'text-emerald-600',
        buttonClass: 'btn-success',
      };
    case 'warning':
      return {
        icon: AlertCircle,
        iconBg: 'bg-amber-50',
        iconRing: 'ring-amber-100',
        iconColor: 'text-amber-600',
        buttonClass: 'btn-primary',
      };
    case 'info':
      return {
        icon: Info,
        iconBg: 'bg-sky-50',
        iconRing: 'ring-sky-100',
        iconColor: 'text-sky-600',
        buttonClass: 'btn-primary',
      };
    case 'primary':
    default:
      return {
        icon: HelpCircle,
        iconBg: 'bg-sky-50',
        iconRing: 'ring-sky-100',
        iconColor: 'text-sky-600',
        buttonClass: 'btn-primary',
      };
  }
}