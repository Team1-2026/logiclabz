<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasTable('erp_settings')) {
            return;
        }

        if (!Schema::hasColumn('erp_settings', 'tenant_domain')) {
            Schema::table('erp_settings', function (Blueprint $table) {
                $table->string('tenant_domain')->nullable()->default('default')->after('erp_name');
            });
        }

        if (!Schema::hasColumn('erp_settings', 'tenant_id')) {
            Schema::table('erp_settings', function (Blueprint $table) {
                $table->string('tenant_id')->nullable()->after('tenant_domain');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('erp_settings')) {
            return;
        }

        Schema::table('erp_settings', function (Blueprint $table) {
            if (Schema::hasColumn('erp_settings', 'tenant_id')) {
                $table->dropColumn('tenant_id');
            }
            if (Schema::hasColumn('erp_settings', 'tenant_domain')) {
                $table->dropColumn('tenant_domain');
            }
        });
    }
};

