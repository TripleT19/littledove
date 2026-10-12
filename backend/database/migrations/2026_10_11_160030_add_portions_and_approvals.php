<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        /* ── Inventory: add yield ratio ── */
        Schema::table('inventory_items', function (Blueprint $table) {
            $table->decimal('portions_per_unit', 10, 2)->nullable()->after('unit');
            $table->string('portion_unit', 30)->nullable()->after('portions_per_unit');
        });

        /* ── Menu items: link to inventory + serving portions ── */
        Schema::table('menu_items', function (Blueprint $table) {
            $table->foreignId('inventory_item_id')
                  ->nullable()
                  ->after('outlet_id')
                  ->constrained('inventory_items')
                  ->nullOnDelete();
            $table->decimal('servings_per_portion', 10, 2)
                  ->default(1)
                  ->after('inventory_item_id');
        });

        /* ── Daily sheets: extend status + approval metadata ── */
        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->enum('status', ['draft', 'submitted', 'rejected', 'approved'])
                  ->default('draft')
                  ->change();
            $table->text('manager_notes')->nullable()->after('notes');
            $table->foreignId('checked_by')->nullable()->after('manager_notes')
                  ->constrained('users')->nullOnDelete();
            $table->timestamp('checked_at')->nullable()->after('checked_by');
            $table->foreignId('approved_by')->nullable()->after('checked_at')
                  ->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable()->after('approved_by');
        });

        /* ── Daily sheet items: quantity + portions both ── */
        Schema::table('daily_sheet_items', function (Blueprint $table) {
            $table->foreignId('inventory_item_id')->nullable()->after('menu_item_id');
            $table->decimal('portions_per_unit', 10, 2)->default(1)->after('inventory_item_id');
            $table->decimal('opening_portions',  12, 2)->default(0)->after('opening_qty');
            $table->decimal('taken_portions',    12, 2)->default(0)->after('taken_qty');
            $table->decimal('used_portions',     12, 2)->default(0)->after('used_qty');
            $table->decimal('balance_portions',  12, 2)->default(0)->after('balance_qty');
        });
    }

    public function down(): void
    {
        Schema::table('daily_sheet_items', function (Blueprint $table) {
            $table->dropColumn([
                'inventory_item_id', 'portions_per_unit',
                'opening_portions', 'taken_portions', 'used_portions', 'balance_portions',
            ]);
        });

        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->dropConstrainedForeignId('checked_by');
            $table->dropConstrainedForeignId('approved_by');
            $table->dropColumn(['manager_notes', 'checked_at', 'approved_at']);
            $table->enum('status', ['draft', 'submitted', 'approved'])->default('draft')->change();
        });

        Schema::table('menu_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('inventory_item_id');
            $table->dropColumn('servings_per_portion');
        });

        Schema::table('inventory_items', function (Blueprint $table) {
            $table->dropColumn(['portions_per_unit', 'portion_unit']);
        });
    }
};