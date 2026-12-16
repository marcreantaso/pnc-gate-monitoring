<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('camera_status_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gate_id')->nullable()->constrained('gates')->nullOnDelete();
            $table->string('device_key', 80);
            $table->string('status', 16);
            $table->timestamp('recorded_at');
            $table->timestamps();
            $table->index(['device_key', 'recorded_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('camera_status_history');
    }
};
