<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_ledgers', function (Blueprint $table) {
            $table->id();

            $table->string('reference')->unique();
            $table->string('project_name');
            $table->string('transaction_type'); // income, expense, adjustment

            $table->date('transaction_date');
            $table->string('description');

            $table->decimal('debit', 15, 2)->default(0);
            $table->decimal('credit', 15, 2)->default(0);

            $table->string('payment_method')->nullable();
            $table->string('category')->nullable();

            $table->foreignId('user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->text('notes')->nullable();

            $table->timestamps();

            $table->index(['project_name', 'transaction_date']);
            $table->index('transaction_type');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_ledgers');
    }
};