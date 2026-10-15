<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inquiries', function (Blueprint $t) {
            $t->id();
            $t->string('reference', 32)->unique();
            $t->enum('type', ['contact', 'hostel', 'meal_plan', 'catering', 'career', 'other'])
              ->default('contact');
            $t->string('full_name');
            $t->string('email')->nullable();
            $t->string('phone')->nullable();
            $t->string('subject')->nullable();
            $t->text('message')->nullable();

            // Contextual links
            $t->foreignId('outlet_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('hostel_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('room_id')->nullable()->constrained()->nullOnDelete();

            $t->date('preferred_date')->nullable();
            $t->date('check_in')->nullable();
            $t->date('check_out')->nullable();
            $t->unsignedSmallInteger('guests')->nullable();

            $t->enum('status', ['new', 'contacted', 'converted', 'closed'])->default('new');
            $t->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $t->text('internal_notes')->nullable();

            $t->string('source', 50)->default('website');
            $t->string('ip', 45)->nullable();
            $t->string('user_agent', 255)->nullable();

            $t->timestamps();
            $t->index(['status', 'created_at']);
            $t->index(['type', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inquiries');
    }
};