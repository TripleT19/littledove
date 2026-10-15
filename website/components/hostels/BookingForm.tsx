'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Loader2, CheckCircle2, AlertCircle, Clock, Mail, CalendarDays,
  GraduationCap, Copy, Check, ExternalLink,
} from 'lucide-react';
import { submitHostelBooking, api } from '@/lib/api';
import { cn, fmtMoney, fmtDate } from '@/lib/utils';
import type { HostelRoom, BookingResponse, SemesterInfo } from '@/lib/types';

interface Props {
  hostelSlug: string;
  rooms?: HostelRoom[];
}

export function BookingForm({ hostelSlug, rooms = [] }: Props) {
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [response, setResponse] = useState<BookingResponse | null>(null);
  const [semester, setSemester] = useState<SemesterInfo | null>(null);

  const availableRooms = rooms.filter((r) => r.available_beds > 0);

  // Load semester info (from a lightweight settings call)
  useEffect(() => {
    // If your API exposes /public/settings, use it — otherwise inline fallback
    api.get('/settings').then((r) => {
      const s = r.data ?? {};
      if (s.semester_name) {
        setSemester({
          name:  s.semester_name,
          start: s.semester_start,
          end:   s.semester_end,
        });
      }
    }).catch(() => {});
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('loading');
    setMessage('');

    const fd = new FormData(e.currentTarget);
    const payload = {
      full_name:   String(fd.get('full_name') ?? '').trim(),
      email:       String(fd.get('email') ?? '').trim(),
      phone:       String(fd.get('phone') ?? '').trim(),
      hostel_slug: hostelSlug,
      room_id:     fd.get('room_id') ? Number(fd.get('room_id')) : undefined,
      check_in:    String(fd.get('check_in') ?? ''),
      message:     String(fd.get('message') ?? '').trim() || undefined,
      _hp:         String(fd.get('_hp') ?? ''),
    };

    try {
      const res = await submitHostelBooking(payload);
      setResponse(res);
      setState('success');
      (e.target as HTMLFormElement).reset();
    } catch (err: any) {
      setState('error');
      setMessage(
        err?.response?.data?.error ??
        err?.response?.data?.message ??
        'Something went wrong. Please try again or WhatsApp us.',
      );
    }
  }

  if (state === 'success' && response) {
    return <BookingSuccess response={response} />;
  }

  return (
    <form onSubmit={onSubmit} className="card p-6 sm:p-8 space-y-5">
      <div>
        <h3 className="text-xl font-extrabold text-slate-900">Reserve your bed</h3>
        <p className="text-sm text-slate-500 mt-1">
          Room held for <strong className="text-slate-700">24 hours</strong> — we email you the code and status link.
        </p>
      </div>

      {/* Semester explainer */}
      {semester && (
        <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-4 flex gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="text-[12px] text-slate-700 leading-relaxed">
            <div className="font-bold text-slate-900 text-[13px] mb-1">
              Payment covers the semester
            </div>
            <div>
              <strong>{semester.name}</strong>
              <br />
              {fmtDate(semester.start)} — {fmtDate(semester.end)}
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              Your move-in date is your arrival day, <strong>not</strong> a billing change. The price is the same whether you arrive at the start or mid-semester.
            </div>
          </div>
        </div>
      )}

      {/* Honeypot */}
      <input
        type="text"
        name="_hp"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="full_name" className="label">Full Name *</label>
          <input
            id="full_name"
            name="full_name"
            required
            className="input"
            placeholder="e.g. John Mbewe"
          />
        </div>
        <div>
          <label htmlFor="phone" className="label">Phone *</label>
          <input
            id="phone"
            name="phone"
            required
            className="input"
            placeholder="+265 9XX XXX XXX"
          />
        </div>
      </div>

      <div>
        <label htmlFor="email" className="label">
          Email * <span className="text-slate-400 font-normal normal-case">— we send your booking code here</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          className="input"
          placeholder="you@example.com"
        />
      </div>

      {availableRooms.length > 0 && (
        <div>
          <label htmlFor="room_id" className="label">Preferred Room</label>
          <select id="room_id" name="room_id" className="input">
            <option value="">Any available room</option>
            {availableRooms.map((r) => (
              <option key={r.id} value={r.id}>
                Room {r.room_number} · {r.room_type} · {fmtMoney(r.price_per_month)}/month
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="check_in" className="label">Move-in Date *</label>
        <input
          id="check_in"
          name="check_in"
          type="date"
          required
          min={new Date().toISOString().slice(0, 10)}
          className="input"
        />
        <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
          This is the day you&apos;ll actually move in. Payment remains the same
          semester price regardless of when you arrive.
        </p>
      </div>

      <div>
        <label htmlFor="message" className="label">Message (optional)</label>
        <textarea
          id="message"
          name="message"
          rows={3}
          className="input resize-none"
          placeholder="Any preferences or questions?"
        />
      </div>

      {state === 'error' && (
        <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{message}</div>
        </div>
      )}

      <button
        type="submit"
        disabled={state === 'loading'}
        className={cn('btn-primary w-full', state === 'loading' && 'opacity-70')}
      >
        {state === 'loading' && <Loader2 className="h-4 w-4 animate-spin" />}
        {state === 'loading' ? 'Reserving your room…' : 'Reserve Bed — 24h Hold'}
      </button>

      <p className="text-[11px] text-slate-400 text-center leading-relaxed">
        By reserving, you agree to complete payment within 24 hours. The room will
        otherwise be released to other students.
      </p>
    </form>
  );
}

/* ══════════════════════════════════════════════════════════════
   SUCCESS STATE
   ══════════════════════════════════════════════════════════════ */

function BookingSuccess({ response }: { response: BookingResponse }) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(response.booking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="card p-6 sm:p-8 space-y-5 border-emerald-200 bg-gradient-to-br from-emerald-50/40 to-white">
      <div className="text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-xl font-extrabold text-slate-900">
          Room reserved!
        </h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          We&apos;ve sent your booking code and a status link to your email.
        </p>
      </div>

      {/* Email reminder */}
      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 flex gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-100">
          <Mail className="h-4 w-4" />
        </div>
        <div className="text-[12px] text-slate-700 leading-relaxed">
          Check your inbox (and spam folder) for an email titled
          <strong className="text-slate-900"> &quot;Your Little Dove Hostel Booking&quot;</strong>.
        </div>
      </div>

      {/* Booking code */}
      <div className="rounded-2xl border-2 border-dashed border-emerald-300 bg-white p-5 text-center">
        <div className="text-[10px] uppercase tracking-widest text-emerald-700 font-bold mb-2">
          Your booking code
        </div>
        <div className="flex items-center justify-center gap-2">
          <div className="text-3xl font-extrabold tracking-[0.2em] text-emerald-800 font-mono">
            {response.booking_code}
          </div>
          <button
            onClick={copyCode}
            className="grid h-8 w-8 place-items-center rounded-lg text-emerald-600 hover:bg-emerald-50"
            aria-label="Copy code"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>
        <div className="text-[11px] text-emerald-700 mt-2">
          Keep this safe — you&apos;ll need it plus your email to check status
        </div>
      </div>

      {/* 24h countdown */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-amber-600 ring-1 ring-amber-100">
          <Clock className="h-4 w-4" />
        </div>
        <div className="text-[12px] text-slate-700 leading-relaxed">
          <strong className="text-amber-900">Reserved for ~{response.hours_left} hour{response.hours_left === 1 ? '' : 's'}.</strong>{' '}
          Complete payment before then — otherwise the room is released.
        </div>
      </div>

      {/* Semester summary */}
      {response.semester && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="text-[12px] text-slate-700 leading-relaxed">
            <div className="font-bold text-slate-900">
              {response.semester.name}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {fmtDate(response.semester.start)} — {fmtDate(response.semester.end)}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2 pt-2">
        <Link
          href={`/booking-status?email=${encodeURIComponent('')}&code=${response.booking_code}`}
          className="btn-primary flex-1"
        >
          <ExternalLink className="h-4 w-4" />
          Check status
        </Link>
        <button
          onClick={() => window.location.reload()}
          className="btn-outline flex-1"
        >
          Book another
        </button>
      </div>

      <p className="text-[11px] text-slate-400 text-center leading-relaxed">
        Reference: <span className="font-mono">{response.reference}</span>
      </p>
    </div>
  );
}