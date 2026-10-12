<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Add 'open' to the status enum
        DB::statement("
            ALTER TABLE daily_sheets
            MODIFY COLUMN status
            ENUM('open','submitted','rejected','approved')
            NOT NULL DEFAULT 'open'
        ");

        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->timestamp('taken_at')->nullable()->after('notes');
            $table->timestamp('closed_at')->nullable()->after('taken_at');
        });

        Schema::table('daily_sheet_items', function (Blueprint $table) {
            $table->decimal('left_qty', 12, 2)->default(0)->after('used_portions');
            $table->decimal('left_portions', 12, 2)->default(0)->after('left_qty');
        });
    }

    public function down(): void
    {
        Schema::table('daily_sheet_items', function (Blueprint $table) {
            $table->dropColumn(['left_qty', 'left_portions']);
        });

        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->dropColumn(['taken_at', 'closed_at']);
        });

        DB::statement("
            ALTER TABLE daily_sheets
            MODIFY COLUMN status
            ENUM('submitted','rejected','approved')
            NOT NULL DEFAULT 'submitted'
        ");
    }
};