<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inquiries', function (Blueprint $t) {
            $t->string('booking_code', 12)->nullable()->unique()->after('reference');
            $t->string('access_token', 64)->nullable()->unique()->after('booking_code');

            $t->enum('payment_status', ['pending', 'paid', 'expired', 'cancelled'])
              ->default('pending')
              ->after('status');

            $t->timestamp('reserved_until')->nullable()->after('payment_status');
            $t->timestamp('payment_confirmed_at')->nullable()->after('reserved_until');
            $t->timestamp('payment_expires_at')->nullable()->after('payment_confirmed_at');

            $t->string('semester_name', 120)->nullable()->after('payment_expires_at');
            $t->date('semester_start')->nullable()->after('semester_name');
            $t->date('semester_end')->nullable()->after('semester_start');

            $t->index(['payment_status', 'reserved_until']);
        });
    }

    public function down(): void
    {
        Schema::table('inquiries', function (Blueprint $t) {
            $t->dropColumn([
                'booking_code', 'access_token', 'payment_status',
                'reserved_until', 'payment_confirmed_at', 'payment_expires_at',
                'semester_name', 'semester_start', 'semester_end',
            ]);
        });
    }
};