<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InquiryReply extends Model
{
    protected $fillable = [
        'inquiry_id', 'user_id', 'body', 'sent_by_email', 'sent_at',
    ];

    protected $casts = [
        'sent_by_email' => 'boolean',
        'sent_at'       => 'datetime',
    ];

    public function inquiry(): BelongsTo { return $this->belongsTo(Inquiry::class); }
    public function user(): BelongsTo    { return $this->belongsTo(User::class); }
}