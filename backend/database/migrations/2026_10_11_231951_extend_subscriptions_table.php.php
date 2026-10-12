<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        /* Extend the meal_type enum */
        DB::statement("
            ALTER TABLE subscriptions
            MODIFY COLUMN meal_type ENUM(
                'breakfast','half_meal','full_meal','lunch','supper','full_board'
            ) NOT NULL DEFAULT 'half_meal'
        ");

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->integer('months')->default(1)->after('meal_type');
            $table->decimal('monthly_rate', 10, 2)->default(0)->after('months');
            $table->decimal('amount_paid', 10, 2)->default(0)->change();
            $table->enum('payment_method', ['cash', 'mobile_money', 'bank', 'voucher'])
                ->default('cash')
                ->after('amount_paid');
            $table->string('payment_reference')->nullable()->after('payment_method');
            $table->foreignId('recorded_by')
                ->nullable()
                ->after('payment_reference')
                ->constrained('users')
                ->nullOnDelete();
            $table->text('notes')->nullable()->after('recorded_by');
        });
    }

    public function down(): void
    {
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('recorded_by');
            $table->dropColumn([
                'months', 'monthly_rate', 'payment_method',
                'payment_reference', 'notes',
            ]);
        });

        DB::statement("
            ALTER TABLE subscriptions
            MODIFY COLUMN meal_type ENUM(
                'breakfast','lunch','supper','full_board'
            ) NOT NULL DEFAULT 'half_meal'
        ");
    }
};