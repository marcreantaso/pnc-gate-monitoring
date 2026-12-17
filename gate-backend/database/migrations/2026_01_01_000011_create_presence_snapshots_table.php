<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('presence_snapshots', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('inside_count');
            $table->timestamp('recorded_at')->unique();
            $table->timestamps();
            $table->index('recorded_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('presence_snapshots');
    }
};
