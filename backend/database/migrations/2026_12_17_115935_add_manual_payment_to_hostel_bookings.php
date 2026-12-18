<?php
// database/migrations/2024_xx_xx_add_manual_payment_to_hostel_bookings.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hostel_bookings', function (Blueprint $table) {
            if (!Schema::hasColumn('hostel_bookings', 'payment_method')) {
                $table->string('payment_method', 20)->default('online')->after('payment_status');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_proof_path')) {
                $table->string('payment_proof_path')->nullable()->after('payment_method');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_proof_note')) {
                $table->text('payment_proof_note')->nullable()->after('payment_proof_path');
            }
            if (!Schema::hasColumn('hostel_bookings', 'expires_at')) {
                $table->timestamp('expires_at')->nullable()->after('payment_proof_note');
            }
            if (!Schema::hasColumn('hostel_bookings', 'admin_confirmed_at')) {
                $table->timestamp('admin_confirmed_at')->nullable()->after('expires_at');
            }
            if (!Schema::hasColumn('hostel_bookings', 'admin_confirmed_by')) {
                $table->unsignedBigInteger('admin_confirmed_by')->nullable()->after('admin_confirmed_at');
            }
            if (!Schema::hasColumn('hostel_bookings', 'expiry_notified_at')) {
                $table->timestamp('expiry_notified_at')->nullable()->after('admin_confirmed_by');
            }
            $table->index(['status', 'expires_at'], 'idx_booking_status_expiry');
        });

        // Ensure status column supports new value.
        // If your status is ENUM, run:
        // DB::statement("ALTER TABLE hostel_bookings MODIFY status ENUM('pending','awaiting_confirmation','paid','expired','cancelled') DEFAULT 'pending'");
    }

    public function down(): void
    {
        Schema::table('hostel_bookings', function (Blueprint $table) {
            $table->dropColumn([
                'payment_method', 'payment_proof_path', 'payment_proof_note',
                'expires_at', 'admin_confirmed_at', 'admin_confirmed_by',
                'expiry_notified_at',
            ]);
        });
    }
};