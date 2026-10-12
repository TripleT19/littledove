<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('outlets', function (Blueprint $table) {
            $table->foreignId('inventory_outlet_id')
                ->nullable()
                ->after('location')
                ->constrained('outlets')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('outlets', function (Blueprint $table) {
            $table->dropConstrainedForeignId('inventory_outlet_id');
        });
    }
};