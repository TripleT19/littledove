<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {
            if (!Schema::hasColumn('inquiries', 'payment_reference')) {
                $table->string('payment_reference', 120)->nullable()->after('payment_status');
            }
            if (!Schema::hasColumn('inquiries', 'payment_amount')) {
                $table->decimal('payment_amount', 12, 2)->nullable()->after('payment_reference');
            }
            if (!Schema::hasColumn('inquiries', 'payment_currency')) {
                $table->string('payment_currency', 10)->nullable()->after('payment_amount');
            }
            if (!Schema::hasColumn('inquiries', 'payment_gateway')) {
                $table->string('payment_gateway', 30)->nullable()->after('payment_currency');
            }
            if (!Schema::hasColumn('inquiries', 'payment_payload')) {
                $table->json('payment_payload')->nullable()->after('payment_gateway');
            }
        });
    }

    public function down(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {
            $table->dropColumn([
                'payment_reference', 'payment_amount', 'payment_currency',
                'payment_gateway', 'payment_payload',
            ]);
        });
    }
};