
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {

            if (!Schema::hasColumn('inquiries', 'payment_method')) {
                $table->string('payment_method', 30)->nullable();
            }

            if (!Schema::hasColumn('inquiries', 'expires_at')) {
                $table->timestamp('expires_at')->nullable();
            }

            if (!Schema::hasColumn('inquiries', 'payment_proof_path')) {
                $table->text('payment_proof_path')->nullable();
            }

            if (!Schema::hasColumn('inquiries', 'payment_proof_note')) {
                $table->text('payment_proof_note')->nullable();
            }

            if (!Schema::hasColumn('inquiries', 'admin_confirmed_at')) {
                $table->timestamp('admin_confirmed_at')->nullable();
            }

            if (!Schema::hasColumn('inquiries', 'admin_confirmed_by')) {
                $table->unsignedBigInteger('admin_confirmed_by')->nullable();
            }

            if (!Schema::hasColumn('inquiries', 'payment_confirmed_at')) {
                $table->timestamp('payment_confirmed_at')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {

            $columns = [
                'payment_method',
                'expires_at',
                'payment_proof_path',
                'payment_proof_note',
                'admin_confirmed_at',
                'admin_confirmed_by',
                'payment_confirmed_at',
            ];

            foreach ($columns as $column) {
                if (Schema::hasColumn('inquiries', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
