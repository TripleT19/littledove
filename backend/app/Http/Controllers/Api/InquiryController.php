<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\InquiryReplyMail;
use App\Models\Inquiry;
use App\Models\InquiryReply;
use App\Models\SiteSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class InquiryController extends Controller
{
    /* GET /api/inquiries */
    public function index(Request $request)
    {
        $query = Inquiry::with(['replies.user:id,full_name'])
            ->orderByDesc('created_at');

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('type')) {
            $query->where('type', $request->input('type'));
        }
        if ($request->filled('q')) {
            $q = '%' . str_replace('%', '', (string) $request->input('q')) . '%';
            $query->where(function ($w) use ($q) {
                $w->where('full_name', 'like', $q)
                  ->orWhere('email',     'like', $q)
                  ->orWhere('subject',   'like', $q)
                  ->orWhere('reference', 'like', $q)
                  ->orWhere('message',   'like', $q);
            });
        }

        return $query->limit(300)->get()->map(fn (Inquiry $i) => $this->serialize($i));
    }

    /* GET /api/inquiries/{inquiry} */
    public function show(Inquiry $inquiry)
    {
        return $this->serialize($inquiry->load(['replies.user:id,full_name']));
    }

    /* PATCH /api/inquiries/{inquiry}/status */
    public function updateStatus(Request $request, Inquiry $inquiry)
    {
        $data = $request->validate([
            'status'         => ['required', 'in:new,contacted,converted,closed'],
            'internal_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $inquiry->update([
            'status'         => $data['status'],
            'internal_notes' => $data['internal_notes'] ?? $inquiry->internal_notes,
            'assigned_to'    => $inquiry->assigned_to ?? $request->user()->id,
        ]);

        return $this->serialize($inquiry->fresh()->load('replies.user:id,full_name'));
    }

    /* POST /api/inquiries/{inquiry}/reply */
    public function reply(Request $request, Inquiry $inquiry)
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:10000'],
        ]);

        if (!$inquiry->email) {
            return response()->json([
                'error' => 'This inquiry has no email address. Contact the customer by phone instead.',
            ], 422);
        }

        $reply = InquiryReply::create([
            'inquiry_id'    => $inquiry->id,
            'user_id'       => $request->user()->id,
            'body'          => trim($data['body']),
            'sent_by_email' => true,
            'sent_at'       => now(),
        ]);

        $emailSent = true;

        try {
            Mail::to($inquiry->email)->send(
                new InquiryReplyMail($inquiry, $reply, $this->siteContact()),
            );
        } catch (\Throwable $e) {
            $emailSent = false;
            Log::error('Inquiry reply email failed', [
                'inquiry_id' => $inquiry->id,
                'reply_id'   => $reply->id,
                'error'      => $e->getMessage(),
            ]);
        }

        if (!$emailSent) {
            $reply->update(['sent_by_email' => false]);
        }

        /* Auto-advance status from new → contacted */
        if ($inquiry->status === 'new') {
            $inquiry->update([
                'status'      => 'contacted',
                'assigned_to' => $inquiry->assigned_to ?? $request->user()->id,
            ]);
        }

        return response()->json([
            'message'    => $emailSent
                ? 'Reply sent and emailed to the customer.'
                : 'Reply saved but email delivery failed — check your mail config.',
            'email_sent' => $emailSent,
            'reply'      => $this->serializeReply($reply->load('user:id,full_name')),
            'inquiry'    => $this->serialize($inquiry->fresh()->load('replies.user:id,full_name')),
        ], 201);
    }

    /* DELETE /api/inquiries/{inquiry} */
    public function destroy(Inquiry $inquiry)
    {
        $inquiry->delete();
        return response()->json(['message' => 'Inquiry deleted']);
    }

    /* ── Serializers ─────────────────────────────────────── */

    private function serialize(Inquiry $i): array
    {
        return [
            'id'         => $i->id,
            'reference'  => $i->reference,
            'type'       => $i->type,
            'status'     => $i->status,
            'full_name'  => $i->full_name,
            'email'      => $i->email,
            'phone'      => $i->phone,
            'subject'    => $i->subject,
            'message'    => $i->message,
            'internal_notes' => $i->internal_notes,
            'source'     => $i->source,
            'replies_count' => $i->replies->count(),
            'replies'    => $i->replies->map(fn ($r) => $this->serializeReply($r))->values()->all(),
            'created_at' => $i->created_at?->toIso8601String(),
            'updated_at' => $i->updated_at?->toIso8601String(),
        ];
    }

    private function serializeReply(InquiryReply $r): array
    {
        return [
            'id'            => $r->id,
            'body'          => $r->body,
            'sent_by_email' => (bool) $r->sent_by_email,
            'sent_at'       => $r->sent_at?->toIso8601String(),
            'created_at'    => $r->created_at?->toIso8601String(),
            'user'          => $r->user ? [
                'id'   => $r->user->id,
                'name' => $r->user->full_name,
            ] : null,
        ];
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
            'name'     => $s['company_name'] ?? config('app.name', 'Little Dove'),
            'email'    => $s['contact_email'] ?? config('mail.from.address'),
            'phone'    => $s['contact_phone'] ?? '',
            'whatsapp' => $s['whatsapp_number'] ?? '',
        ];
    }
}