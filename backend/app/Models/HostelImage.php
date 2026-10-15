<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class HostelImage extends Model
{
    protected $fillable = ['hostel_id', 'path', 'caption', 'sort_order', 'is_cover'];

    protected $casts = ['is_cover' => 'boolean', 'sort_order' => 'integer'];

    protected $appends = ['url'];

    public function hostel() { return $this->belongsTo(Hostel::class); }

    public function getUrlAttribute(): string
    {
        return Storage::disk('public')->url($this->path);
    }
}