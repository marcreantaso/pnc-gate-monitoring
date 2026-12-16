<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cameras', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gate_id')->nullable()->constrained('gates')->nullOnDelete();
            $table->string('name', 120);
            $table->text('rtsp_url_encrypted')->nullable();
            $table->string('gateway_stream_key', 120)->unique();
            $table->json('line_config')->nullable();
            $table->boolean('enabled')->default(true);
            $table->timestamps();
        });

        Schema::create('camera_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('camera_id')->constrained('cameras')->cascadeOnDelete();
            $table->string('track_id', 120);
            $table->string('direction', 16);
            $table->timestamp('event_at');
            $table->string('snapshot_path', 255)->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->index(['camera_id', 'event_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('camera_events');
        Schema::dropIfExists('cameras');
    }
};
