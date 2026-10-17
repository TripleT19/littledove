<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Career;
use Illuminate\Http\Request;

class CareerController extends Controller
{
    public function index()
    {
        return Career::orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Career $c) => $this->serialize($c, admin: true));
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules());
        $data['slug'] = Career::generateSlug($data['title']);

        $career = Career::create($data);

        return response()->json(
            $this->serialize($career->fresh(), admin: true),
            201,
        );
    }

    public function update(Request $request, Career $career)
    {
        $data = $request->validate($this->rules($career->id));

        /* Only regenerate slug if title changed */
        if (isset($data['title']) && $data['title'] !== $career->title) {
            $data['slug'] = Career::generateSlug($data['title'], $career->id);
        }

        $career->update($data);

        return $this->serialize($career->fresh(), admin: true);
    }

    public function destroy(Career $career)
    {
        $career->delete();
        return response()->json(['message' => 'Job posting deleted']);
    }

    public function togglePublish(Career $career)
    {
        $career->update(['is_published' => !$career->is_published]);
        return $this->serialize($career->fresh(), admin: true);
    }

    private function rules(?int $ignoreId = null): array
    {
        return [
            'title'                => ['required', 'string', 'max:150'],
            'department'           => ['nullable', 'string', 'max:100'],
            'location'             => ['nullable', 'string', 'max:150'],
            'job_type'             => ['required', 'in:full_time,part_time,contract,internship,casual'],
            'description'          => ['nullable', 'string', 'max:500'],
            'long_description'     => ['nullable', 'string', 'max:10000'],
            'responsibilities'     => ['nullable', 'array'],
            'responsibilities.*'   => ['string', 'max:500'],
            'requirements'         => ['nullable', 'array'],
            'requirements.*'       => ['string', 'max:500'],
            'benefits'             => ['nullable', 'array'],
            'benefits.*'           => ['string', 'max:500'],
            'salary_range'         => ['nullable', 'string', 'max:100'],
            'closing_date'         => ['nullable', 'date'],
            'positions_available'  => ['sometimes', 'integer', 'min:1', 'max:999'],
            'is_published'         => ['sometimes', 'boolean'],
            'is_featured'          => ['sometimes', 'boolean'],
            'sort_order'           => ['sometimes', 'integer', 'min:0'],
        ];
    }

    private function serialize(Career $c, bool $admin = false): array
    {
        $base = [
            'id'                 => $c->id,
            'title'              => $c->title,
            'slug'               => $c->slug,
            'department'         => $c->department,
            'location'           => $c->location,
            'job_type'           => $c->job_type,
            'job_type_label'     => $c->job_type_label,
            'description'        => $c->description,
            'long_description'   => $c->long_description,
            'responsibilities'   => $c->responsibilities ?? [],
            'requirements'       => $c->requirements ?? [],
            'benefits'           => $c->benefits ?? [],
            'salary_range'       => $c->salary_range,
            'closing_date'       => $c->closing_date?->toDateString(),
            'days_remaining'     => $c->days_remaining,
            'positions_available'=> $c->positions_available,
            'is_featured'        => (bool) $c->is_featured,
            'is_open'            => $c->isOpen(),
            'created_at'         => $c->created_at?->toIso8601String(),
        ];

        if ($admin) {
            $base['is_published'] = (bool) $c->is_published;
            $base['sort_order']   = (int) $c->sort_order;
            $base['updated_at']   = $c->updated_at?->toIso8601String();
        }

        return $base;
    }
}