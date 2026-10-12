<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        /* ── Rooms: add amount per bed per month ── */
        Schema::table('rooms', function (Blueprint $table) {
            $table->decimal('amount_per_bed_per_month', 12, 2)
                  ->default(0)
                  ->after('capacity');
        });

        /* ── Occupancies ── */
        Schema::create('hostel_occupancies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('room_id')->constrained()->cascadeOnDelete();
            $table->date('check_in');
            $table->date('check_out')->nullable();
            $table->decimal('amount_per_bed_per_month', 12, 2);
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'is_active']);
        });

        /* ── Monthly payments ── */
        Schema::create('hostel_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('occupancy_id')
                  ->constrained('hostel_occupancies')
                  ->cascadeOnDelete();
            $table->decimal('amount', 12, 2);
            $table->date('period_month');         // first of the month
            $table->date('payment_date');
            $table->string('payment_method', 30)->default('cash');
            $table->string('reference', 100)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')
                  ->nullable()
                  ->constrained('users')
                  ->nullOnDelete();
            $table->timestamps();

            $table->index(['occupancy_id', 'period_month']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hostel_payments');
        Schema::dropIfExists('hostel_occupancies');

        Schema::table('rooms', function (Blueprint $table) {
            $table->dropColumn('amount_per_bed_per_month');
        });
    }
};