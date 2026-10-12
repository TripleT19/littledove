<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('vehicles')) return;

        /* Convert `status` from ENUM to VARCHAR so any future statuses
           work without another migration. Uses a raw statement to avoid
           any doctrine/dbal quirks with the `change()` method. */
        DB::statement("
            ALTER TABLE `vehicles`
            MODIFY COLUMN `status` VARCHAR(30) NOT NULL DEFAULT 'available'
        ");
    }

    public function down(): void
    {
        if (!Schema::hasTable('vehicles')) return;

        DB::statement("
            ALTER TABLE `vehicles`
            MODIFY COLUMN `status`
            ENUM('available','on_trip','maintenance','out_of_service')
            NOT NULL DEFAULT 'available'
        ");
    }
};