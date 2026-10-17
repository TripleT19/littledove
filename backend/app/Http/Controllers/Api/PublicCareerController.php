<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Career;
use Illuminate\Http\Request;

class PublicCareerController extends Controller
{
    /**
     * GET /api/public/careers
     *
     * Query params:
     *   ?include_closed=1  → include jobs whose closing_date has passed
     *   ?debug=1           → return counts + a sample row for diagnosis
     *                        instead of the normal list
     */
    public function index(Request $request)
    {
        /* ── Debug mode ──────────────────────────────────── */
        if ($request->boolean('debug')) {
            return response()->json([
                'total_careers'     => Career::count(),
                'published_careers' => Career::where('is_published', true)->count(),
                'open_careers'      => Career::where('is_published', true)
                    ->where(function ($q) {
                        $q->whereNull('closing_date')
                          ->orWhereDate('closing_date', '>=', now()->toDateString());
                    })
                    ->count(),
                'sample_row'        => Career::first(),
                'today'             => now()->toDateString(),
            ]);
        }

        /* ── Normal listing ─────────────────────────────── */
        $includeClosed = $request->boolean('include_closed');

        $query = Career::query()->where('is_published', true);

        if (!$includeClosed) {
            $query->where(function ($q) {
                $q->whereNull('closing_date')
                  ->orWhereDate('closing_date', '>=', now()->toDateString());
            });
        }

        $careers = $query
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderByDesc('created_at')
            ->get();

        return $careers->map(fn (Career $c) => $this->serialize($c));
    }

    /**
     * GET /api/public/careers/{slug}
     *
     * Accepts a slug OR a numeric ID — the same dual binding used by
     * the Career model so deep links like /careers/5 keep working.
     */
    public function show(string $slug)
    {
        $career = Career::query()
            ->when(is_numeric($slug), fn ($q) => $q->where('id', $slug))
            ->when(!is_numeric($slug), fn ($q) => $q->where('slug', $slug))
            ->where('is_published', true)
            ->firstOrFail();

        return $this->serialize($career);
    }

    /**
     * Shape the response the frontend expects.
     */
    private function serialize(Career $c): array
    {
        return [
            'id'                  => $c->id,
            'title'               => $c->title,
            'slug'                => $c->slug,
            'department'          => $c->department,
            'location'            => $c->location,
            'job_type'            => $c->job_type,
            'job_type_label'      => $c->job_type_label,
            'description'         => $c->description,
            'long_description'    => $c->long_description,
            'responsibilities'    => $c->responsibilities ?? [],
            'requirements'        => $c->requirements ?? [],
            'benefits'            => $c->benefits ?? [],
            'salary_range'        => $c->salary_range,
            'closing_date'        => $c->closing_date?->toDateString(),
            'days_remaining'      => $c->days_remaining,
            'positions_available' => (int) $c->positions_available,
            'is_featured'         => (bool) $c->is_featured,
            'is_open'             => $c->isOpen(),
            'created_at'          => $c->created_at?->toIso8601String(),
        ];
    }
}