<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        /* Email becomes optional */
        DB::statement("ALTER TABLE users MODIFY COLUMN email VARCHAR(255) NULL");

        Schema::table('users', function (Blueprint $table) {
            $table->string('username', 40)->nullable()->unique()->after('email');
            $table->boolean('must_change_password')->default(false)->after('is_active');
            $table->string('activation_token', 64)->nullable()->unique()->after('must_change_password');
            $table->timestamp('activation_expires_at')->nullable()->after('activation_token');
            $table->timestamp('activated_at')->nullable()->after('activation_expires_at');
            $table->timestamp('password_changed_at')->nullable()->after('activated_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'username',
                'must_change_password',
                'activation_token',
                'activation_expires_at',
                'activated_at',
                'password_changed_at',
            ]);
        });

        DB::statement("ALTER TABLE users MODIFY COLUMN email VARCHAR(255) NOT NULL");
    }
};