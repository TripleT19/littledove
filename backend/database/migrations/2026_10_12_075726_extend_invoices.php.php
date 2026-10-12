<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->string('attention')->nullable()->after('bill_to');
            $table->string('address')->nullable()->after('attention');
            $table->string('phone')->nullable()->after('address');
            $table->decimal('amount_paid', 12, 2)->default(0)->after('total');
            $table->decimal('balance', 12, 2)->default(0)->after('amount_paid');
        });

        Schema::table('invoice_items', function (Blueprint $table) {
            $table->text('additional_description')->nullable()->after('description');
        });

        Schema::create('invoice_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoice_id')
                ->constrained()
                ->cascadeOnDelete();
            $table->decimal('amount', 12, 2);
            $table->string('payment_method', 30)->default('cash');
            $table->string('reference', 100)->nullable();
            $table->date('payment_date');
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->timestamps();

            $table->index('payment_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_payments');

        Schema::table('invoice_items', function (Blueprint $table) {
            $table->dropColumn('additional_description');
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->dropColumn(['attention', 'address', 'phone', 'amount_paid', 'balance']);
        });
    }
};