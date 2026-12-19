<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Hostel;
use App\Models\HostelOccupancy;
use App\Models\Inquiry;
use App\Models\Room;

class PublicHostelController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       LIST — GET /api/public/hostels
       ══════════════════════════════════════════════════════════════════ */
    public function index()
    {
        $hostels = Hostel::where('is_active', true)
            ->with(['images'])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return $hostels->map(fn (Hostel $h) => $this->serializeSummary($h))->all();
    }

    /* ══════════════════════════════════════════════════════════════════
       DETAIL — GET /api/public/hostels/{slug}
       ══════════════════════════════════════════════════════════════════ */
    public function show(string $slug)
    {
        $hostel = Hostel::where('slug', $slug)
            ->where('is_active', true)
            ->with(['images', 'outlet'])
            ->firstOrFail();

        return $this->serializeDetail($hostel);
    }

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZERS — no occupant names, no emails, no identifiers
       ══════════════════════════════════════════════════════════════════ */

    private function serializeSummary(Hostel $h): array
    {
        $stats = $this->occupancyStats($h);

        return [
            'id'            => (int) $h->id,
            'slug'          => (string) $h->slug,
            'name'          => (string) $h->name,
            'gender'        => (string) $h->gender,
            'tagline'       => $h->tagline,
            'description'   => $h->description,
            'hero_image'    => $h->hero_image,
            'amenities'     => $h->amenities ?? [],
            'campus'        => $h->campus,
            'location'      => $h->location,
            'is_featured'   => (bool) $h->is_featured,

            'total_rooms'    => $stats['total_rooms'],
            'total_beds'     => $stats['total_beds'],
            'occupied_beds'  => $stats['occupied'],
            'reserved_beds'  => $stats['reserved'],
            'available_beds' => $stats['available'],
            'from_price'     => $stats['from_price'],

            'total_occupants' => $stats['occupied'],
        ];
    }

    private function serializeDetail(Hostel $h): array
    {
        return [
            ...$this->serializeSummary($h),

            'long_description' => $h->long_description,
            'included_items'   => $h->included_items ?? [],
            'house_rules'      => $h->house_rules ?? [],
            'nearby_places'    => $h->nearby_places ?? [],
            'meta_title'       => $h->meta_title,
            'meta_description' => $h->meta_description,
            'outlet_name'      => $h->outlet?->name,

            'images' => $h->images->map(fn ($img) => [
                'id'       => (int) $img->id,
                'url'      => (string) $img->url,
                'caption'  => $img->caption,
                'is_cover' => (bool) $img->is_cover,
            ])->all(),

            'rooms' => $this->availableRooms($h),
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANCY STATS — includes pending reservations in totals
       ══════════════════════════════════════════════════════════════════ */

    private function occupancyStats(Hostel $h): array
    {
        $rooms      = $h->rooms()->get(['id', 'capacity', 'amount_per_bed_per_month']);
        $roomIds    = $rooms->pluck('id')->all();
        $totalRooms = $rooms->count();
        $totalBeds  = (int) $rooms->sum('capacity');

        $occupied = empty($roomIds)
            ? 0
            : HostelOccupancy::whereIn('room_id', $roomIds)
                ->where('is_active', true)
                ->count();

        $reserved = empty($roomIds)
            ? 0
            : $this->pendingReservationsCount($roomIds);

        $fromPrice = $rooms
            ->pluck('amount_per_bed_per_month')
            ->filter(fn ($v) => $v !== null && (float) $v > 0)
            ->min();

        return [
            'total_rooms' => $totalRooms,
            'total_beds'  => $totalBeds,
            'occupied'    => $occupied,
            'reserved'    => $reserved,
            'available'   => max(0, $totalBeds - $occupied - $reserved),
            'from_price'  => $fromPrice !== null ? (float) $fromPrice : null,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       ROOMS — includes pending reservations so "reserved" is visible
       ══════════════════════════════════════════════════════════════════ */

    private function availableRooms(Hostel $h): array
    {
        $rooms = $h->rooms()
            ->withCount(['activeOccupancies as occupants_count'])
            ->orderBy('room_number')
            ->get()
            /* Keep rooms with active < capacity. Rooms fully occupied by
               active tenants are omitted entirely. Rooms fully reserved
               by pending holds are still shown so the frontend can label
               them "Reserved" (awaiting payment confirmation). */
            ->filter(fn (Room $r) => (int) $r->occupants_count < (int) $r->capacity)
            ->values();

        if ($rooms->isEmpty()) return [];

        $pendingByRoom = $this->pendingReservationsByRoom($rooms->pluck('id')->all());

        return $rooms
            ->map(function (Room $r) use ($pendingByRoom) {
                $active   = (int) $r->occupants_count;
                $pending  = (int) ($pendingByRoom[$r->id] ?? 0);
                $capacity = (int) $r->capacity;

                $available = max(0, $capacity - $active - $pending);
                $reserved  = $pending > 0;

                return [
                    'id'               => (int) $r->id,
                    'room_number'      => (string) $r->room_number,
                    'room_type'        => (string) $r->room_type,
                    'capacity'         => $capacity,
                    'active_occupants' => $active,
                    'pending_reservations' => $pending,
                    'available_beds'   => $available,
                    'is_reserved_full' => $reserved && $available <= 0,
                    'price_per_month'  => (float) $r->amount_per_bed_per_month,

                    /* Anonymous per-bed occupancy map: true = occupied
                       by an active tenant, false = not active. The frontend
                       uses `pending_reservations` to render the reserved
                       slots separately. */
                    'occupancy' => array_map(
                        fn (int $i) => $i < $active,
                        range(0, max(0, $capacity - 1)),
                    ),
                ];
            })
            ->all();
    }

    /* ══════════════════════════════════════════════════════════════════
       PENDING RESERVATION COUNTS
       ══════════════════════════════════════════════════════════════════ */

    private function pendingReservationsCount(array $roomIds): int
    {
        if (empty($roomIds)) return 0;

        return Inquiry::query()
            ->whereIn('room_id', $roomIds)
            ->where('type', 'hostel')
            ->where('payment_status', 'pending')
            ->whereIn('status', ['pending', 'awaiting_confirmation'])
            ->where(function ($q) {
                $q->where(fn ($x) =>
                    $x->whereNotNull('reserved_until')->where('reserved_until', '>', now())
                )->orWhere(fn ($x) =>
                    $x->whereNull('reserved_until')
                      ->whereNotNull('expires_at')
                      ->where('expires_at', '>', now())
                );
            })
            ->count();
    }

    private function pendingReservationsByRoom(array $roomIds): array
    {
        if (empty($roomIds)) return [];

        return Inquiry::query()
            ->whereIn('room_id', $roomIds)
            ->where('type', 'hostel')
            ->where('payment_status', 'pending')
            ->whereIn('status', ['pending', 'awaiting_confirmation'])
            ->where(function ($q) {
                $q->where(fn ($x) =>
                    $x->whereNotNull('reserved_until')->where('reserved_until', '>', now())
                )->orWhere(fn ($x) =>
                    $x->whereNull('reserved_until')
                      ->whereNotNull('expires_at')
                      ->where('expires_at', '>', now())
                );
            })
            ->selectRaw('room_id, count(*) as cnt')
            ->groupBy('room_id')
            ->pluck('cnt', 'room_id')
            ->toArray();
    }
}