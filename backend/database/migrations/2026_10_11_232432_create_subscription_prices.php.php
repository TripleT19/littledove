<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('subscription_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('outlet_id')
                ->constrained()
                ->cascadeOnDelete();
            $table->enum('meal_type', ['breakfast', 'half_meal', 'full_meal']);
            $table->decimal('monthly_rate', 10, 2);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['outlet_id', 'meal_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_prices');
    }
};