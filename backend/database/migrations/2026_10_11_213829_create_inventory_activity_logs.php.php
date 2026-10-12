<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('inventory_activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inventory_item_id')
                ->nullable()
                ->constrained()
                ->nullOnDelete();
            $table->string('item_name');
            $table->foreignId('outlet_id')
                ->nullable()
                ->constrained()
                ->nullOnDelete();
            $table->foreignId('user_id')
                ->constrained()
                ->cascadeOnDelete();
            $table->enum('action', ['created', 'updated', 'adjusted', 'deleted']);
            $table->decimal('delta', 14, 2)->nullable();
            $table->decimal('old_quantity', 14, 2)->nullable();
            $table->decimal('new_quantity', 14, 2)->nullable();
            $table->json('changes')->nullable();
            $table->string('reason')->nullable();
            $table->timestamps();

            $table->index(['created_at']);
            $table->index(['action']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_activity_logs');
    }
};