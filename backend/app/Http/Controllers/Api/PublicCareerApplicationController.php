<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\CareerApplicationReceivedMail;
use App\Models\Career;
use App\Models\CareerApplication;
use App\Models\SiteSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;

class PublicCareerApplicationController extends Controller
{
    private const FILE_RULES = ['nullable', 'file', 'mimes:pdf,doc,docx', 'max:10240'];

    public function store(Request $request, Career $career)
    {
        if (!$career->is_published) {
            return response()->json(['error' => 'This position is no longer available.'], 422);
        }
        if (!$career->isOpen()) {
            return response()->json(['error' => 'Applications for this position have closed.'], 422);
        }

        $data = $request->validate([
            'full_name'    => ['required', 'string', 'min:2', 'max:150'],
            'email'        => ['required', 'email', 'max:255'],
            'phone'        => ['required', 'string', 'min:7', 'max:40'],
            'cover_letter' => ['nullable', 'string', 'max:5000'],
            'cv'           => self::FILE_RULES,
            'application_letter' => self::FILE_RULES,
        ], [
            'full_name.required' => 'Your full name is required.',
            'email.required'     => 'Your email is required.',
            'phone.required'     => 'A phone number is required.',
            'cv.mimes'           => 'CV must be a PDF, DOC, or DOCX file.',
            'cv.max'             => 'CV must be less than 10 MB.',
            'application_letter.mimes' => 'Application letter must be PDF, DOC, or DOCX.',
            'application_letter.max'   => 'Application letter must be less than 10 MB.',
        ]);

        /* ── Must provide at least one form of application ── */
        $hasText = !empty(trim((string) ($data['cover_letter'] ?? '')));
        $hasCv   = $request->hasFile('cv');
        $hasLetter = $request->hasFile('application_letter');

        if (!$hasText && !$hasCv && !$hasLetter) {
            return response()->json([
                'error' => 'Please either write a cover letter or upload at least one document.',
            ], 422);
        }

        $application = CareerApplication::create([
            'career_id'  => $career->id,
            'job_title'  => $career->title,
            'reference'  => CareerApplication::generateReference(),
            'full_name'  => trim($data['full_name']),
            'email'      => strtolower(trim($data['email'])),
            'phone'      => trim($data['phone']),
            'cover_letter' => $hasText ? trim($data['cover_letter']) : null,
            'status'     => 'new',
            'ip'         => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
        ]);

        /* ── Store files privately under storage/app/career-applications ── */
        if ($hasCv) {
            $path = $request->file('cv')->store("career-applications/{$application->id}", 'local');
            $application->update(['cv_path' => $path]);
        }
        if ($hasLetter) {
            $path = $request->file('application_letter')
                ->store("career-applications/{$application->id}", 'local');
            $application->update(['application_letter_path' => $path]);
        }

        /* ── Confirmation email ─────────────────────────── */
        try {
            Mail::to($application->email)
                ->send(new CareerApplicationReceivedMail($application, $this->siteContact()));
        } catch (\Throwable $e) {
            Log::warning('Career application email failed', [
                'application_id' => $application->id,
                'error' => $e->getMessage(),
            ]);
        }

        return response()->json([
            'message'   => 'Your application has been submitted successfully. We will be in touch.',
            'reference' => $application->reference,
            'id'        => $application->id,
        ], 201);
    }

    private function siteContact(): array
    {
        try {
            $s = SiteSetting::query()
                ->whereIn('key', ['company_name', 'contact_email', 'contact_phone', 'whatsapp_number'])
                ->pluck('value', 'key')->all();
        } catch (\Throwable) {
            $s = [];
        }

        return [
            'name'     => $s['company_name'] ?? config('app.name'),
            'email'    => $s['contact_email'] ?? config('mail.from.address'),
            'phone'    => $s['contact_phone'] ?? '',
            'whatsapp' => $s['whatsapp_number'] ?? '',
        ];
    }
}