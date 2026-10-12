<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->decimal('total_taken_value', 12, 2)->default(0)->after('notes');
        });
    }

    public function down(): void
    {
        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->dropColumn('total_taken_value');
        });
    }
};