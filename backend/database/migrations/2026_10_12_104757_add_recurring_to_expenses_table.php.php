<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->boolean('is_recurring')->default(false)->after('status');
            $table->foreignId('recurring_parent_id')
                  ->nullable()
                  ->after('is_recurring')
                  ->constrained('expenses')
                  ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropForeign(['recurring_parent_id']);
            $table->dropColumn(['is_recurring', 'recurring_parent_id']);
        });
    }
};