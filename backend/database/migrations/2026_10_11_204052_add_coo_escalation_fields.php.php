<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->foreignId('escalated_to')
                ->nullable()
                ->after('manager_notes')
                ->constrained('users')
                ->nullOnDelete();
            $table->foreignId('escalated_by')
                ->nullable()
                ->after('escalated_to')
                ->constrained('users')
                ->nullOnDelete();
            $table->timestamp('escalated_at')->nullable()->after('escalated_by');
            $table->text('escalation_reason')->nullable()->after('escalated_at');

            $table->foreignId('overridden_by')
                ->nullable()
                ->after('escalation_reason')
                ->constrained('users')
                ->nullOnDelete();
            $table->timestamp('overridden_at')->nullable()->after('overridden_by');
            $table->text('override_notes')->nullable()->after('overridden_at');
        });
    }

    public function down(): void
    {
        Schema::table('daily_sheets', function (Blueprint $table) {
            $table->dropConstrainedForeignId('escalated_to');
            $table->dropConstrainedForeignId('escalated_by');
            $table->dropConstrainedForeignId('overridden_by');
            $table->dropColumn([
                'escalated_at', 'escalation_reason',
                'overridden_at', 'override_notes',
            ]);
        });
    }
};