<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('careers', function (Blueprint $t) {
            $t->id();
            $t->string('title');
            $t->string('slug')->unique();
            $t->string('department', 100)->nullable();
            $t->string('location', 150)->nullable();
            $t->enum('job_type', [
                'full_time', 'part_time', 'contract', 'internship', 'casual',
            ])->default('full_time');
            $t->text('description')->nullable();
            $t->longText('long_description')->nullable();
            $t->json('responsibilities')->nullable();
            $t->json('requirements')->nullable();
            $t->json('benefits')->nullable();
            $t->string('salary_range', 100)->nullable();
            $t->date('closing_date')->nullable();
            $t->unsignedSmallInteger('positions_available')->default(1);
            $t->boolean('is_published')->default(true);
            $t->boolean('is_featured')->default(false);
            $t->unsignedSmallInteger('sort_order')->default(0);
            $t->timestamps();

            $t->index(['is_published', 'sort_order']);
            $t->index('job_type');
            $t->index('closing_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('careers');
    }
};