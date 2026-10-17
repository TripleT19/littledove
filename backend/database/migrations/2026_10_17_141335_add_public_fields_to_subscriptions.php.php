<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        /* Add 'pending' to the status enum */
        DB::statement("
            ALTER TABLE subscriptions
            MODIFY COLUMN status ENUM('pending','active','expired','cancelled')
            NOT NULL DEFAULT 'active'
        ");

        $cols = [
            'access_token'         => fn (Blueprint $t) => $t->string('access_token', 64)->nullable()->unique()->after('id'),
            'reference'            => fn (Blueprint $t) => $t->string('reference', 32)->nullable()->unique()->after('access_token'),
            'customer_email'       => fn (Blueprint $t) => $t->string('customer_email')->nullable()->after('subscriber_name'),
            'customer_phone'       => fn (Blueprint $t) => $t->string('customer_phone', 40)->nullable()->after('customer_email'),
            'payment_status'       => fn (Blueprint $t) => $t->enum('payment_status', ['pending', 'paid', 'failed'])->default('paid')->after('status'),
            'payment_gateway'      => fn (Blueprint $t) => $t->string('payment_gateway', 30)->nullable(),
            'payment_payload'      => fn (Blueprint $t) => $t->json('payment_payload')->nullable(),
            'payment_confirmed_at' => fn (Blueprint $t) => $t->timestamp('payment_confirmed_at')->nullable(),
            'payment_due_at'       => fn (Blueprint $t) => $t->timestamp('payment_due_at')->nullable(),
            'receipt_number'       => fn (Blueprint $t) => $t->string('receipt_number', 40)->nullable()->unique(),
        ];

        foreach ($cols as $col => $adder) {
            if (!Schema::hasColumn('subscriptions', $col)) {
                Schema::table('subscriptions', $adder);
            }
        }
    }

    public function down(): void
    {
        foreach (['access_token','reference','customer_email','customer_phone',
                  'payment_status','payment_gateway','payment_payload',
                  'payment_confirmed_at','payment_due_at','receipt_number'] as $col) {
            if (Schema::hasColumn('subscriptions', $col)) {
                try { Schema::table('subscriptions', fn (Blueprint $t) => $t->dropColumn($col)); } catch (\Throwable) {}
            }
        }
        DB::statement("
            ALTER TABLE subscriptions
            MODIFY COLUMN status ENUM('active','expired','cancelled')
            NOT NULL DEFAULT 'active'
        ");
    }
};