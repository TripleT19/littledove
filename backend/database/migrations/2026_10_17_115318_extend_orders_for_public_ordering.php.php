<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration {
    public function up(): void
    {
        /* ═══════════════════════════════════════════════════════════
           1. EXTEND `orders.status` ENUM
              Existing: pending, preparing, ready, completed, cancelled
              Added   : paid, taken
           ═══════════════════════════════════════════════════════════ */
        DB::statement("
            ALTER TABLE orders
            MODIFY COLUMN status ENUM(
                'pending','paid','taken','preparing','ready','completed','cancelled'
            ) NOT NULL DEFAULT 'pending'
        ");

        /* ═══════════════════════════════════════════════════════════
           2. EXTEND `orders.payment_status` ENUM
              Existing: unpaid, paid, refunded
              Added   : failed
           ═══════════════════════════════════════════════════════════ */
        DB::statement("
            ALTER TABLE orders
            MODIFY COLUMN payment_status ENUM(
                'unpaid','paid','failed','refunded'
            ) NOT NULL DEFAULT 'unpaid'
        ");

        /* ═══════════════════════════════════════════════════════════
           3. Make `orders.user_id` nullable (guest checkout)
           ═══════════════════════════════════════════════════════════ */
        DB::statement("ALTER TABLE orders MODIFY COLUMN user_id BIGINT UNSIGNED NULL");

        /* ═══════════════════════════════════════════════════════════
           4. Make `order_items.menu_item_id` nullable
           ═══════════════════════════════════════════════════════════ */
        DB::statement("ALTER TABLE order_items MODIFY COLUMN menu_item_id BIGINT UNSIGNED NULL");

        /* ═══════════════════════════════════════════════════════════
           5. Add missing columns to `orders` (idempotent per column)
           ═══════════════════════════════════════════════════════════ */
        $orderColumns = [
            'access_token'         => fn (Blueprint $t) => $t->string('access_token', 64)->nullable()->after('order_no'),
            'customer_name'        => fn (Blueprint $t) => $t->string('customer_name')->nullable()->after('outlet_id'),
            'customer_email'       => fn (Blueprint $t) => $t->string('customer_email')->nullable()->after('customer_name'),
            'customer_phone'       => fn (Blueprint $t) => $t->string('customer_phone', 40)->nullable()->after('customer_email'),
            'subtotal'             => fn (Blueprint $t) => $t->decimal('subtotal', 12, 2)->default(0)->after('notes'),
            'payment_currency'     => fn (Blueprint $t) => $t->string('payment_currency', 8)->default('MWK')->after('total'),
            'payment_reference'    => fn (Blueprint $t) => $t->string('payment_reference')->nullable(),
            'payment_gateway'      => fn (Blueprint $t) => $t->string('payment_gateway')->nullable(),
            'payment_amount'       => fn (Blueprint $t) => $t->decimal('payment_amount', 12, 2)->nullable(),
            'payment_payload'      => fn (Blueprint $t) => $t->json('payment_payload')->nullable(),
            'payment_confirmed_at' => fn (Blueprint $t) => $t->timestamp('payment_confirmed_at')->nullable(),
            'payment_due_at'       => fn (Blueprint $t) => $t->timestamp('payment_due_at')->nullable(),
            'taken_at'             => fn (Blueprint $t) => $t->timestamp('taken_at')->nullable(),
            'taken_by'             => fn (Blueprint $t) => $t->unsignedBigInteger('taken_by')->nullable(),
            'preparing_at'         => fn (Blueprint $t) => $t->timestamp('preparing_at')->nullable(),
            'ready_at'             => fn (Blueprint $t) => $t->timestamp('ready_at')->nullable(),
            'completed_at'         => fn (Blueprint $t) => $t->timestamp('completed_at')->nullable(),
            'cancelled_at'         => fn (Blueprint $t) => $t->timestamp('cancelled_at')->nullable(),
            'cancellation_reason'  => fn (Blueprint $t) => $t->text('cancellation_reason')->nullable(),
        ];

        foreach ($orderColumns as $column => $adder) {
            if (!Schema::hasColumn('orders', $column)) {
                Schema::table('orders', $adder);
            }
        }

        /* ═══════════════════════════════════════════════════════════
           6. Add missing columns to `order_items`
           ═══════════════════════════════════════════════════════════ */
        if (!Schema::hasColumn('order_items', 'name_snapshot')) {
            Schema::table('order_items', fn (Blueprint $t) =>
                $t->string('name_snapshot')->nullable()->after('menu_item_id')
            );
        }

        if (!Schema::hasColumn('order_items', 'notes')) {
            Schema::table('order_items', fn (Blueprint $t) =>
                $t->string('notes', 500)->nullable()->after('subtotal')
            );
        }

        /* ═══════════════════════════════════════════════════════════
           7. Indexes (idempotent)
           ═══════════════════════════════════════════════════════════ */
        $this->addIndexIfMissing('orders', ['access_token'], unique: true);
        $this->addIndexIfMissing('orders', ['outlet_id', 'status']);
        $this->addIndexIfMissing('orders', ['payment_status']);

        /* ═══════════════════════════════════════════════════════════
           8. Backfill access_token for existing rows
           ═══════════════════════════════════════════════════════════ */
        if (Schema::hasColumn('orders', 'access_token')) {
            DB::table('orders')
                ->whereNull('access_token')
                ->orderBy('id')
                ->chunkById(200, function ($rows) {
                    foreach ($rows as $row) {
                        DB::table('orders')
                            ->where('id', $row->id)
                            ->update(['access_token' => Str::random(48)]);
                    }
                });
        }
    }

    public function down(): void
    {
        /* Drop only the columns this migration adds */
        $orderColumns = [
            'access_token', 'customer_name', 'customer_email', 'customer_phone',
            'subtotal', 'payment_currency', 'payment_reference',
            'payment_gateway', 'payment_amount', 'payment_payload',
            'payment_confirmed_at', 'payment_due_at',
            'taken_at', 'taken_by', 'preparing_at', 'ready_at', 'completed_at',
            'cancelled_at', 'cancellation_reason',
        ];

        foreach ($orderColumns as $column) {
            if (Schema::hasColumn('orders', $column)) {
                try { Schema::table('orders', fn (Blueprint $t) => $t->dropColumn($column)); }
                catch (\Throwable) {}
            }
        }

        foreach (['name_snapshot', 'notes'] as $column) {
            if (Schema::hasColumn('order_items', $column)) {
                try { Schema::table('order_items', fn (Blueprint $t) => $t->dropColumn($column)); }
                catch (\Throwable) {}
            }
        }

        /* Restore original enums */
        DB::statement("
            ALTER TABLE orders
            MODIFY COLUMN status ENUM(
                'pending','preparing','ready','completed','cancelled'
            ) NOT NULL DEFAULT 'pending'
        ");
        DB::statement("
            ALTER TABLE orders
            MODIFY COLUMN payment_status ENUM(
                'unpaid','paid','refunded'
            ) NOT NULL DEFAULT 'unpaid'
        ");
    }

    private function addIndexIfMissing(string $table, array $columns, bool $unique = false): void
    {
        try {
            Schema::table($table, function (Blueprint $t) use ($columns, $unique) {
                $unique ? $t->unique($columns) : $t->index($columns);
            });
        } catch (\Throwable) {
            /* Index already exists — fine */
        }
    }
};