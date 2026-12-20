<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cameras', function (Blueprint $table) {
            $table->string('source_type', 20)->default('webcam')->after('name');
            $table->unsignedSmallInteger('rotation')->default(0)->after('source_type');
            $table->boolean('mirror')->default(false)->after('rotation');
        });
    }

    public function down(): void
    {
        Schema::table('cameras', function (Blueprint $table) {
            $table->dropColumn(['source_type', 'rotation', 'mirror']);
        });
    }
};
