<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        /* ── Contractors — the people we owe money to ─────────── */
        if (!Schema::hasTable('contractors')) {
            Schema::create('contractors', function (Blueprint $table) {
                $table->id();
                $table->string('name');
                $table->string('phone', 50)->nullable();
                $table->string('email')->nullable();
                $table->string('specialty', 100)->nullable();  // Mason, Plumber…
                $table->text('notes')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
                $table->index('is_active');
            });
        }

        /* ── Projects — building, maintenance, renovation… ────── */
        if (!Schema::hasTable('projects')) {
            Schema::create('projects', function (Blueprint $table) {
                $table->id();
                $table->string('name');
                $table->text('description')->nullable();
                $table->string('type', 40)->default('building');
                $table->string('status', 30)->default('planning');
                $table->decimal('budget', 14, 2)->default(0);
                $table->date('start_date')->nullable();
                $table->date('expected_end_date')->nullable();
                $table->date('actual_end_date')->nullable();
                $table->foreignId('outlet_id')->nullable()
                      ->constrained('outlets')->nullOnDelete();
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()
                      ->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index('status');
                $table->index('type');
            });
        }

        /* ── Work entries — what each contractor did (debits) ─── */
        if (!Schema::hasTable('project_work_entries')) {
            Schema::create('project_work_entries', function (Blueprint $table) {
                $table->id();
                $table->foreignId('project_id')
                      ->constrained('projects')->cascadeOnDelete();
                $table->foreignId('contractor_id')
                      ->constrained('contractors')->restrictOnDelete();
                $table->string('description');
                $table->decimal('amount', 14, 2);
                $table->date('entry_date');
                $table->string('status', 30)->default('completed');
                $table->text('notes')->nullable();
                $table->foreignId('recorded_by')->nullable()
                      ->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index(['project_id', 'entry_date']);
                $table->index(['contractor_id', 'status']);
            });
        }

        /* ── Payments — what we actually paid out (credits) ───── */
        if (!Schema::hasTable('project_payments')) {
            Schema::create('project_payments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('project_id')
                      ->constrained('projects')->cascadeOnDelete();
                $table->foreignId('contractor_id')
                      ->constrained('contractors')->restrictOnDelete();
                $table->decimal('amount', 14, 2);
                $table->date('payment_date');
                $table->string('payment_method', 30)->default('cash');
                $table->string('reference', 100)->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('recorded_by')->nullable()
                      ->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index(['project_id', 'payment_date']);
                $table->index(['contractor_id', 'payment_date']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('project_payments');
        Schema::dropIfExists('project_work_entries');
        Schema::dropIfExists('projects');
        Schema::dropIfExists('contractors');
    }
};