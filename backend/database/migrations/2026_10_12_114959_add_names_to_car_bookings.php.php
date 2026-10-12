<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('car_bookings', function (Blueprint $table) {
            $table->string('customer_name', 255)->nullable()->after('user_id');
            $table->string('driver_name', 255)->nullable()->after('driver_id');
        });

        /* Allow walk-in bookings without a linked user record */
        DB::statement("ALTER TABLE `car_bookings` MODIFY `user_id` BIGINT UNSIGNED NULL");
        DB::statement("ALTER TABLE `car_bookings` MODIFY `driver_id` BIGINT UNSIGNED NULL");
    }

    public function down(): void
    {
        Schema::table('car_bookings', function (Blueprint $table) {
            $table->dropColumn(['customer_name', 'driver_name']);
        });

        DB::statement("ALTER TABLE `car_bookings` MODIFY `user_id` BIGINT UNSIGNED NOT NULL");
        DB::statement("ALTER TABLE `car_bookings` MODIFY `driver_id` BIGINT UNSIGNED NULL");
    }
};