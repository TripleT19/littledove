<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Hostel;
use App\Models\HostelOccupancy;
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
            'available_beds' => $stats['available'],
            'from_price'     => $stats['from_price'],

            /* Only the count — no names, no identities. */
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

            /* Only rooms with at least one free bed. Full rooms are
               omitted entirely. Each room carries only anonymous
               occupancy counts — no names. */
            'rooms' => $this->availableRooms($h),
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANCY STATS — counts only, from hostel_occupancies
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

        $fromPrice = $rooms
            ->pluck('amount_per_bed_per_month')
            ->filter(fn ($v) => $v !== null && (float) $v > 0)
            ->min();

        return [
            'total_rooms' => $totalRooms,
            'total_beds'  => $totalBeds,
            'occupied'    => $occupied,
            'available'   => max(0, $totalBeds - $occupied),
            'from_price'  => $fromPrice !== null ? (float) $fromPrice : null,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       ROOMS — anonymous counts only
       ══════════════════════════════════════════════════════════════════ */

    private function availableRooms(Hostel $h): array
    {
        return $h->rooms()
            ->withCount(['activeOccupancies as occupants_count'])
            ->orderBy('room_number')
            ->get()
            ->filter(fn (Room $r) => (int) $r->occupants_count < (int) $r->capacity)
            ->values()
            ->map(function (Room $r) {
                $active   = (int) $r->occupants_count;
                $capacity = (int) $r->capacity;

                return [
                    'id'               => (int) $r->id,
                    'room_number'      => (string) $r->room_number,
                    'room_type'        => (string) $r->room_type,
                    'capacity'         => $capacity,
                    'active_occupants' => $active,
                    'available_beds'   => max(0, $capacity - $active),
                    'price_per_month'  => (float) $r->amount_per_bed_per_month,

                    /* Anonymous per-bed occupancy map:
                       true = occupied, false = free.
                       The frontend uses this to render dots — no PII. */
                    'occupancy' => array_map(
                        fn (int $i) => $i < $active,
                        range(0, max(0, $capacity - 1)),
                    ),
                ];
            })
            ->all();
    }
}