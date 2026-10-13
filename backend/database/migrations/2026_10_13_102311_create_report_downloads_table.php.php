<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('report_downloads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->json('reports');            // ['revenue', 'expenses', …]
            $table->string('format', 20);       // pdf | excel
            $table->string('file_name', 255);
            $table->json('filters')->nullable(); // from, to, outlet_id, …
            $table->unsignedInteger('rows_count')->default(0);
            $table->unsignedInteger('file_size')->default(0); // bytes
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
            $table->index(['format', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_downloads');
    }
};