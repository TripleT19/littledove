<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hostel_bookings', function (Blueprint $table) {
            // Identity
            if (!Schema::hasColumn('hostel_bookings', 'booking_code')) {
                $table->string('booking_code', 20)->nullable()->after('booking_no');
            }
            if (!Schema::hasColumn('hostel_bookings', 'access_token')) {
                $table->string('access_token', 80)->nullable()->unique()->after('booking_code');
            }
            if (!Schema::hasColumn('hostel_bookings', 'reference')) {
                $table->string('reference', 40)->nullable()->after('access_token');
            }

            // Guest / customer info
            if (!Schema::hasColumn('hostel_bookings', 'full_name')) {
                $table->string('full_name')->nullable()->after('user_id');
            }
            if (!Schema::hasColumn('hostel_bookings', 'email')) {
                $table->string('email')->nullable()->after('full_name');
            }
            if (!Schema::hasColumn('hostel_bookings', 'phone')) {
                $table->string('phone', 30)->nullable()->after('email');
            }
            if (!Schema::hasColumn('hostel_bookings', 'message')) {
                $table->text('message')->nullable()->after('phone');
            }

            // Location
            if (!Schema::hasColumn('hostel_bookings', 'hostel_id')) {
                $table->unsignedBigInteger('hostel_id')->nullable()->after('room_id');
            }

            // Semester info
            if (!Schema::hasColumn('hostel_bookings', 'semester_name')) {
                $table->string('semester_name', 100)->nullable()->after('semester');
            }
            if (!Schema::hasColumn('hostel_bookings', 'semester_start')) {
                $table->date('semester_start')->nullable()->after('semester_name');
            }
            if (!Schema::hasColumn('hostel_bookings', 'semester_end')) {
                $table->date('semester_end')->nullable()->after('semester_start');
            }

            // Payment
            if (!Schema::hasColumn('hostel_bookings', 'payment_method')) {
                $table->string('payment_method', 20)->default('online')->after('payment_status');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_amount')) {
                $table->decimal('payment_amount', 12, 2)->nullable()->after('amount');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_currency')) {
                $table->string('payment_currency', 8)->nullable()->after('payment_amount');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_reference')) {
                $table->string('payment_reference')->nullable()->after('payment_currency');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_confirmed_at')) {
                $table->timestamp('payment_confirmed_at')->nullable()->after('payment_reference');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_proof_path')) {
                $table->string('payment_proof_path')->nullable()->after('payment_confirmed_at');
            }
            if (!Schema::hasColumn('hostel_bookings', 'payment_proof_note')) {
                $table->text('payment_proof_note')->nullable()->after('payment_proof_path');
            }

            // Expiry + admin confirmation
            if (!Schema::hasColumn('hostel_bookings', 'reserved_until')) {
                $table->timestamp('reserved_until')->nullable()->after('payment_proof_note');
            }
            if (!Schema::hasColumn('hostel_bookings', 'expires_at')) {
                $table->timestamp('expires_at')->nullable()->after('reserved_until');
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

            $table->index(['status', 'expires_at'], 'idx_hb_status_expiry');
        });

        // Ensure `settings` table exists
        if (!Schema::hasTable('settings')) {
            Schema::create('settings', function (Blueprint $table) {
                $table->id();
                $table->string('key')->unique();
                $table->text('value')->nullable();
                $table->timestamps();
            });

            // Seed defaults
            $defaults = [
                'online_payments_enabled' => '1',
                'min_payment_months'      => '2',
                'min_payment_absolute'    => '0',
                'max_payment_months'      => '4',
                'payment_proof_whatsapp'  => '',
                'booking_expiry_days'     => '7',
                'admin_notification_email'=> '',
            ];
            foreach ($defaults as $k => $v) {
                DB::table('settings')->insert([
                    'key' => $k, 'value' => $v,
                    'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('hostel_bookings', function (Blueprint $table) {
            $table->dropIndex('idx_hb_status_expiry');
            $table->dropColumn([
                'booking_code', 'access_token', 'reference',
                'full_name', 'email', 'phone', 'message',
                'hostel_id',
                'semester_name', 'semester_start', 'semester_end',
                'payment_method', 'payment_amount', 'payment_currency',
                'payment_reference', 'payment_confirmed_at',
                'payment_proof_path', 'payment_proof_note',
                'reserved_until', 'expires_at',
                'admin_confirmed_at', 'admin_confirmed_by',
                'expiry_notified_at',
            ]);
        });
    }
};