<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table) {
            $table->id();

            $table->foreignId('outlet_id')->constrained('outlets')->cascadeOnDelete();
            $table->foreignId('recorded_by')->constrained('users');

            $table->date('expense_date');
            $table->string('category', 60);          // food, utilities, salary, rent…
            $table->string('vendor', 255)->nullable(); // who was paid
            $table->string('description', 500);
            $table->decimal('amount', 14, 2);

            $table->enum('payment_method', ['cash', 'mobile_money', 'bank', 'voucher'])
                  ->default('cash');
            $table->string('reference', 100)->nullable();    // txn id / cheque no
            $table->string('receipt_number', 100)->nullable();

            $table->enum('status', ['pending', 'approved', 'rejected'])
                  ->default('approved');

            $table->foreignId('approved_by')->nullable()->constrained('users');
            $table->timestamp('approved_at')->nullable();
            $table->text('rejection_reason')->nullable();

            $table->text('notes')->nullable();

            $table->timestamps();

            $table->index(['outlet_id', 'expense_date']);
            $table->index('category');
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
    }
};