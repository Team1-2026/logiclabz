<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            if (!Schema::hasColumn('invoices', 'qr_code_data')) {
                $table->text('qr_code_data')->nullable()->after('pdf_path');
            }
            if (!Schema::hasColumn('invoices', 'qr_expires_at')) {
                $table->timestamp('qr_expires_at')->nullable()->after('qr_code_data');
            }
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            if (Schema::hasColumn('invoices', 'qr_expires_at')) {
                $table->dropColumn('qr_expires_at');
            }
            if (Schema::hasColumn('invoices', 'qr_code_data')) {
                $table->dropColumn('qr_code_data');
            }
        });
    }
};
