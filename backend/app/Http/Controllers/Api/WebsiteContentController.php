<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Hostel;
use App\Models\HostelImage;
use App\Models\MenuCategory;
use App\Models\MenuItem;
use App\Models\Outlet;
use App\Models\OutletDeliveryLocation;
use App\Models\SiteSetting;
use App\Models\Testimonial;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class WebsiteContentController extends Controller
{
    private const CACHE_HOSTELS = 'public:hostels:v1';
    private const CACHE_OUTLETS = 'public:outlets:v1';

    private function forgetPublicCaches(): void
    {
        Cache::forget(self::CACHE_HOSTELS);
        Cache::forget(self::CACHE_OUTLETS);
    }

    /* ══════════════════════════════════════════════════════════════
       HOSTELS
       ══════════════════════════════════════════════════════════════ */

    public function hostels()
    {
        return Hostel::with(['images', 'outlet:id,name'])
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (Hostel $h) => $this->serializeHostel($h));
    }

    public function updateHostel(Request $request, Hostel $hostel)
    {
        $data = $request->validate([
            'slug' => [
                'nullable', 'string', 'max:120', 'regex:/^[a-z0-9-]+$/',
                Rule::unique('hostels', 'slug')->ignore($hostel->id),
            ],
            'tagline'          => ['nullable', 'string', 'max:255'],
            'description'      => ['nullable', 'string', 'max:2000'],
            'long_description' => ['nullable', 'string', 'max:10000'],
            'amenities'        => ['nullable', 'array'],
            'amenities.*'      => ['string', 'max:80'],
            'included_items'   => ['nullable', 'array'],
            'included_items.*' => ['string', 'max:150'],
            'house_rules'      => ['nullable', 'array'],
            'house_rules.*'    => ['string', 'max:200'],
            'nearby_places'    => ['nullable', 'array'],
            'nearby_places.*'  => ['string', 'max:150'],
            'meta_title'       => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:255'],
            'is_featured'      => ['sometimes', 'boolean'],
            'sort_order'       => ['sometimes', 'integer', 'min:0', 'max:999'],
        ]);

        if (empty($data['slug']) && empty($hostel->slug)) {
            $data['slug'] = $this->uniqueSlug(Hostel::class, $hostel->name, $hostel->id);
        }

        foreach (['amenities', 'included_items', 'house_rules', 'nearby_places'] as $key) {
            if (array_key_exists($key, $data) && empty($data[$key])) $data[$key] = null;
        }

        $hostel->update($data);
        $this->forgetPublicCaches();

        return $this->serializeHostel($hostel->fresh()->load('images'));
    }

    public function uploadHostelImage(Request $request, Hostel $hostel)
    {
        $data = $request->validate([
            'image'   => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'caption' => ['nullable', 'string', 'max:255'],
        ]);

        return DB::transaction(function () use ($hostel, $data, $request) {
            $path    = $request->file('image')->store("hostels/{$hostel->id}", 'public');
            $isFirst = $hostel->images()->count() === 0;

            $image = HostelImage::create([
                'hostel_id'  => $hostel->id,
                'path'       => $path,
                'caption'    => $data['caption'] ?? null,
                'sort_order' => ($hostel->images()->max('sort_order') ?? -1) + 1,
                'is_cover'   => $isFirst,
            ]);

            if ($isFirst) $hostel->update(['hero_image' => $image->url]);

            $this->forgetPublicCaches();

            return response()->json([
                'image'   => $this->serializeImage($image->fresh()),
                'message' => 'Image uploaded',
            ], 201);
        });
    }

    public function updateHostelImage(Request $request, Hostel $hostel, HostelImage $image)
    {
        abort_if($image->hostel_id !== $hostel->id, 404);

        $data = $request->validate([
            'caption'    => ['nullable', 'string', 'max:255'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'is_cover'   => ['sometimes', 'boolean'],
        ]);

        DB::transaction(function () use ($hostel, $image, $data) {
            if (!empty($data['is_cover'])) {
                $hostel->images()->update(['is_cover' => false]);
                $hostel->update(['hero_image' => $image->url]);
            }
            $image->update($data);
        });

        $this->forgetPublicCaches();

        return $this->serializeImage($image->fresh());
    }

    public function deleteHostelImage(Hostel $hostel, HostelImage $image)
    {
        abort_if($image->hostel_id !== $hostel->id, 404);

        DB::transaction(function () use ($hostel, $image) {
            $wasCover = $image->is_cover;
            $path     = $image->path;

            $image->delete();
            Storage::disk('public')->delete($path);

            if ($wasCover) {
                $next = $hostel->images()->orderBy('sort_order')->first();
                if ($next) {
                    $next->update(['is_cover' => true]);
                    $hostel->update(['hero_image' => $next->url]);
                } else {
                    $hostel->update(['hero_image' => null]);
                }
            }
        });

        $this->forgetPublicCaches();

        return response()->json(['message' => 'Image deleted']);
    }

    public function reorderHostelImages(Request $request, Hostel $hostel)
    {
        $data = $request->validate([
            'order'   => ['required', 'array', 'min:1'],
            'order.*' => ['integer', 'exists:hostel_images,id'],
        ]);

        DB::transaction(function () use ($hostel, $data) {
            foreach ($data['order'] as $i => $id) {
                HostelImage::where('id', $id)
                    ->where('hostel_id', $hostel->id)
                    ->update(['sort_order' => $i]);
            }
        });

        $this->forgetPublicCaches();

        return $hostel->images()->get()->map(fn ($i) => $this->serializeImage($i));
    }

    /* ══════════════════════════════════════════════════════════════
       OUTLETS
       ══════════════════════════════════════════════════════════════ */

    public function outlets()
    {
        return Outlet::with(['menuCategories.menuItems', 'deliveryLocations'])
            ->orderBy('name')
            ->get()
            ->map(fn (Outlet $o) => $this->serializeOutlet($o));
    }

    public function updateOutlet(Request $request, Outlet $outlet)
    {
        $data = $request->validate([
            'slug' => [
                'nullable', 'string', 'max:120', 'regex:/^[a-z0-9-]+$/',
                Rule::unique('outlets', 'slug')->ignore($outlet->id),
            ],
            'tagline'          => ['nullable', 'string', 'max:255'],
            'description'      => ['nullable', 'string', 'max:2000'],
            'long_description' => ['nullable', 'string', 'max:10000'],

            'opening_hours'          => ['nullable', 'array'],
            'opening_hours.*.day'    => ['required_with:opening_hours', 'string', 'max:20'],
            'opening_hours.*.open'   => ['nullable', 'string', 'max:10'],
            'opening_hours.*.close'  => ['nullable', 'string', 'max:10'],
            'opening_hours.*.closed' => ['nullable', 'boolean'],

            'features'         => ['nullable', 'array'],
            'features.*'       => ['string', 'max:80'],
            'phone'            => ['nullable', 'string', 'max:30'],
            'email'            => ['nullable', 'email', 'max:255'],
            'map_embed_url'    => ['nullable', 'string', 'max:2000'],
            'meta_title'       => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:255'],
            'is_published'     => ['sometimes', 'boolean'],

            /* Fulfilment & packaging */
            'delivery_enabled'    => ['sometimes', 'boolean'],
            'takeaway_box_fee'    => ['sometimes', 'numeric', 'min:0'],
            'allow_own_container' => ['sometimes', 'boolean'],
        ]);

        if (empty($data['slug']) && empty($outlet->slug)) {
            $data['slug'] = $this->uniqueSlug(Outlet::class, $outlet->name, $outlet->id);
        }

        foreach (['opening_hours', 'features'] as $key) {
            if (array_key_exists($key, $data) && empty($data[$key])) $data[$key] = null;
        }

        $outlet->update($data);
        $this->forgetPublicCaches();

        return $this->serializeOutlet(
            $outlet->fresh()->load(['menuCategories.menuItems', 'deliveryLocations'])
        );
    }

    public function uploadOutletImage(Request $request, Outlet $outlet)
    {
        $data = $request->validate([
            'image'   => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'role'    => ['required', 'in:hero,gallery'],
            'caption' => ['nullable', 'string', 'max:255'],
        ]);

        $path = $request->file('image')->store("outlets/{$outlet->id}", 'public');
        $url  = Storage::disk('public')->url($path);

        if ($data['role'] === 'hero') {
            $old = $outlet->hero_image;
            if ($old && str_contains($old, '/storage/')) {
                Storage::disk('public')->delete(Str::after($old, '/storage/'));
            }
            $outlet->update(['hero_image' => $url]);
            $this->forgetPublicCaches();
            return response()->json(['role' => 'hero', 'url' => $url], 201);
        }

        $gallery   = $outlet->gallery ?? [];
        $gallery[] = ['url' => $url, 'caption' => $data['caption'] ?? null];
        $outlet->update(['gallery' => $gallery]);
        $this->forgetPublicCaches();

        return response()->json(['role' => 'gallery', 'url' => $url, 'gallery' => $gallery], 201);
    }

    public function deleteOutletGalleryImage(Request $request, Outlet $outlet)
    {
        $data = $request->validate(['url' => ['required', 'string', 'max:2000']]);

        $gallery = collect($outlet->gallery ?? [])
            ->reject(fn ($g) => ($g['url'] ?? null) === $data['url'])
            ->values()->all();

        $outlet->update(['gallery' => $gallery]);

        if (str_contains($data['url'], '/storage/')) {
            Storage::disk('public')->delete(Str::after($data['url'], '/storage/'));
        }

        $this->forgetPublicCaches();

        return response()->json(['gallery' => $gallery]);
    }

    /* ── Delivery locations ───────────────────────────────────── */

    public function storeDeliveryLocation(Request $request, Outlet $outlet)
    {
        $data = $request->validate([
            'name'      => ['required', 'string', 'max:120'],
            'fee'       => ['required', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $loc = $outlet->deliveryLocations()->create([
            'name'       => $data['name'],
            'fee'        => $data['fee'],
            'is_active'  => $data['is_active'] ?? true,
            'sort_order' => ($outlet->deliveryLocations()->max('sort_order') ?? -1) + 1,
        ]);

        $this->forgetPublicCaches();

        return response()->json($loc, 201);
    }

    public function updateDeliveryLocation(Request $request, OutletDeliveryLocation $location)
    {
        $data = $request->validate([
            'name'       => ['sometimes', 'string', 'max:120'],
            'fee'        => ['sometimes', 'numeric', 'min:0'],
            'is_active'  => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
        ]);

        $location->update($data);
        $this->forgetPublicCaches();

        return response()->json($location->fresh());
    }

    public function destroyDeliveryLocation(OutletDeliveryLocation $location)
    {
        $location->delete();
        $this->forgetPublicCaches();
        return response()->json(['message' => 'Location removed']);
    }

    /* ══════════════════════════════════════════════════════════════
       MENU — CATEGORIES
       ══════════════════════════════════════════════════════════════ */

    public function menu(Outlet $outlet)
    {
        return $outlet->menuCategories()
            ->with('menuItems')
            ->orderBy('sort_order')
            ->get()
            ->map(fn (MenuCategory $c) => $this->serializeCategory($c));
    }

    public function storeCategory(Request $request, Outlet $outlet)
    {
        $data = $request->validate([
            'name'        => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_visible'  => ['sometimes', 'boolean'],
        ]);

        $cat = $outlet->menuCategories()->create([
            'name'        => $data['name'],
            'description' => $data['description'] ?? null,
            'is_visible'  => $data['is_visible'] ?? true,
            'sort_order'  => ($outlet->menuCategories()->max('sort_order') ?? -1) + 1,
        ]);

        $this->forgetPublicCaches();

        return response()->json($this->serializeCategory($cat->load('menuItems')), 201);
    }

    public function updateCategory(Request $request, MenuCategory $category)
    {
        $data = $request->validate([
            'name'        => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_visible'  => ['sometimes', 'boolean'],
            'sort_order'  => ['sometimes', 'integer', 'min:0'],
        ]);

        $category->update($data);
        $this->forgetPublicCaches();

        return $this->serializeCategory($category->fresh()->load('menuItems'));
    }

    public function destroyCategory(MenuCategory $category)
    {
        DB::transaction(function () use ($category) {
            MenuItem::where('menu_category_id', $category->id)
                ->update(['menu_category_id' => null]);
            $category->delete();
        });

        $this->forgetPublicCaches();

        return response()->json(['message' => 'Category deleted']);
    }

    /* ══════════════════════════════════════════════════════════════
       MENU — ITEMS
       ══════════════════════════════════════════════════════════════ */

    public function storeMenuItem(Request $request, Outlet $outlet)
    {
        $data = $request->validate([
            'inventory_item_id' => ['nullable', 'exists:inventory_items,id'],
            'menu_category_id'  => ['nullable', 'exists:menu_categories,id'],
            'name'              => ['required_without:inventory_item_id', 'nullable', 'string', 'max:150'],
            'description'       => ['nullable', 'string', 'max:1000'],
            'price'             => ['required', 'numeric', 'min:0'],
            'is_available'      => ['sometimes', 'boolean'],
            'is_featured'       => ['sometimes', 'boolean'],
        ]);

        if (!empty($data['menu_category_id'])) {
            $owns = MenuCategory::where('id', $data['menu_category_id'])
                ->where('outlet_id', $outlet->id)
                ->exists();
            if (!$owns) {
                return response()->json(['error' => 'The selected category does not belong to this outlet.'], 422);
            }
        }

        $item = MenuItem::create([
            'outlet_id'         => $outlet->id,
            'inventory_item_id' => $data['inventory_item_id'] ?? null,
            'menu_category_id'  => $data['menu_category_id'] ?? null,
            'name'              => $this->cleanString($data['name'] ?? null),
            'description'       => $this->cleanString($data['description'] ?? null),
            'price'             => $data['price'],
            'is_available'      => $data['is_available'] ?? true,
            'is_featured'       => $data['is_featured'] ?? false,
            'sort_order'        => (MenuItem::where('outlet_id', $outlet->id)->max('sort_order') ?? -1) + 1,
        ]);

        $this->forgetPublicCaches();

        return response()->json($this->serializeMenuItem($item->fresh()), 201);
    }

    public function storeMenuItemsBulk(Request $request, Outlet $outlet)
    {
        $data = $request->validate([
            'items'                    => ['required', 'array', 'min:1', 'max:100'],
            'items.*.name'             => ['required', 'string', 'max:150'],
            'items.*.description'      => ['nullable', 'string', 'max:1000'],
            'items.*.price'            => ['required', 'numeric', 'min:0'],
            'items.*.menu_category_id' => ['nullable', 'exists:menu_categories,id'],
            'items.*.is_available'     => ['sometimes', 'boolean'],
            'items.*.is_featured'      => ['sometimes', 'boolean'],
        ]);

        $categoryIds = collect($data['items'])->pluck('menu_category_id')
            ->filter()->unique()->values();

        if ($categoryIds->isNotEmpty()) {
            $validCount = MenuCategory::whereIn('id', $categoryIds)
                ->where('outlet_id', $outlet->id)
                ->count();
            if ($validCount !== $categoryIds->count()) {
                return response()->json([
                    'error' => 'One or more selected categories do not belong to this outlet.',
                ], 422);
            }
        }

        return DB::transaction(function () use ($data, $outlet) {
            $nextSort = (MenuItem::where('outlet_id', $outlet->id)->max('sort_order') ?? -1) + 1;
            $created  = [];

            foreach ($data['items'] as $row) {
                $name = $this->cleanString($row['name'] ?? null);
                if (!$name) continue;

                $item = MenuItem::create([
                    'outlet_id'         => $outlet->id,
                    'inventory_item_id' => null,
                    'menu_category_id'  => $row['menu_category_id'] ?? null,
                    'name'              => $name,
                    'description'       => $this->cleanString($row['description'] ?? null),
                    'price'             => $row['price'],
                    'is_available'      => $row['is_available'] ?? true,
                    'is_featured'       => $row['is_featured'] ?? false,
                    'sort_order'        => $nextSort++,
                ]);

                $created[] = $this->serializeMenuItem($item->fresh());
            }

            $this->forgetPublicCaches();

            return response()->json([
                'message' => count($created) . ' item(s) created',
                'created' => $created,
                'count'   => count($created),
            ], 201);
        });
    }

    public function updateMenuItem(Request $request, MenuItem $item)
    {
        $data = $request->validate([
            'menu_category_id' => ['nullable', 'exists:menu_categories,id'],
            'name'             => ['sometimes', 'nullable', 'string', 'max:150'],
            'description'      => ['nullable', 'string', 'max:1000'],
            'price'            => ['sometimes', 'numeric', 'min:0'],
            'is_available'     => ['sometimes', 'boolean'],
            'is_featured'      => ['sometimes', 'boolean'],
            'sort_order'       => ['sometimes', 'integer', 'min:0'],
        ]);

        if (!empty($data['menu_category_id'])) {
            $owns = MenuCategory::where('id', $data['menu_category_id'])
                ->where('outlet_id', $item->outlet_id)
                ->exists();
            if (!$owns) {
                return response()->json(['error' => 'The selected category does not belong to this outlet.'], 422);
            }
        }

        if (array_key_exists('name', $data))        $data['name']        = $this->cleanString($data['name']);
        if (array_key_exists('description', $data)) $data['description'] = $this->cleanString($data['description']);

        $item->update($data);
        $this->forgetPublicCaches();

        return $this->serializeMenuItem($item->fresh());
    }

    public function destroyMenuItem(MenuItem $item)
    {
        if ($item->image && str_contains($item->image, '/storage/')) {
            Storage::disk('public')->delete(Str::after($item->image, '/storage/'));
        }
        $item->delete();
        $this->forgetPublicCaches();
        return response()->json(['message' => 'Menu item deleted']);
    }

    public function uploadMenuItemImage(Request $request, MenuItem $item)
    {
        $request->validate([
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        if ($item->image && str_contains($item->image, '/storage/')) {
            Storage::disk('public')->delete(Str::after($item->image, '/storage/'));
        }

        $path = $request->file('image')->store("menu/{$item->id}", 'public');
        $url  = Storage::disk('public')->url($path);
        $item->update(['image' => $url]);
        $this->forgetPublicCaches();

        return response()->json(['image' => $url], 201);
    }

    /* ══════════════════════════════════════════════════════════════
       TESTIMONIALS
       ══════════════════════════════════════════════════════════════ */

    public function testimonials()
    {
        return Testimonial::orderBy('sort_order')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Testimonial $t) => $this->serializeTestimonial($t));
    }

    public function storeTestimonial(Request $request)
    {
        $data = $request->validate([
            'name'         => ['required', 'string', 'max:120'],
            'role'         => ['nullable', 'string', 'max:120'],
            'quote'        => ['required', 'string', 'max:1000'],
            'avatar_url'   => ['nullable', 'string', 'max:2000'],
            'is_published' => ['sometimes', 'boolean'],
        ]);

        $t = Testimonial::create([
            'name'         => $data['name'],
            'role'         => $data['role'] ?? null,
            'quote'        => $data['quote'],
            'avatar_url'   => $data['avatar_url'] ?? null,
            'is_published' => $data['is_published'] ?? true,
            'sort_order'   => (Testimonial::max('sort_order') ?? -1) + 1,
        ]);

        $this->forgetPublicCaches();

        return response()->json($this->serializeTestimonial($t), 201);
    }

    public function updateTestimonial(Request $request, Testimonial $testimonial)
    {
        $data = $request->validate([
            'name'         => ['sometimes', 'string', 'max:120'],
            'role'         => ['nullable', 'string', 'max:120'],
            'quote'        => ['sometimes', 'string', 'max:1000'],
            'avatar_url'   => ['nullable', 'string', 'max:2000'],
            'is_published' => ['sometimes', 'boolean'],
            'sort_order'   => ['sometimes', 'integer', 'min:0'],
        ]);

        $testimonial->update($data);
        $this->forgetPublicCaches();

        return $this->serializeTestimonial($testimonial->fresh());
    }

    public function destroyTestimonial(Testimonial $testimonial)
    {
        $testimonial->delete();
        $this->forgetPublicCaches();
        return response()->json(['message' => 'Testimonial deleted']);
    }

    /* ══════════════════════════════════════════════════════════════
       SITE SETTINGS
       ══════════════════════════════════════════════════════════════ */

    public function settings()
    {
        return SiteSetting::query()->orderBy('key')->get()->pluck('value', 'key');
    }

    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'settings'   => ['required', 'array'],
            'settings.*' => ['nullable', 'string', 'max:20000'],
        ]);

        DB::transaction(function () use ($data) {
            foreach ($data['settings'] as $key => $value) {
                if (!is_string($key) || $key === '') continue;
                SiteSetting::put($key, $value);
            }
        });

        $this->forgetPublicCaches();

        return response()->json([
            'message'  => 'Settings saved',
            'settings' => $this->settings(),
        ]);
    }

    /* ══════════════════════════════════════════════════════════════
       SERIALIZERS
       ══════════════════════════════════════════════════════════════ */

    private function serializeHostel(Hostel $h): array
    {
        return [
            'id'               => $h->id,
            'name'             => $h->name,
            'gender'           => $h->gender,
            'is_active'        => (bool) $h->is_active,
            'outlet_id'        => $h->outlet_id,
            'outlet_name'      => $h->outlet?->name,
            'slug'             => $h->slug,
            'tagline'          => $h->tagline,
            'description'      => $h->description,
            'long_description' => $h->long_description,
            'hero_image'       => $h->hero_image,
            'amenities'        => $h->amenities ?? [],
            'included_items'   => $h->included_items ?? [],
            'house_rules'      => $h->house_rules ?? [],
            'nearby_places'    => $h->nearby_places ?? [],
            'meta_title'       => $h->meta_title,
            'meta_description' => $h->meta_description,
            'is_featured'      => (bool) $h->is_featured,
            'sort_order'       => (int) $h->sort_order,
            'images'           => $h->images->map(fn (HostelImage $i) => $this->serializeImage($i))->values(),
        ];
    }

    private function serializeImage(HostelImage $img): array
    {
        return [
            'id'         => $img->id,
            'url'        => $img->url,
            'caption'    => $img->caption,
            'sort_order' => (int) $img->sort_order,
            'is_cover'   => (bool) $img->is_cover,
        ];
    }

    private function serializeOutlet(Outlet $o): array
    {
        return [
            'id'                  => $o->id,
            'name'                => $o->name,
            'type'                => $o->type,
            'campus'              => $o->campus,
            'location'            => $o->location,
            'inventory_outlet_id' => $o->inventory_outlet_id,
            'slug'                => $o->slug,
            'tagline'             => $o->tagline,
            'description'         => $o->description,
            'long_description'    => $o->long_description,
            'hero_image'          => $o->hero_image,
            'gallery'             => $o->gallery ?? [],
            'opening_hours'       => $o->opening_hours ?? [],
            'features'            => $o->features ?? [],
            'phone'               => $o->phone,
            'email'               => $o->email,
            'map_embed_url'       => $o->map_embed_url,
            'meta_title'          => $o->meta_title,
            'meta_description'    => $o->meta_description,
            'is_published'        => (bool) $o->is_published,

            /* Fulfilment & packaging */
            'delivery_enabled'    => (bool) ($o->delivery_enabled ?? false),
            'takeaway_box_fee'    => (float) ($o->takeaway_box_fee ?? 0),
            'allow_own_container' => (bool) ($o->allow_own_container ?? true),

            'delivery_locations' => $o->deliveryLocations
                ->map(fn ($l) => [
                    'id'         => $l->id,
                    'name'       => $l->name,
                    'fee'        => (float) $l->fee,
                    'is_active'  => (bool) $l->is_active,
                    'sort_order' => (int) $l->sort_order,
                ])->values()->all(),

            'menu_categories' => $o->menuCategories
                ->map(fn (MenuCategory $c) => $this->serializeCategory($c))
                ->values(),
        ];
    }

    private function serializeCategory(MenuCategory $c): array
    {
        return [
            'id'          => $c->id,
            'outlet_id'   => $c->outlet_id,
            'name'        => $c->name,
            'description' => $c->description,
            'sort_order'  => (int) $c->sort_order,
            'is_visible'  => (bool) $c->is_visible,
            'menu_items'  => $c->menuItems
                ->map(fn (MenuItem $m) => $this->serializeMenuItem($m))
                ->values(),
        ];
    }

    private function serializeMenuItem(MenuItem $m): array
    {
        return [
            'id'                => $m->id,
            'outlet_id'         => $m->outlet_id,
            'menu_category_id'  => $m->menu_category_id,
            'inventory_item_id' => $m->inventory_item_id,
            'name'              => $m->name,
            'description'       => $m->description,
            'price'             => (float) $m->price,
            'image'             => $m->image,
            'is_available'      => (bool) $m->is_available,
            'is_featured'       => (bool) $m->is_featured,
            'sort_order'        => (int) $m->sort_order,
        ];
    }

    private function serializeTestimonial(Testimonial $t): array
    {
        return [
            'id'           => $t->id,
            'name'         => $t->name,
            'role'         => $t->role,
            'quote'        => $t->quote,
            'avatar_url'   => $t->avatar_url,
            'is_published' => (bool) $t->is_published,
            'sort_order'   => (int) $t->sort_order,
            'created_at'   => $t->created_at?->toIso8601String(),
        ];
    }

    /* ══════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════ */

    private function cleanString(?string $value): ?string
    {
        if ($value === null) return null;
        $trimmed = trim($value);
        return $trimmed === '' ? null : $trimmed;
    }

    private function uniqueSlug(string $modelClass, string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name) ?: 'item';
        $slug = $base;
        $i    = 1;

        while (
            $modelClass::query()
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where('slug', $slug)
                ->exists()
        ) {
            $i++;
            $slug = "{$base}-{$i}";
            if ($i > 500) {
                $slug = "{$base}-" . Str::random(5);
                break;
            }
        }

        return $slug;
    }
}