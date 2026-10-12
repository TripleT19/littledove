<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('menu_items', function (Blueprint $table) {
            // Drop columns now derived from inventory
            $table->dropColumn([
                'name',
                'category',
                'servings_per_portion',
                'stock_quantity',
                'cost_price',
            ]);
        });

        // One menu item per inventory item per outlet
        Schema::table('menu_items', function (Blueprint $table) {
            $table->unique(['outlet_id', 'inventory_item_id'], 'menu_items_outlet_inv_unique');
        });
    }

    public function down(): void
    {
        Schema::table('menu_items', function (Blueprint $table) {
            $table->dropUnique('menu_items_outlet_inv_unique');
            $table->string('name')->nullable();
            $table->string('category')->nullable();
            $table->decimal('servings_per_portion', 10, 2)->default(1);
            $table->decimal('stock_quantity', 10, 2)->default(0);
            $table->decimal('cost_price', 10, 2)->default(0);
        });
    }
};