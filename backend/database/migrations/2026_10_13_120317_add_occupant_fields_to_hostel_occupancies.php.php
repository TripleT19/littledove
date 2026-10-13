<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hostel_occupancies', function (Blueprint $table) {
            $table->string('occupant_name')->nullable()->after('user_id');
            $table->string('occupant_email')->nullable()->after('occupant_name');
            $table->date('payment_start_date')->nullable()->after('check_in');
        });

        /* Allow null user_id — occupants no longer require a User account */
        Schema::table('hostel_occupancies', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('hostel_occupancies', function (Blueprint $table) {
            $table->dropColumn(['occupant_name', 'occupant_email', 'payment_start_date']);
        });

        Schema::table('hostel_occupancies', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id')->nullable(false)->change();
        });
    }
};