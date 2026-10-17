<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hostel_occupancies', function (Blueprint $t) {
            if (!Schema::hasColumn('hostel_occupancies', 'inquiry_id')) {
                $t->foreignId('inquiry_id')
                  ->nullable()
                  ->after('user_id')
                  ->constrained('inquiries')
                  ->nullOnDelete();
            }
        });

        Schema::table('hostel_payments', function (Blueprint $t) {
            if (!Schema::hasColumn('hostel_payments', 'source')) {
                // manual | paychangu
                $t->string('source', 20)->default('manual')->after('payment_method');
            }
        });
    }

    public function down(): void
    {
        Schema::table('hostel_occupancies', function (Blueprint $t) {
            $t->dropConstrainedForeignId('inquiry_id');
        });
        Schema::table('hostel_payments', function (Blueprint $t) {
            $t->dropColumn('source');
        });
    }
};