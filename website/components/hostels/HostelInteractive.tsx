'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  DoorOpen, MessageCircle, ArrowRight, BedDouble, Users, User, Clock,
} from 'lucide-react';
import { BookingModal } from './BookingModal';
import { WHATSAPP_LINK } from '@/lib/config';
import { fmtMoney, cn } from '@/lib/utils';
import type { HostelRoom } from '@/lib/types';

interface Props {
  hostelSlug: string;
  hostelName: string;
  /**
   * Hostel gender as stored by the admin — accepts:
   *   "male" | "boys" | "boys_only" | "Boys Only" | "m"
   *   "female" | "girls" | "girls_only" | "Girls Only" | "f"
   *   "mixed" | "both" | "any" | "coed" | "unisex"
   * Forwarded to BookingModal so the confirmation checkbox
   * says the right thing ("girls only" / "boys only" / etc.)
   */
  hostelGender?: string;
  rooms: HostelRoom[];
}

export function HostelInteractive({
  hostelSlug,
  hostelName,
  hostelGender = '',
  rooms,
}: Props) {
  const [open, setOpen] = useState(false);
  const [preselect, setPreselect] = useState<number | null>(null);

  /* Only rooms with beds genuinely available can be booked. */
  const bookableRooms = rooms.filter((r) => r.available_beds > 0);
  const anyAvailable = bookableRooms.length > 0;

  const openModal = (roomId?: number) => {
    setPreselect(roomId ?? null);
    setOpen(true);
  };

  return (
    <>
      {/* CTA strip */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {anyAvailable ? (
          <button onClick={() => openModal()} className="btn-primary">
            <BedDouble className="h-4 w-4" /> Reserve a bed
          </button>
        ) : (
          <a
            href={WHATSAPP_LINK(`Hi, I'd like to be on the waitlist for ${hostelName}`)}
            target="_blank"
            rel="noreferrer"
            className="btn-primary !bg-emerald-600 hover:!bg-emerald-500"
          >
            <MessageCircle className="h-4 w-4" /> Join waitlist
          </a>
        )}
        <Link href="/booking-status" className="btn-outline">
          Check my booking <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Room grid — shows ALL rooms, including reserved/full */}
      {rooms.length === 0 ? (
        <EmptyRooms hostelName={hostelName} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {rooms.map((r) => (
            <RoomCard key={r.id} room={r} onReserve={() => openModal(r.id)} />
          ))}
        </div>
      )}

      {/* Booking modal receives only bookable rooms */}
      <BookingModal
        open={open}
        onClose={() => setOpen(false)}
        hostelSlug={hostelSlug}
        hostelName={hostelName}
        hostelGender={hostelGender}
        rooms={bookableRooms}
        preselectedRoomId={preselect}
      />
    </>
  );
}

/* ──────────────────────────────────────────────────────── */

function RoomCard({ room, onReserve }: { room: HostelRoom; onReserve: () => void }) {
  const active    = room.active_occupants;
  const capacity  = room.capacity;
  const available = Math.max(0, room.available_beds);
  /**
   * Beds that are neither occupied nor available are held by
   * pending (unconfirmed) reservations.
   */
  const reserved  = Math.max(0, capacity - active - available);

  const isFull     = available <= 0 && reserved <= 0;
  const isReserved = available <= 0 && reserved > 0;
  const canReserve = available > 0;

  const activePct   = capacity > 0 ? Math.round((active / capacity) * 100) : 0;
  const reservedPct = capacity > 0 ? Math.round((reserved / capacity) * 100) : 0;

  /* Per-seat state: occupied → reserved → available */
  const seats = Array.from({ length: capacity }, (_, i) => {
    if (i < active) return 'occupied' as const;
    if (i < active + reserved) return 'reserved' as const;
    return 'available' as const;
  });

  return (
    <div
      className={cn(
        'relative rounded-2xl border-2 bg-white p-5 transition group',
        isReserved
          ? 'border-amber-200 opacity-95'
          : isFull
            ? 'border-slate-200 opacity-90'
            : 'border-emerald-100 hover:border-emerald-300 hover:shadow-card',
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className={cn(
          'grid h-12 w-12 shrink-0 place-items-center rounded-2xl font-extrabold text-[14px]',
          isReserved
            ? 'bg-amber-100 text-amber-700'
            : isFull
              ? 'bg-slate-100 text-slate-500'
              : 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20',
        )}>
          {room.room_number}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-bold text-slate-900 capitalize text-[14px]">
            {room.room_type} room
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Sleeps {capacity}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
            Per bed/mo
          </div>
          <div className="text-[15px] font-extrabold text-emerald-700">
            {fmtMoney(room.price_per_month)}
          </div>
        </div>
      </div>

      {/* Occupancy */}
      <div className="mt-4">
        <div className="flex items-center justify-between mb-2">
          <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
            Occupancy
          </div>
          <div className="text-[10.5px] font-bold text-slate-500">
            {active}/{capacity}
            {reserved > 0 && (
              <span className="text-amber-600"> · {reserved} reserved</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-h-[26px]">
          {seats.map((seat, i) => (
            <span
              key={i}
              className={cn(
                'grid h-6 w-6 place-items-center rounded-full ring-2 ring-white',
                seat === 'occupied'
                  ? 'bg-gradient-to-br from-sky-500 to-emerald-500 text-white'
                  : seat === 'reserved'
                    ? 'bg-amber-100 text-amber-600 border border-amber-300'
                    : 'bg-slate-100 text-slate-300 border border-dashed border-slate-300',
              )}
              title={
                seat === 'occupied'
                  ? 'Occupied'
                  : seat === 'reserved'
                    ? 'Reserved — pending confirmation'
                    : 'Available'
              }
              aria-label={
                seat === 'occupied'
                  ? 'Occupied bed'
                  : seat === 'reserved'
                    ? 'Reserved bed'
                    : 'Free bed'
              }
            >
              {seat === 'reserved' ? (
                <Clock className="h-3 w-3" />
              ) : (
                <User className="h-3 w-3" />
              )}
            </span>
          ))}

          {active === 0 && reserved === 0 && (
            <span className="text-[11px] text-slate-400 italic ml-1">
              No one yet — be the first
            </span>
          )}
        </div>

        <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden flex">
          {activePct > 0 && (
            <div
              className={cn(
                'h-full transition-all',
                isFull ? 'bg-rose-400' : 'bg-gradient-to-r from-sky-500 to-emerald-500',
              )}
              style={{ width: `${activePct}%` }}
            />
          )}
          {reservedPct > 0 && (
            <div
              className="h-full bg-amber-400 transition-all"
              style={{ width: `${reservedPct}%` }}
            />
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-4 flex items-center justify-between gap-3">
        {isReserved ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
            <Clock className="h-3 w-3" /> Reserved
          </span>
        ) : isFull ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-50 border border-rose-100 px-2.5 py-1 rounded-lg">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Full
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-lg">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {available} bed{available === 1 ? '' : 's'} free
          </span>
        )}

        <button
          onClick={onReserve}
          disabled={!canReserve}
          aria-disabled={!canReserve}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold transition',
            isReserved
              ? 'bg-amber-100 text-amber-700 cursor-not-allowed'
              : isFull
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-slate-900 text-white hover:bg-slate-800 group-hover:bg-sky-600',
          )}
        >
          {isReserved ? (
            <><Clock className="h-3.5 w-3.5" /> Reserved</>
          ) : isFull ? (
            <><Users className="h-3.5 w-3.5" /> Unavailable</>
          ) : (
            <><Users className="h-3.5 w-3.5" /> Reserve</>
          )}
        </button>
      </div>
    </div>
  );
}

function EmptyRooms({ hostelName }: { hostelName: string }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
      <div className="grid h-14 w-14 mx-auto place-items-center rounded-2xl bg-white ring-1 ring-slate-100 text-slate-400">
        <DoorOpen className="h-6 w-6" />
      </div>
      <div className="mt-4 text-[16px] font-bold text-slate-900">
        No rooms listed yet
      </div>
      <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
        Rooms for this hostel haven&apos;t been published yet. Reach out and
        we&apos;ll let you know the moment bookings open up.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <a
          href={WHATSAPP_LINK(`Hi, I'd like to be on the waitlist for ${hostelName}`)}
          target="_blank"
          rel="noreferrer"
          className="btn-primary !bg-emerald-600 hover:!bg-emerald-500"
        >
          <MessageCircle className="h-4 w-4" /> Join waitlist
        </a>
      </div>
    </div>
  );
}