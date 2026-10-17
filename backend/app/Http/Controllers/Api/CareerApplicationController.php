<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CareerApplication;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class CareerApplicationController extends Controller
{
    public function index(Request $request)
    {
        $query = CareerApplication::with(['career:id,title,slug'])
            ->orderByDesc('created_at');

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('career_id')) {
            $query->where('career_id', (int) $request->input('career_id'));
        }

        return $query->limit(500)->get()->map(fn (CareerApplication $a) => $this->serialize($a));
    }

    public function show(CareerApplication $application)
    {
        return $this->serialize($application->load('career', 'reviewer'));
    }

    public function updateStatus(Request $request, CareerApplication $application)
    {
        $data = $request->validate([
            'status'         => ['required', 'in:new,reviewed,shortlisted,rejected,hired'],
            'internal_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $application->update([
            'status'         => $data['status'],
            'internal_notes' => $data['internal_notes'] ?? $application->internal_notes,
            'reviewed_by'    => $request->user()->id,
            'reviewed_at'    => now(),
        ]);

        return $this->serialize($application->fresh()->load('career', 'reviewer'));
    }

    public function download(CareerApplication $application, string $file)
    {
        $path = match ($file) {
            'cv'                => $application->cv_path,
            'application-letter'=> $application->application_letter_path,
            default             => null,
        };

        if (!$path || !Storage::disk('local')->exists($path)) {
            abort(404, 'File not found.');
        }

        $name = match ($file) {
            'cv'                => "CV-{$application->reference}.pdf",
            'application-letter'=> "Letter-{$application->reference}.pdf",
            default             => basename($path),
        };

        return Storage::disk('local')->download($path, $name);
    }

    public function destroy(CareerApplication $application)
    {
        $dir = "career-applications/{$application->id}";
        if (Storage::disk('local')->exists($dir)) {
            Storage::disk('local')->deleteDirectory($dir);
        }
        $application->delete();

        return response()->json(['message' => 'Application deleted']);
    }

    private function serialize(CareerApplication $a): array
    {
        return [
            'id'         => $a->id,
            'reference'  => $a->reference,
            'job_title'  => $a->job_title,
            'status'     => $a->status,
            'status_label' => $a->statusLabel(),

            'full_name'  => $a->full_name,
            'email'      => $a->email,
            'phone'      => $a->phone,

            'cover_letter' => $a->cover_letter,
            'has_cv'       => $a->hasCv(),
            'has_application_letter' => $a->hasApplicationLetter(),

            'internal_notes' => $a->internal_notes,

            'career' => $a->career ? [
                'id'    => $a->career->id,
                'title' => $a->career->title,
                'slug'  => $a->career->slug,
            ] : null,

            'reviewer' => $a->reviewer ? [
                'id'   => $a->reviewer->id,
                'name' => $a->reviewer->full_name ?? $a->reviewer->name ?? null,
            ] : null,

            'reviewed_at' => $a->reviewed_at?->toIso8601String(),
            'created_at'  => $a->created_at?->toIso8601String(),
        ];
    }
}