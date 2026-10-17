<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Outlet;

class PublicOutletController extends Controller
{
    private const FOOD_TYPES = ['restaurant', 'cafe', 'cafeteria'];

    public function index()
    {
        $outlets = Outlet::query()
            ->where('is_published', true)
            ->whereIn('type', self::FOOD_TYPES)
            ->with(['menuCategories.menuItems', 'deliveryLocations'])
            ->orderByRaw("FIELD(type, 'restaurant', 'cafe', 'cafeteria')")
            ->orderBy('name')
            ->get();

        return $outlets->map(fn (Outlet $o) => $this->serializeSummary($o));
    }

    public function show(string $slug)
    {
        $outlet = Outlet::query()
            ->where('slug', $slug)
            ->where('is_published', true)
            ->whereIn('type', self::FOOD_TYPES)
            ->with(['menuCategories.menuItems', 'deliveryLocations'])
            ->firstOrFail();

        return $this->serializeDetail($outlet);
    }

    public function menu(string $slug)
    {
        $outlet = Outlet::query()
            ->where('slug', $slug)
            ->where('is_published', true)
            ->whereIn('type', self::FOOD_TYPES)
            ->with('menuCategories.menuItems')
            ->firstOrFail();

        return $this->serializeMenu($outlet);
    }

    /* ══════════════════════════════════════════════════════════════
       SERIALIZERS
       ══════════════════════════════════════════════════════════════ */

    private function serializeSummary(Outlet $o): array
    {
        return [
            'id'              => $o->id,
            'slug'            => $o->slug,
            'name'            => $o->name,
            'type'            => $o->type,
            'campus'          => $o->campus,
            'location'        => $o->location,
            'tagline'         => $o->tagline,
            'description'     => $o->description,
            'hero_image'      => $o->hero_image,
            'opening_hours'   => $o->opening_hours ?? [],
            'features'        => $o->features ?? [],
            'phone'           => $o->phone,

            /* Fulfillment config surfaced to the client */
            'delivery_enabled'    => (bool) ($o->delivery_enabled ?? false),
            'takeaway_box_fee'    => (float) ($o->takeaway_box_fee ?? 0),
            'allow_own_container' => (bool) ($o->allow_own_container ?? true),

            'menu_item_count' => $o->menuCategories
                ->flatMap(fn ($c) => $c->menuItems)
                ->where('is_available', true)
                ->count(),
            'from_price'      => $this->minAvailablePrice($o),
        ];
    }

    private function serializeDetail(Outlet $o): array
    {
        return [
            ...$this->serializeSummary($o),
            'long_description' => $o->long_description,
            'gallery'          => $o->gallery ?? [],
            'email'            => $o->email,
            'map_embed_url'    => $o->map_embed_url,
            'meta_title'       => $o->meta_title,
            'meta_description' => $o->meta_description,

            /* Only active delivery locations, ordered by sort_order */
            'delivery_locations' => $o->deliveryLocations
                ->where('is_active', true)
                ->map(fn ($l) => [
                    'id'   => $l->id,
                    'name' => $l->name,
                    'fee'  => (float) $l->fee,
                ])
                ->values()
                ->all(),

            'menu'        => $this->serializeMenu($o),
            'today_hours' => $this->todayHours($o),
            'is_open_now' => $this->isOpenNow($o),
        ];
    }

    private function serializeMenu(Outlet $o): array
    {
        return $o->menuCategories
            ->where('is_visible', true)
            ->sortBy('sort_order')
            ->map(function ($cat) {
                $items = $cat->menuItems->sortBy('sort_order')->values();

                return [
                    'id'          => $cat->id,
                    'name'        => $cat->name,
                    'description' => $cat->description,
                    'items'       => $items->map(fn ($m) => [
                        'id'           => $m->id,
                        'name'         => $m->name,
                        'description'  => $m->description,
                        'price'        => (float) $m->price,
                        'image'        => $m->image,
                        'is_available' => (bool) $m->is_available,
                        'is_featured'  => (bool) $m->is_featured,
                    ])->all(),
                ];
            })
            ->values()
            ->all();
    }

    /* ══════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════ */

    private function minAvailablePrice(Outlet $o): ?float
    {
        $price = $o->menuCategories
            ->flatMap(fn ($c) => $c->menuItems)
            ->where('is_available', true)
            ->min('price');

        return $price !== null ? (float) $price : null;
    }

    private function todayHours(Outlet $o): ?array
    {
        $hours = $o->opening_hours ?? [];
        if (empty($hours)) return null;

        $today = now()->format('l');
        foreach ($hours as $h) {
            if (($h['day'] ?? '') === $today) return $h;
        }
        return null;
    }

    private function isOpenNow(Outlet $o): bool
    {
        $today = $this->todayHours($o);
        if (!$today || !empty($today['closed'])) return false;
        if (empty($today['open']) || empty($today['close'])) return false;

        try {
            $now   = now();
            $open  = \Carbon\Carbon::createFromFormat('H:i', $today['open']);
            $close = \Carbon\Carbon::createFromFormat('H:i', $today['close']);

            if ($close->lessThan($open)) {
                return $now->gte($open) || $now->lte($close);
            }
            return $now->gte($open) && $now->lte($close);
        } catch (\Throwable) {
            return false;
        }
    }
}