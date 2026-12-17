<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('gates')->where('driver', 'simulated')->update(['driver' => 'real']);

        Schema::table('access_logs', function (Blueprint $table) {
            $table->index(['user_id', 'scanned_at']);
            $table->index('scanned_at');
            $table->index(['credential_type', 'scanned_at']);
            $table->index(['decision', 'scanned_at']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->index('status');
        });

        Schema::table('alerts', function (Blueprint $table) {
            $table->index(['type', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('alerts', function (Blueprint $table) {
            $table->dropIndex(['type', 'created_at']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['status']);
        });

        Schema::table('access_logs', function (Blueprint $table) {
            $table->dropIndex(['user_id', 'scanned_at']);
            $table->dropIndex(['scanned_at']);
            $table->dropIndex(['credential_type', 'scanned_at']);
            $table->dropIndex(['decision', 'scanned_at']);
        });
    }
};
