<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Testimonial extends Model
{
    protected $fillable = ['name', 'role', 'quote', 'avatar_url', 'is_published', 'sort_order'];
    protected $casts    = ['is_published' => 'boolean', 'sort_order' => 'integer'];
}