<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Career extends Model
{
    protected $fillable = [
        'title',
        'slug',
        'department',
        'location',
        'job_type',
        'description',
        'long_description',
        'responsibilities',
        'requirements',
        'benefits',
        'salary_range',
        'closing_date',
        'positions_available',
        'is_published',
        'is_featured',
        'sort_order',
    ];

    protected $casts = [
        'responsibilities'    => 'array',
        'requirements'        => 'array',
        'benefits'            => 'array',
        'closing_date'        => 'date',
        'is_published'        => 'boolean',
        'is_featured'         => 'boolean',
        'positions_available' => 'integer',
        'sort_order'          => 'integer',
    ];

    /* ══════════════════════════════════════════════════════════════
       RELATIONSHIPS
       ══════════════════════════════════════════════════════════════ */

    public function applications(): HasMany
    {
        return $this->hasMany(CareerApplication::class)->orderByDesc('created_at');
    }

    /* ══════════════════════════════════════════════════════════════
       ROUTE BINDING
       ─────────────────────────────────────────────────────────────
       Public URLs use the slug (`/careers/senior-chef`).
       Admin routes + the apply modal send the numeric ID
       (`PATCH /careers/1`, `POST /careers/1/apply`).

       `resolveRouteBinding` accepts both:
         • numeric → look up by ID first
         • anything else → look up by slug
       ══════════════════════════════════════════════════════════════ */

    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    public function resolveRouteBinding($value, $field = null): ?self
    {
        // Numeric values → try ID first (admin routes + apply modal)
        if (is_numeric($value)) {
            $byId = static::query()->where('id', $value)->first();
            if ($byId) {
                return $byId;
            }
        }

        // Everything else → slug (public detail page)
        return static::query()->where('slug', $value)->first();
    }

    /* ══════════════════════════════════════════════════════════════
       SLUG GENERATION
       ══════════════════════════════════════════════════════════════ */

    public static function generateSlug(string $title, ?int $ignoreId = null): string
    {
        $base = Str::slug($title) ?: 'job';
        $slug = $base;
        $i    = 1;

        while (
            self::query()
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where('slug', $slug)
                ->exists()
        ) {
            $i++;
            $slug = "{$base}-{$i}";

            if ($i > 100) {
                $slug = "{$base}-" . Str::random(5);
                break;
            }
        }

        return $slug;
    }

    /* ══════════════════════════════════════════════════════════════
       STATE HELPERS
       ══════════════════════════════════════════════════════════════ */

    public function isOpen(): bool
    {
        if (!$this->closing_date) {
            return true;
        }

        $closing = Carbon::parse($this->closing_date)->startOfDay();

        return $closing->isFuture() || $closing->isToday();
    }

    public function isClosed(): bool
    {
        return !$this->isOpen();
    }

    /* ══════════════════════════════════════════════════════════════
       ACCESSORS
       ══════════════════════════════════════════════════════════════ */

    public function getDaysRemainingAttribute(): ?int
    {
        if (!$this->closing_date) {
            return null;
        }

        return max(0, (int) now()->startOfDay()->diffInDays(
            Carbon::parse($this->closing_date)->startOfDay(),
            false,
        ));
    }

    public function getJobTypeLabelAttribute(): string
    {
        return match ($this->job_type) {
            'full_time'  => 'Full-time',
            'part_time'  => 'Part-time',
            'contract'   => 'Contract',
            'internship' => 'Internship',
            'casual'     => 'Casual',
            default      => ucfirst((string) $this->job_type),
        };
    }

    /* ══════════════════════════════════════════════════════════════
       SCOPES
       ══════════════════════════════════════════════════════════════ */

    public function scopePublished($query)
    {
        return $query->where('is_published', true);
    }

    public function scopeOpen($query)
    {
        return $query
            ->where('is_published', true)
            ->where(function ($q) {
                $q->whereNull('closing_date')
                  ->orWhere('closing_date', '>=', now()->toDateString());
            });
    }

    public function scopeOrdered($query)
    {
        return $query
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderByDesc('created_at');
    }
}