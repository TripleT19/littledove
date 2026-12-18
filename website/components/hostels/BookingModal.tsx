'use client';

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ElementType,
  type ReactNode,
} from 'react';

import { createPortal } from 'react-dom';

import {
  X,
  Loader2,
  AlertCircle,
  Clock,
  Mail,
  CalendarDays,
  GraduationCap,
  CreditCard,
  Lock,
  ShieldCheck,
  Sparkles,
  KeyRound,
  RefreshCw,
  ArrowRight,
  BedDouble,
  User,
  Phone,
  Coins,
  Upload,
  MessageCircle,
  FileCheck,
  Timer,
} from 'lucide-react';

import Link from 'next/link';

import {
  submitHostelBooking,
  initiateBookingPayment,
  uploadPaymentProof,
  getPublicSettings,
} from '@/lib/api';

import { cn, fmtMoney } from '@/lib/utils';

import type {
  HostelRoom,
  BookingResponse,
  HostelBookingPaymentMethod,
} from '@/lib/types';

/* ============================================================
   PROPS AND TYPES
   ============================================================ */

interface Props {
  open: boolean;
  onClose: () => void;
  hostelSlug: string;
  hostelName: string;
  rooms: HostelRoom[];
  preselectedRoomId?: number | null;
}

type State =
  | 'loading'
  | 'form'
  | 'creating'
  | 'redirecting'
  | 'reserved_online'
  | 'reserved_manual'
  | 'uploading'
  | 'receipt_uploaded';

interface Settings {
  online: boolean;
  minMonths: number;
  minAbsolute: number;
  maxMonths: number;
  whatsapp: string;
  expiryDays: number;
}

const FALLBACK_SETTINGS: Settings = {
  online: true,
  minMonths: 1,
  minAbsolute: 0,
  maxMonths: 4,
  whatsapp: '',
  expiryDays: 7,
};

/* ============================================================
   SETTINGS HELPERS
   ============================================================ */

function parseNumber(
  value: unknown,
  fallback: number,
): number {
  if (
    value === undefined ||
    value === null ||
    value === ''
  ) {
    return fallback;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : fallback;
}

function parsePositiveNumber(
  value: unknown,
  fallback: number,
): number {
  const parsed = parseNumber(value, fallback);

  return parsed > 0 ? parsed : fallback;
}

function parseNonNegativeNumber(
  value: unknown,
  fallback: number,
): number {
  const parsed = parseNumber(value, fallback);

  return parsed >= 0 ? parsed : fallback;
}

function parseSettings(raw: any): Settings {
  const minMonths = parsePositiveNumber(
    raw?.min_payment_months,
    FALLBACK_SETTINGS.minMonths,
  );

  const maxMonths = Math.max(
    minMonths,
    parsePositiveNumber(
      raw?.max_payment_months,
      FALLBACK_SETTINGS.maxMonths,
    ),
  );

  const onlineValue = raw?.online_payments_enabled;

  return {
    online:
      onlineValue === undefined ||
      onlineValue === null
        ? FALLBACK_SETTINGS.online
        : !['0', 'false', 'off', 'no'].includes(
            String(onlineValue).toLowerCase(),
          ),

    minMonths,

    minAbsolute: parseNonNegativeNumber(
      raw?.min_payment_absolute,
      FALLBACK_SETTINGS.minAbsolute,
    ),

    maxMonths,

    whatsapp: String(
      raw?.payment_proof_whatsapp ??
        FALLBACK_SETTINGS.whatsapp,
    ),

    expiryDays: Math.max(
      1,
      Math.floor(
        parsePositiveNumber(
          raw?.booking_expiry_days,
          FALLBACK_SETTINGS.expiryDays,
        ),
      ),
    ),
  };
}

/* ============================================================
   AMOUNT HELPERS
   ============================================================ */

function normaliseAmount(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  const cleaned = String(value ?? '')
    .replace(/,/g, '')
    .replace(/[^\d.-]/g, '')
    .trim();

  if (!cleaned) return 0;

  const parsed = Number(cleaned);

  return Number.isFinite(parsed) ? parsed : 0;
}

function calculateMinimum(
  rate: number,
  settings: Settings,
): number {
  // The absolute setting is an additional floor, not a replacement
  // for the room's configured minimum number of months.
  return Math.round(
    Math.max(rate * settings.minMonths, settings.minAbsolute),
  );
}

function calculateMaximum(
  rate: number,
  settings: Settings,
): number {
  return Math.round(
    rate * Math.max(settings.maxMonths, settings.minMonths),
  );
}

function getMinimumPaymentMessage(
  minAmount: number,
  settings: Settings,
): string {
  const monthLabel =
    settings.minMonths === 1 ? 'month' : 'months';

  return `The minimum payment is ${fmtMoney(minAmount)} (at least ${settings.minMonths} ${monthLabel}).`;
}

function getMaximumPaymentMessage(
  maxAmount: number,
): string {
  return `The maximum payment allowed by the administrator is ${fmtMoney(maxAmount)}.`;
}

/* ============================================================
   ERROR HANDLING
   ============================================================ */

function getBookingErrorMessage(
  err: any,
  minAmount: number,
  maxAmount: number,
  settings: Settings,
): string {
  const data = err?.response?.data;

  const backendMessage =
    data?.errors?.payment_amount?.[0] ??
    data?.errors?.paymentAmount?.[0] ??
    data?.error ??
    data?.message ??
    err?.message ??
    '';

  const message = String(backendMessage);

  if (
    /minimum payment|minimum.*amount|payment.*minimum|at least.*payment/i.test(
      message,
    )
  ) {
    return getMinimumPaymentMessage(
      minAmount,
      settings,
    );
  }

  if (
    /maximum payment|maximum.*amount|payment.*maximum/i.test(
      message,
    )
  ) {
    return getMaximumPaymentMessage(maxAmount);
  }

  return message || 'Something went wrong. Please try again.';
}

/* ============================================================
   WHATSAPP URL
   ============================================================ */

function createWhatsAppUrl(
  message: string,
  phone: string,
): string | null {
  const digits = phone.replace(/\D/g, '');

  if (!digits) return null;

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/* ============================================================
   MAIN BOOKING MODAL
   ============================================================ */

export function BookingModal({
  open,
  onClose,
  hostelSlug,
  hostelName,
  rooms,
  preselectedRoomId,
}: Props) {
  const [mounted, setMounted] = useState(false);

  const [state, setState] = useState<State>('loading');

  const [error, setError] = useState('');

  const [booking, setBooking] =
    useState<BookingResponse | null>(null);

  const [settings, setSettings] =
    useState<Settings>(FALLBACK_SETTINGS);

  const [roomId, setRoomId] =
    useState<number | null>(null);

  const [amount, setAmount] =
    useState<number | ''>('');

  /* AVAILABLE ROOMS */

  const availableRooms = useMemo(
    () =>
      rooms.filter(
        (room) => room.available_beds > 0,
      ),
    [rooms],
  );

  /* SELECTED ROOM */

  const selectedRoom =
    availableRooms.find(
      (room) => room.id === roomId,
    ) ?? availableRooms[0];

  const rate = selectedRoom?.price_per_month ?? 0;

  /* PAYMENT LIMITS */

  const minAmount = calculateMinimum(rate, settings);
  const maxAmount = calculateMaximum(rate, settings);
  const amountNum = normaliseAmount(amount);

  /* PAYMENT COVERAGE */

  const fullMonths =
    rate > 0 ? Math.floor(amountNum / rate) : 0;

  const partialRemainder =
    rate > 0
      ? Math.max(
          0,
          round2(amountNum - fullMonths * rate),
        )
      : 0;

  const hasPartial = partialRemainder > 0.009;

  const lastMonthBalance =
    hasPartial && rate > 0
      ? round2(rate - partialRemainder)
      : 0;

  /* MOUNT FLAG */

  useEffect(() => {
    setMounted(true);
  }, []);

  /* BODY SCROLL LOCK */

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  /* FETCH ADMIN SETTINGS */

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function loadSettings() {
      setState('loading');
      setError('');
      setBooking(null);
      setSettings(FALLBACK_SETTINGS);

      setRoomId(
        preselectedRoomId ??
          availableRooms[0]?.id ??
          null,
      );

      setAmount('');

      try {
        const raw = await getPublicSettings();

        if (cancelled) return;

        setSettings(parseSettings(raw));
      } catch (err) {
        console.error(
          'Could not load public payment settings:',
          err,
        );

        if (!cancelled) {
          setSettings(FALLBACK_SETTINGS);
        }
      } finally {
        if (!cancelled) {
          setState('form');
        }
      }
    }

    loadSettings();

    return () => {
      cancelled = true;
    };
  }, [open, preselectedRoomId, availableRooms]);

  /* AUTO-FILL PAYMENT WHEN ROOM OR SETTINGS CHANGE */

  useEffect(() => {
    if (!selectedRoom) return;

    const minimum = calculateMinimum(
      selectedRoom.price_per_month,
      settings,
    );

    const maximum = calculateMaximum(
      selectedRoom.price_per_month,
      settings,
    );

    setAmount((current) => {
      if (current === '') {
        return minimum;
      }

      const currentAmount = normaliseAmount(current);

      if (
        currentAmount < minimum ||
        currentAmount > maximum
      ) {
        return minimum;
      }

      return current;
    });
  }, [
    selectedRoom?.id,
    selectedRoom?.price_per_month,
    settings.minMonths,
    settings.minAbsolute,
    settings.maxMonths,
  ]);

  /* ESCAPE KEY */

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  /* ==========================================================
     SUBMIT BOOKING
     ========================================================== */

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError('');

    if (!selectedRoom) {
      setError('No rooms available right now.');
      return;
    }

    const enteredAmount = normaliseAmount(amount);
    const minimumAmount = normaliseAmount(minAmount);
    const maximumAmount = normaliseAmount(maxAmount);

    if (
      !Number.isFinite(enteredAmount) ||
      enteredAmount <= 0
    ) {
      setError('Please enter a valid payment amount.');
      return;
    }

    /*
     * IMPORTANT:
     * Minimum and maximum are inclusive.
     *
     * MWK 50,000 is accepted when the minimum is
     * MWK 50,000.
     */

    if (enteredAmount < minimumAmount) {
      setError(
        getMinimumPaymentMessage(
          minimumAmount,
          settings,
        ),
      );
      return;
    }

    if (enteredAmount > maximumAmount) {
      setError(
        getMaximumPaymentMessage(maximumAmount),
      );
      return;
    }

    setState('creating');

    const formData = new FormData(event.currentTarget);

    /*
     * Determine the payment method from the latest
     * public settings loaded from the backend.
     *
     * Online enabled  -> online
     * Online disabled -> manual
     */

    const paymentMethod: HostelBookingPaymentMethod =
      settings.online ? 'online' : 'manual';

    try {
      const res = await submitHostelBooking({
        full_name: String(
          formData.get('full_name') ?? '',
        ).trim(),

        email: String(
          formData.get('email') ?? '',
        ).trim(),

        phone: String(
          formData.get('phone') ?? '',
        ).trim(),

        hostel_slug: hostelSlug,

        room_id: selectedRoom.id,

        check_in:
          String(
            formData.get('check_in') ?? '',
          ).trim() || undefined,

        payment_amount: enteredAmount,

        /*
         * THIS IS THE IMPORTANT FIX.
         * The backend now receives payment_method.
         */
        payment_method: paymentMethod,

        message:
          String(
            formData.get('message') ?? '',
          ).trim() || undefined,

        _hp: String(formData.get('_hp') ?? ''),
      });

      setBooking(res);

      /*
       * Use the method saved by the backend where available.
       * The settings value is the fallback for older responses.
       */

      const method =
        res.payment_method ?? paymentMethod;

      if (
        method === 'manual' ||
        !res.checkout_available
      ) {
        setState('reserved_manual');
        return;
      }

      setState('redirecting');

      const { checkout_url } =
        await initiateBookingPayment(res.id);

      if (!checkout_url) {
        throw new Error(
          'The payment provider did not return a checkout link.',
        );
      }

      window.location.href = checkout_url;
    } catch (err: any) {
      setState('form');

      setError(
        getBookingErrorMessage(
          err,
          minimumAmount,
          maximumAmount,
          settings,
        ),
      );
    }
  }

  /* RETRY ONLINE PAYMENT */

  async function handlePayNow() {
    if (!booking?.id) return;

    setState('redirecting');
    setError('');

    try {
      const { checkout_url } =
        await initiateBookingPayment(booking.id);

      if (!checkout_url) {
        throw new Error(
          'The payment provider did not return a checkout link.',
        );
      }

      window.location.href = checkout_url;
    } catch (err: any) {
      setState('reserved_online');

      setError(
        err?.response?.data?.error ??
          err?.response?.data?.message ??
          err?.message ??
          'Could not start payment. Please try again.',
      );
    }
  }

  /* UPLOAD PAYMENT RECEIPT */

  async function handleUpload(
    file: File,
    note: string,
  ) {
    if (!booking?.access_token) return;

    setState('uploading');
    setError('');

    try {
      await uploadPaymentProof(
        booking.access_token,
        file,
        note,
      );

      setState('receipt_uploaded');
    } catch (err: any) {
      setState('reserved_manual');

      setError(
        err?.response?.data?.error ??
          err?.response?.data?.message ??
          err?.message ??
          'Upload failed. Please try again.',
      );
    }
  }

  /* RENDER */

  if (!mounted || !open) {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-stretch sm:items-center justify-center p-0 sm:p-4">
      {/* BACKDROP */}

      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
      />

      {/* MODAL */}

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Reserve a bed at ${hostelName}`}
        className="relative w-full max-w-5xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-full sm:max-h-[92vh]"
      >
        {/* HEADER */}

        <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-slate-100 bg-white/95 backdrop-blur z-10">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.18em] text-sky-700 font-bold">
              Reserve a bed
            </div>

            <div className="text-[15px] font-extrabold text-slate-900 truncate">
              {hostelName}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 transition"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* BODY */}

        <div className="flex-1 overflow-y-auto">
          {state === 'loading' && <LoadingPanel />}

          {state === 'redirecting' && (
            <RedirectingPanel />
          )}

          {state === 'reserved_online' && booking && (
            <ReservedOnlinePanel
              booking={booking}
              onPay={handlePayNow}
              error={error}
            />
          )}

          {(
            state === 'reserved_manual' ||
            state === 'uploading' ||
            state === 'receipt_uploaded'
          ) &&
            booking && (
              <ReservedManualPanel
                booking={booking}
                state={state}
                error={error}
                whatsapp={settings.whatsapp}
                expiryDays={settings.expiryDays}
                onUpload={handleUpload}
              />
            )}

          {(state === 'form' || state === 'creating') && (
            <FormPanel
              rooms={availableRooms}
              selectedRoom={selectedRoom}
              onRoomChange={setRoomId}
              amount={amount}
              setAmount={setAmount}
              minAmount={minAmount}
              maxAmount={maxAmount}
              rate={rate}
              minMonths={settings.minMonths}
              maxMonths={settings.maxMonths}
              fullMonths={fullMonths}
              hasPartial={hasPartial}
              partialRemainder={partialRemainder}
              lastMonthBalance={lastMonthBalance}
              error={error}
              submitting={state === 'creating'}
              onSubmit={handleSubmit}
              online={settings.online}
              expiryDays={settings.expiryDays}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ============================================================
   LOADING PANEL
   ============================================================ */

function LoadingPanel() {
  return (
    <div className="p-12 text-center">
      <Loader2 className="mx-auto h-8 w-8 animate-spin text-sky-500" />

      <p className="mt-4 text-sm text-slate-500">
        Preparing booking form…
      </p>
    </div>
  );
}

/* ============================================================
   FORM PANEL
   ============================================================ */

function FormPanel({
  rooms,
  selectedRoom,
  onRoomChange,
  amount,
  setAmount,
  minAmount,
  maxAmount,
  rate,
  minMonths,
  maxMonths,
  fullMonths,
  hasPartial,
  partialRemainder,
  lastMonthBalance,
  error,
  submitting,
  onSubmit,
  online,
  expiryDays,
}: {
  rooms: HostelRoom[];
  selectedRoom?: HostelRoom;
  onRoomChange: (id: number) => void;
  amount: number | '';
  setAmount: (value: number | '') => void;
  minAmount: number;
  maxAmount: number;
  rate: number;
  minMonths: number;
  maxMonths: number;
  fullMonths: number;
  hasPartial: boolean;
  partialRemainder: number;
  lastMonthBalance: number;
  error: string;
  submitting: boolean;
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
  ) => void;
  online: boolean;
  expiryDays: number;
}) {
  const amountNum = normaliseAmount(amount);

  const hasEnteredAmount =
    amount !== '' &&
    Number.isFinite(amountNum) &&
    amountNum > 0;

  const minOk =
    hasEnteredAmount &&
    amountNum >= minAmount;

  const maxOk =
    hasEnteredAmount &&
    amountNum <= maxAmount;

  const validAmount =
    hasEnteredAmount &&
    minOk &&
    maxOk;

  /* QUICK PAYMENT PRESETS */

  const presets: number[] = [];

  if (rate > 0) {
    for (
      let months = 1;
      months <= Math.ceil(maxAmount / rate);
      months++
    ) {
      const value = Math.round(rate * months);

      if (
        value >= minAmount &&
        value <= maxAmount &&
        value > 0
      ) {
        presets.push(months);
      }
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="grid lg:grid-cols-5"
    >
      {/* LEFT FORM */}

      <div className="lg:col-span-3 p-5 sm:p-7 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-100">
        {/* HONEYPOT */}

        <input
          type="text"
          name="_hp"
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />

        {/* PERSONAL DETAILS */}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            icon={User}
            label="Full Name"
            required
          >
            <input
              name="full_name"
              required
              className="input"
              placeholder="John Mbewe"
              disabled={submitting}
            />
          </Field>

          <Field
            icon={Phone}
            label="Phone"
            required
          >
            <input
              name="phone"
              required
              className="input"
              placeholder="+265 9XX XXX XXX"
              disabled={submitting}
            />
          </Field>
        </div>

        <Field
          icon={Mail}
          label="Email"
          hint="Receipt is sent here"
          required
        >
          <input
            name="email"
            type="email"
            required
            className="input"
            placeholder="you@example.com"
            disabled={submitting}
          />
        </Field>

        {/* ROOM PICKER */}

        <div>
          <label className="label">
            Pick a room
          </label>

          {rooms.length === 0 ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-[13px] text-rose-700">
              No rooms available right now.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {rooms.map((room) => {
                const active =
                  room.id === selectedRoom?.id;

                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() =>
                      onRoomChange(room.id)
                    }
                    disabled={submitting}
                    className={cn(
                      'flex items-center gap-3 text-left rounded-xl border-2 px-3 py-2.5 transition',
                      active
                        ? 'border-sky-500 bg-sky-50/60 ring-1 ring-sky-200'
                        : 'border-slate-200 hover:border-sky-300 hover:bg-slate-50',
                    )}
                  >
                    <div
                      className={cn(
                        'grid h-9 w-9 shrink-0 place-items-center rounded-lg font-extrabold text-[12px]',
                        active
                          ? 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white'
                          : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {room.room_number}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-bold text-slate-900 capitalize truncate">
                        {room.room_type}
                      </div>

                      <div className="text-[11px] text-slate-500 truncate">
                        {fmtMoney(room.price_per_month)}
                        /mo · {room.available_beds} free
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* CHECK-IN AND PAYMENT */}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            icon={CalendarDays}
            label="Move-in date"
            hint="Optional"
          >
            <input
              name="check_in"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              className="input"
              disabled={submitting}
            />
          </Field>

          {/* PAYMENT AMOUNT */}

          <div>
            <label className="label">
              <Coins className="inline h-3 w-3 mr-1" />
              Amount to pay (MWK)
            </label>

            <input
              type="number"
              inputMode="numeric"
              min={minAmount}
              max={maxAmount}
              step={1}
              required
              className={cn(
                'input tabular-nums',
                amount !== '' &&
                  amountNum > 0 &&
                  (!minOk || !maxOk) &&
                  'border-rose-300 focus:border-rose-400',
              )}
              placeholder={String(minAmount || 0)}
              value={amount}
              onChange={(event) => {
                const value = event.target.value;

                setAmount(
                  value === ''
                    ? ''
                    : normaliseAmount(value),
                );
              }}
              disabled={submitting || !selectedRoom}
            />

            <p className="mt-1 text-[11px] text-slate-500">
              Payment allowed: {fmtMoney(minAmount)} –{' '}
              {fmtMoney(maxAmount)}. Odd amounts get split
              across months.
            </p>

            {hasEnteredAmount && !minOk && (
              <p className="mt-1 text-[11px] text-rose-600">
                Minimum payment is {fmtMoney(minAmount)}.
              </p>
            )}

            {hasEnteredAmount && minOk && !maxOk && (
              <p className="mt-1 text-[11px] text-rose-600">
                Maximum payment is {fmtMoney(maxAmount)}.
              </p>
            )}

            {validAmount && (
              <p className="mt-1 text-[11px] text-emerald-600 font-semibold">
                <ShieldCheck className="inline h-3 w-3 mr-1" />
                Valid payment amount.
              </p>
            )}
          </div>
        </div>

        {/* PAYMENT RULE INFORMATION */}

        <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
          <div className="text-[12px] font-bold text-sky-900">
            Payment requirements
          </div>

          <p className="mt-1 text-[11px] text-sky-800 leading-relaxed">
            The minimum payment is {fmtMoney(minAmount)} (at least {minMonths}{' '}
            {minMonths === 1 ? 'month' : 'months'}). The maximum allowed payment is{' '}
            {fmtMoney(maxAmount)} ({Math.max(maxMonths, minMonths)}{' '}
            {Math.max(maxMonths, minMonths) === 1 ? 'month' : 'months'}).
          </p>
        </div>

        {/* QUICK PAYMENT PRESETS */}

        {presets.length > 0 && (
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-2">
              QUICK PAYMENT OPTIONS
            </div>

            <div className="flex flex-wrap gap-1.5">
              {presets.map((months) => {
                const value = Math.round(rate * months);
                const active = amountNum === value;

                return (
                  <button
                    key={months}
                    type="button"
                    onClick={() => setAmount(value)}
                    disabled={submitting || !rate}
                    className={cn(
                      'text-[11px] font-bold px-2.5 py-1 rounded-lg border transition disabled:opacity-40',
                      active
                        ? 'bg-sky-500 text-white border-sky-500'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-sky-300',
                    )}
                  >
                    {months} mo · {fmtMoney(value)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* MESSAGE */}

        <div>
          <label className="label">
            Message (optional)
          </label>

          <textarea
            name="message"
            rows={2}
            className="input resize-none"
            placeholder="Any preferences?"
            disabled={submitting}
          />
        </div>

        {/* ERROR */}

        {error && (
          <div
            role="alert"
            className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}
      </div>

      {/* RIGHT SUMMARY */}

      <aside className="lg:col-span-2 bg-gradient-to-br from-slate-50 to-white p-5 sm:p-7 lg:sticky lg:top-0 h-fit">
        <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400 font-bold">
          Live summary
        </div>

        <div className="mt-3 rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          <SummaryLine
            icon={BedDouble}
            label="Room"
            value={
              selectedRoom
                ? `${selectedRoom.room_number} · ${selectedRoom.room_type}`
                : '—'
            }
          />

          <SummaryLine
            icon={Coins}
            label="Monthly rate"
            value={
              rate > 0
                ? `${fmtMoney(rate)}/mo`
                : '—'
            }
          />

          <SummaryLine
            icon={Clock}
            label="Coverage"
            value={
              amountNum > 0 && rate > 0 ? (
                hasPartial ? (
                  <span>
                    <strong>
                      {fullMonths} full month
                      {fullMonths === 1 ? '' : 's'}
                    </strong>

                    <br />

                    <span className="text-[11px] text-slate-500">
                      + {fmtMoney(partialRemainder)} of month{' '}
                      {fullMonths + 1}
                    </span>

                    <br />

                    <span className="text-[11px] text-amber-600 font-semibold">
                      Balance {fmtMoney(lastMonthBalance)}
                    </span>
                  </span>
                ) : (
                  `${fullMonths} month${fullMonths === 1 ? '' : 's'}`
                )
              ) : (
                '—'
              )
            }
          />
        </div>

        {/* PAYMENT SUMMARY */}

        <div className="mt-4 rounded-2xl bg-gradient-to-br from-sky-500 to-emerald-500 p-4 text-white shadow-lg shadow-sky-500/20">
          <div className="text-[10px] uppercase tracking-widest font-bold opacity-90">
            You pay
          </div>

          <div className="mt-1 text-3xl font-extrabold tabular-nums">
            {amountNum > 0
              ? fmtMoney(amountNum)
              : fmtMoney(minAmount || 0)}
          </div>

          <div className="mt-1 text-[11px] opacity-90">
            Min {fmtMoney(minAmount || 0)} · Max{' '}
            {fmtMoney(maxAmount || 0)}
          </div>
        </div>

        {/* TRUST INFORMATION */}

        <ul className="mt-4 space-y-2 text-[12px] text-slate-600">
          {online ? (
            <>
              <li className="flex gap-2 items-start">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                Pay by Airtel Money, Mpamba, or card.
              </li>

              <li className="flex gap-2 items-start">
                <Clock className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                Room held while you complete payment.
              </li>

              <li className="flex gap-2 items-start">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                Receipt emailed and downloadable.
              </li>
            </>
          ) : (
            <>
              <li className="flex gap-2 items-start">
                <Upload className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                Pay offline, upload receipt, admin confirms.
              </li>

              <li className="flex gap-2 items-start">
                <Timer className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                Room held for {expiryDays} days pending confirmation.
              </li>

              <li className="flex gap-2 items-start">
                <MessageCircle className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                Send proof to admin via WhatsApp.
              </li>
            </>
          )}
        </ul>

        {/* SUBMIT BUTTON */}

        <button
          type="submit"
          disabled={
            submitting ||
            !selectedRoom ||
            !validAmount
          }
          className={cn(
            'btn-primary w-full !py-3.5 !text-[14px] mt-5',
            (submitting || !selectedRoom || !validAmount) &&
              'opacity-60',
          )}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Reserving…
            </>
          ) : online ? (
            <>
              <CreditCard className="h-4 w-4" />
              Reserve &amp; Pay{' '}
              {amountNum > 0 ? fmtMoney(amountNum) : ''}
            </>
          ) : (
            <>
              <BedDouble className="h-4 w-4" />
              Reserve room
            </>
          )}
        </button>

        <p className="mt-2 text-center text-[10.5px] text-slate-400">
          {online
            ? 'Secured by PayChangu · no card details stored'
            : 'Admin will confirm after you send proof of payment'}
        </p>
      </aside>
    </form>
  );
}

/* ============================================================
   REDIRECTING PANEL
   ============================================================ */

function RedirectingPanel() {
  return (
    <div className="p-12 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>

      <h3 className="mt-5 text-xl font-extrabold text-slate-900">
        Redirecting to secure payment…
      </h3>

      <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
        You&apos;ll complete your payment on PayChangu via
        Airtel Money, Mpamba, or card.
      </p>

      <div className="mt-5 inline-flex items-center gap-2 text-[11px] text-slate-500">
        <Lock className="h-3 w-3 text-emerald-600" />
        Secure connection
      </div>
    </div>
  );
}

/* ============================================================
   RESERVED ONLINE PANEL
   ============================================================ */

function ReservedOnlinePanel({
  booking,
  onPay,
  error,
}: {
  booking: BookingResponse;
  onPay: () => void;
  error: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        booking.booking_code,
      );

      setCopied(true);

      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may not be available.
    }
  };

  return (
    <div className="p-5 sm:p-8 space-y-5">
      <div className="text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700">
          <Clock className="h-7 w-7" />
        </div>

        <h3 className="mt-4 text-xl font-extrabold text-slate-900">
          Room reserved!
        </h3>

        <p className="mt-2 text-sm text-slate-600">
          Complete payment to lock your bed. Held for{' '}
          <strong className="text-amber-800">
            ~{booking.hours_left}h
          </strong>.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <SummaryLine
          icon={KeyRound}
          label="Booking code"
          value={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[15px] font-extrabold tracking-[0.15em] text-slate-900">
                {booking.booking_code}
              </span>

              <button
                type="button"
                onClick={copy}
                className="text-slate-400 hover:text-slate-700 text-[10px] font-bold uppercase tracking-wider"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          }
        />

        <SummaryLine
          icon={Coins}
          label="Amount due"
          value={
            <span className="text-[15px] font-extrabold text-emerald-700">
              {fmtMoney(booking.payment_amount ?? 0)}
            </span>
          }
        />

        {booking.semester?.name && (
          <SummaryLine
            icon={GraduationCap}
            label="Semester"
            value={
              <span>
                <strong className="text-slate-800">
                  {booking.semester.name}
                </strong>

                <br />

                <span className="text-[11px] text-slate-500">
                  {booking.semester.start} — {booking.semester.end}
                </span>
              </span>
            }
          />
        )}
      </div>

      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 flex gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
          <Mail className="h-4 w-4" />
        </div>

        <div className="text-[12px] text-slate-700 leading-relaxed">
          We sent your booking code and payment link to your email.
        </div>
      </div>

      <button
        type="button"
        onClick={onPay}
        className="btn-primary w-full !py-3.5 !text-[14px]"
      >
        <CreditCard className="h-4 w-4" />
        Pay Now to Confirm
      </button>

      <Link
        href={`/booking-status?token=${booking.access_token}`}
        className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-sky-700 hover:text-sky-800 py-1"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Pay later? Open your booking
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/* ============================================================
   RESERVED MANUAL PANEL
   ============================================================ */

function ReservedManualPanel({
  booking,
  state,
  error,
  whatsapp,
  expiryDays,
  onUpload,
}: {
  booking: BookingResponse;
  state:
    | 'reserved_manual'
    | 'uploading'
    | 'receipt_uploaded';
  error: string;
  whatsapp: string;
  expiryDays: number;
  onUpload: (
    file: File,
    note: string,
  ) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [fileError, setFileError] = useState('');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        booking.booking_code,
      );

      setCopied(true);

      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may not be available.
    }
  };

  const whatsappMessage =
    `Hi, I've paid for booking ${booking.booking_code}. ` +
    `Amount: ${fmtMoney(booking.payment_amount ?? 0)}. ` +
    'Sending proof of payment now.';

  const waHref = createWhatsAppUrl(
    whatsappMessage,
    whatsapp,
  );

  const isUploaded = state === 'receipt_uploaded';
  const isUploading = state === 'uploading';

  return (
    <div className="p-5 sm:p-8 space-y-5">
      {/* HEADER */}

      <div className="text-center">
        <div
          className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${
            isUploaded
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-amber-100 text-amber-700'
          }`}
        >
          {isUploaded ? (
            <FileCheck className="h-7 w-7" />
          ) : (
            <Clock className="h-7 w-7" />
          )}
        </div>

        <h3 className="mt-4 text-xl font-extrabold text-slate-900">
          {isUploaded
            ? 'Receipt received!'
            : 'Room reserved — payment pending'}
        </h3>

        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          {isUploaded
            ? "We've received your receipt. The admin will confirm your booking shortly."
            : 'Pay offline, then upload your receipt to confirm your booking.'}
        </p>
      </div>

      {/* ERROR */}

      {error && (
        <div
          role="alert"
          className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {/* BOOKING DETAILS */}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <SummaryLine
          icon={KeyRound}
          label="Booking code"
          value={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[15px] font-extrabold tracking-[0.15em] text-slate-900">
                {booking.booking_code}
              </span>

              <button
                type="button"
                onClick={copy}
                className="text-slate-400 hover:text-slate-700 text-[10px] font-bold uppercase tracking-wider"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          }
        />

        <SummaryLine
          icon={Coins}
          label="Amount to pay"
          value={
            <span className="text-[15px] font-extrabold text-emerald-700">
              {fmtMoney(booking.payment_amount ?? 0)}
            </span>
          }
        />
      </div>

      {/* EXPIRY NOTICE */}

      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex gap-3">
        <Timer className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />

        <div className="text-[12.5px] text-amber-900 leading-relaxed">
          <strong>
            Auto-cancellation after {expiryDays} days
          </strong>{' '}
          if not confirmed.

          The room will be released back to other students.
          A reminder email will be sent 24 hours before expiry.
        </div>
      </div>

      {/* WHATSAPP */}

      {waHref && !isUploaded && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex gap-3">
          <MessageCircle className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />

          <div className="flex-1">
            <div className="text-[13px] font-bold text-emerald-900">
              Or send proof via WhatsApp
            </div>

            <p className="mt-1 text-[12px] text-emerald-800 leading-relaxed">
              Send your receipt screenshot/PDF to{' '}
              <strong>{whatsapp}</strong>, quoting code{' '}
              <strong>{booking.booking_code}</strong>.
            </p>

            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-bold text-emerald-800 hover:text-emerald-900 underline"
            >
              Open WhatsApp
              <ArrowRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {/* RECEIPT UPLOAD */}

      {!isUploaded && (
        <div className="space-y-3">
          <label className="block">
            <span className="label">
              Upload receipt
            </span>

            <div className="mt-1 flex items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 hover:border-sky-400 transition cursor-pointer">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                id="receipt-upload"
                onChange={(event) => {
                  const selected =
                    event.target.files?.[0] ?? null;

                  setFileError('');

                  if (!selected) {
                    setFile(null);
                    return;
                  }

                  if (selected.size > 5 * 1024 * 1024) {
                    setFile(null);

                    setFileError(
                      'The selected file is larger than 5 MB. Please choose a smaller file.',
                    );

                    event.target.value = '';
                    return;
                  }

                  setFile(selected);
                }}
                disabled={isUploading}
              />

              <label
                htmlFor="receipt-upload"
                className="cursor-pointer text-center"
              >
                <Upload className="mx-auto h-6 w-6 text-slate-400" />

                <div className="mt-1 text-[13px] font-semibold text-slate-700">
                  {file
                    ? file.name
                    : 'Click to select file'}
                </div>

                <div className="text-[11px] text-slate-500 mt-0.5">
                  JPG, PNG, WEBP or PDF · max 5 MB
                </div>
              </label>
            </div>
          </label>

          {fileError && (
            <p className="text-[12px] text-rose-600">
              {fileError}
            </p>
          )}

          <div>
            <label className="label">
              Note (optional)
            </label>

            <input
              type="text"
              className="input"
              placeholder="e.g. Paid via Airtel Money at 14:32"
              value={note}
              onChange={(event) =>
                setNote(event.target.value)
              }
              disabled={isUploading}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (file) {
                onUpload(file, note);
              }
            }}
            disabled={isUploading || !file}
            className={cn(
              'btn-primary w-full !py-3.5 !text-[14px]',
              (isUploading || !file) && 'opacity-60',
            )}
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading…
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Upload receipt
              </>
            )}
          </button>
        </div>
      )}

      {/* SUCCESS */}

      {isUploaded && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
          <FileCheck className="mx-auto h-8 w-8 text-emerald-700" />

          <div className="mt-2 text-[14px] font-bold text-emerald-900">
            Receipt uploaded
          </div>

          <p className="mt-1 text-[12px] text-emerald-800">
            We&apos;ll notify you as soon as the admin confirms your payment.
          </p>
        </div>
      )}

      {/* BOOKING STATUS */}

      <Link
        href={`/booking-status?token=${booking.access_token}`}
        className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-sky-700 hover:text-sky-800 py-1"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Track your booking status
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/* ============================================================
   SHARED FIELD
   ============================================================ */

function Field({
  icon: Icon,
  label,
  hint,
  required,
  children,
}: {
  icon?: ElementType;
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="label">
        {Icon && (
          <Icon className="inline h-3 w-3 mr-1" />
        )}

        {label}

        {required && ' *'}

        {hint && (
          <span className="text-slate-400 font-normal normal-case">
            {' '}— {hint}
          </span>
        )}
      </label>

      {children}
    </div>
  );
}

/* ============================================================
   SHARED SUMMARY LINE
   ============================================================ */

function SummaryLine({
  icon: Icon,
  label,
  value,
}: {
  icon: ElementType;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-0.5">
          {label}
        </div>

        <div className="text-[13px] text-slate-800 font-semibold break-words">
          {value}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   GENERAL HELPERS
   ============================================================ */

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}