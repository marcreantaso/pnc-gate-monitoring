<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('program', 80)->nullable()->after('department');
            $table->string('year_level', 20)->nullable()->after('program');
            $table->string('section', 32)->nullable()->after('year_level');
        });

        Schema::table('credentials', function (Blueprint $table) {
            $table->string('value', 512)->change();
            $table->timestamp('revoked_at')->nullable()->after('active');
            $table->foreignId('replaced_by_id')->nullable()->after('revoked_at')
                ->constrained('credentials')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('credentials', function (Blueprint $table) {
            $table->dropForeign(['replaced_by_id']);
            $table->dropColumn(['revoked_at', 'replaced_by_id']);
            $table->string('value', 120)->change();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['program', 'year_level', 'section']);
        });
    }
};
