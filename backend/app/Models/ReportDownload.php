<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ReportDownload extends Model
{
    protected $fillable = [
        'user_id', 'reports', 'format', 'file_name', 'filters',
        'rows_count', 'file_size', 'ip_address', 'user_agent',
    ];

    protected $casts = [
        'reports' => 'array',
        'filters' => 'array',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}