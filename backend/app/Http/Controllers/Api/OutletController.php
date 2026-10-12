<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Outlet;

class OutletController extends Controller
{
    public function index()
    {
        return Outlet::where('is_active', true)
            ->orderBy('name')
            ->get([
                'id', 'name', 'type', 'campus', 'location',
                'inventory_outlet_id', 'is_active',
            ]);
    }
}