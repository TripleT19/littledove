<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Hostel;
use Illuminate\Support\Collection;

class PublicHostelController extends Controller
{
    /**
     * GET /api/public/hostels
     */
    public function index()
    {
        $hostels = Hostel::query()
            ->where('is_active', true)
            ->with([
                'outlet:id,name,campus,location',
                'images',
                'rooms' => fn ($q) => $q->select([
                    'id', 'hostel_id', 'room_number', 'room_type',
                    'capacity', 'amount_per_bed_per_month',
                ]),
            ])
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return $hostels->map(fn (Hostel $h) => $this->serializeSummary($h));
    }

    /**
     * GET /api/public/hostels/{slug}
     */
    public function show(string $slug)
    {
        $hostel = Hostel::query()
            ->where('slug', $slug)
            ->where('is_active', true)
            ->with([
                'outlet:id,name,campus,location',
                'images',
                'rooms' => fn ($q) => $q->orderBy('room_number'),
            ])
            ->firstOrFail();

        return $this->serializeDetail($hostel);
    }

    /* ══════════════════════════════════════════════════════════════
       SERIALIZERS
       ══════════════════════════════════════════════════════════════ */

    private function serializeSummary(Hostel $h): array
    {
        $rooms = $h->rooms;

        // Available beds now correctly subtracts active holds
        $availableBeds = (int) $rooms->sum(fn ($r) => $r->available_beds);
        $totalBeds     = (int) $rooms->sum('capacity');
        $occupiedBeds  = $totalBeds - $availableBeds;
        $fromPrice     = $rooms->min('amount_per_bed_per_month');

        $hero = $h->hero_image
            ?: $h->images->firstWhere('is_cover', true)?->url
            ?: $h->images->first()?->url;

        return [
            'id'             => $h->id,
            'slug'           => $h->slug,
            'name'           => $h->name,
            'gender'         => $h->gender,
            'tagline'        => $h->tagline,
            'description'    => $h->description,
            'hero_image'     => $hero,
            'amenities'      => $h->amenities ?? [],
            'campus'         => $h->outlet?->campus,
            'location'       => $h->outlet?->location,
            'is_featured'    => (bool) $h->is_featured,
            'total_rooms'    => $rooms->count(),
            'total_beds'     => $totalBeds,
            'occupied_beds'  => $occupiedBeds,
            'available_beds' => $availableBeds,
            'from_price'     => $fromPrice ? (float) $fromPrice : null,
        ];
    }
    private function serializeDetail(Hostel $h): array
    {
        $summary = $this->serializeSummary($h);

        $summary['long_description'] = $h->long_description;
        $summary['included_items']   = $h->included_items ?? [];
        $summary['house_rules']      = $h->house_rules ?? [];
        $summary['nearby_places']    = $h->nearby_places ?? [];
        $summary['meta_title']       = $h->meta_title;
        $summary['meta_description'] = $h->meta_description;
        $summary['outlet_name']      = $h->outlet?->name;

        $summary['images'] = $h->images->map(fn ($img) => [
            'id'       => $img->id,
            'url'      => $img->url,
            'caption'  => $img->caption,
            'is_cover' => (bool) $img->is_cover,
        ])->values();

        /*
         * Only return rooms that still have at least one free bed.
         * Full rooms are hidden from the public — users don't need to
         * scroll past them.
         */
        $availableRooms = $h->rooms->filter(
            fn ($r) => max(0, (int) $r->capacity - $r->active_occupants_count) > 0
        );

        $summary['rooms'] = $availableRooms
            ->sortBy('amount_per_bed_per_month')
            ->values()
            ->map(fn ($r) => [
                'id'               => $r->id,
                'room_number'      => $r->room_number,
                'room_type'        => $r->room_type,
                'capacity'         => (int) $r->capacity,
                'active_occupants' => (int) $r->active_occupants_count,
                'available_beds'   => max(0, (int) $r->capacity - $r->active_occupants_count),
                'price_per_month'  => (float) $r->amount_per_bed_per_month,
            ]);

        $summary['all_rooms_full'] = $availableRooms->isEmpty() && $h->rooms->isNotEmpty();

        return $summary;
    }
}