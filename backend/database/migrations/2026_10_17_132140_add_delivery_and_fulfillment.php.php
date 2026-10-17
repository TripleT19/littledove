<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        /* ── Outlet delivery/packaging settings ─────────────── */
        $outletCols = [
            'delivery_enabled'    => fn (Blueprint $t) => $t->boolean('delivery_enabled')->default(false)->after('is_published'),
            'takeaway_box_fee'    => fn (Blueprint $t) => $t->decimal('takeaway_box_fee', 10, 2)->default(0)->after('delivery_enabled'),
            'allow_own_container' => fn (Blueprint $t) => $t->boolean('allow_own_container')->default(true)->after('takeaway_box_fee'),
        ];
        foreach ($outletCols as $col => $add) {
            if (!Schema::hasColumn('outlets', $col)) Schema::table('outlets', $add);
        }

        /* ── Delivery locations per outlet ──────────────────── */
        if (!Schema::hasTable('outlet_delivery_locations')) {
            Schema::create('outlet_delivery_locations', function (Blueprint $t) {
                $t->id();
                $t->foreignId('outlet_id')->constrained()->cascadeOnDelete();
                $t->string('name');
                $t->decimal('fee', 10, 2)->default(0);
                $t->boolean('is_active')->default(true);
                $t->unsignedSmallInteger('sort_order')->default(0);
                $t->timestamps();
                $t->index(['outlet_id', 'is_active']);
            });
        }

        /* ── Order fulfilment fields ────────────────────────── */
        $orderCols = [
            'pickup_time'           => fn (Blueprint $t) => $t->dateTime('pickup_time')->nullable()->after('order_type'),
            'fulfillment_type'      => fn (Blueprint $t) => $t->enum('fulfillment_type', ['takeaway_box', 'own_container'])->nullable()->after('pickup_time'),
            'delivery_location_id'  => fn (Blueprint $t) => $t->unsignedBigInteger('delivery_location_id')->nullable()->after('fulfillment_type'),
            'delivery_location_name'=> fn (Blueprint $t) => $t->string('delivery_location_name')->nullable()->after('delivery_location_id'),
            'delivery_fee'          => fn (Blueprint $t) => $t->decimal('delivery_fee', 10, 2)->default(0)->after('delivery_location_name'),
            'takeaway_box_fee'      => fn (Blueprint $t) => $t->decimal('takeaway_box_fee', 10, 2)->default(0)->after('delivery_fee'),
        ];
        foreach ($orderCols as $col => $add) {
            if (!Schema::hasColumn('orders', $col)) Schema::table('orders', $add);
        }
    }

    public function down(): void
    {
        foreach (['pickup_time','fulfillment_type','delivery_location_id','delivery_location_name','delivery_fee','takeaway_box_fee'] as $col) {
            if (Schema::hasColumn('orders', $col)) {
                try { Schema::table('orders', fn (Blueprint $t) => $t->dropColumn($col)); } catch (\Throwable) {}
            }
        }
        Schema::dropIfExists('outlet_delivery_locations');
        foreach (['delivery_enabled','takeaway_box_fee','allow_own_container'] as $col) {
            if (Schema::hasColumn('outlets', $col)) {
                try { Schema::table('outlets', fn (Blueprint $t) => $t->dropColumn($col)); } catch (\Throwable) {}
            }
        }
    }
};