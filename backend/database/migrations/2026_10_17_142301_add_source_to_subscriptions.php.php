<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasColumn('subscriptions', 'source')) {
            Schema::table('subscriptions', function (Blueprint $t) {
                $t->string('source', 20)->default('manual')->after('notes');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('subscriptions', 'source')) {
            Schema::table('subscriptions', fn (Blueprint $t) => $t->dropColumn('source'));
        }
    }
};