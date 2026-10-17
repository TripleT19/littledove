<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('career_applications', function (Blueprint $t) {
            $t->id();
            $t->foreignId('career_id')->nullable()->constrained()->nullOnDelete();
            $t->string('job_title');                       // snapshot
            $t->string('reference', 20)->unique();          // CA-XXXXXXXX
            $t->string('full_name');
            $t->string('email');
            $t->string('phone', 40);
            $t->text('cover_letter')->nullable();           // typed text
            $t->string('cv_path')->nullable();
            $t->string('application_letter_path')->nullable();
            $t->enum('status', [
                'new', 'reviewed', 'shortlisted', 'rejected', 'hired',
            ])->default('new');
            $t->text('internal_notes')->nullable();
            $t->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('reviewed_at')->nullable();
            $t->string('ip', 45)->nullable();
            $t->string('user_agent', 255)->nullable();
            $t->timestamps();

            $t->index(['career_id', 'status']);
            $t->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('career_applications');
    }
};