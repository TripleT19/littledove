<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        /* ── Extend vehicles ───────────────────────────────── */
        Schema::table('vehicles', function (Blueprint $table) {
            $table->string('vin', 60)->nullable()->after('plate_no');
            $table->string('color', 40)->nullable()->after('model');
            $table->decimal('current_mileage', 12, 2)->default(0)->after('daily_rate');
            $table->date('next_service_due')->nullable()->after('current_mileage');
            $table->decimal('next_service_mileage', 12, 2)->nullable()->after('next_service_due');
            $table->date('insurance_expiry')->nullable()->after('next_service_mileage');
            $table->date('fitness_expiry')->nullable()->after('insurance_expiry');
            $table->string('fuel_type', 30)->nullable()->after('fitness_expiry');
            $table->text('notes')->nullable()->after('fuel_type');
            $table->foreignId('assigned_driver_id')->nullable()->after('notes')
                  ->constrained('users')->nullOnDelete();
        });

        /* ── Maintenance schedules / records ────────────────── */
        Schema::create('vehicle_maintenance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_id')->constrained('vehicles')->cascadeOnDelete();
            $table->foreignId('recorded_by')->constrained('users');

            $table->enum('type', [
                'routine_service', 'tyre_change', 'oil_change',
                'brake_service', 'engine_repair', 'bodywork',
                'electrical', 'inspection', 'other',
            ])->default('routine_service');

            $table->string('title', 255);
            $table->text('description')->nullable();

            $table->date('scheduled_date');
            $table->date('completed_date')->nullable();

            $table->decimal('mileage_at_service', 12, 2)->nullable();
            $table->decimal('cost', 14, 2)->default(0);
            $table->string('vendor', 255)->nullable();
            $table->string('reference', 100)->nullable();

            $table->enum('status', ['scheduled', 'in_progress', 'completed', 'cancelled'])
                  ->default('scheduled');
            $table->enum('priority', ['low', 'normal', 'high', 'urgent'])->default('normal');

            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['vehicle_id', 'scheduled_date']);
            $table->index('status');
        });

        /* ── Issues / problems reported ─────────────────────── */
        Schema::create('vehicle_issues', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_id')->constrained('vehicles')->cascadeOnDelete();
            $table->foreignId('reported_by')->constrained('users');
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('booking_id')->nullable()->constrained('car_bookings')->nullOnDelete();

            $table->string('title', 255);
            $table->text('description');

            $table->enum('severity', ['minor', 'moderate', 'major', 'critical'])->default('moderate');
            $table->enum('status', ['open', 'in_review', 'resolved', 'dismissed'])->default('open');

            $table->decimal('mileage_when_reported', 12, 2)->nullable();
            $table->decimal('repair_cost', 14, 2)->nullable();
            $table->text('resolution_notes')->nullable();

            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();

            $table->index(['vehicle_id', 'status']);
        });

        /* ── Activity log — who did what, when ──────────────── */
        Schema::create('vehicle_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_id')->nullable()->constrained('vehicles')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();

            $table->string('event', 60);           /* created, updated, booked, maintenance, issue_resolved, status_change */
            $table->string('summary', 500);
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['vehicle_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_logs');
        Schema::dropIfExists('vehicle_issues');
        Schema::dropIfExists('vehicle_maintenance');

        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropForeign(['assigned_driver_id']);
            $table->dropColumn([
                'vin', 'color', 'current_mileage',
                'next_service_due', 'next_service_mileage',
                'insurance_expiry', 'fitness_expiry',
                'fuel_type', 'notes', 'assigned_driver_id',
            ]);
        });
    }
};