<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class CareerApplication extends Model
{
    protected $fillable = [
        'career_id', 'job_title', 'reference',
        'full_name', 'email', 'phone',
        'cover_letter',
        'cv_path', 'application_letter_path',
        'status', 'internal_notes',
        'reviewed_by', 'reviewed_at',
        'ip', 'user_agent',
    ];

    protected $casts = [
        'reviewed_at' => 'datetime',
    ];

    /* ── Relations ─────────────────────────────────────── */

    public function career(): BelongsTo  { return $this->belongsTo(Career::class); }
    public function reviewer(): BelongsTo { return $this->belongsTo(User::class, 'reviewed_by'); }

    /* ── Helpers ───────────────────────────────────────── */

    public static function generateReference(): string
    {
        do {
            $ref = 'CA-' . Str::upper(Str::random(8));
        } while (self::where('reference', $ref)->exists());

        return $ref;
    }

    public function hasCv(): bool
    {
        return (bool) $this->cv_path;
    }

    public function hasApplicationLetter(): bool
    {
        return (bool) $this->application_letter_path;
    }

    public function statusLabel(): string
    {
        return match ($this->status) {
            'new'         => 'New',
            'reviewed'    => 'Reviewed',
            'shortlisted' => 'Shortlisted',
            'rejected'    => 'Rejected',
            'hired'       => 'Hired',
            default       => ucfirst($this->status),
        };
    }
}