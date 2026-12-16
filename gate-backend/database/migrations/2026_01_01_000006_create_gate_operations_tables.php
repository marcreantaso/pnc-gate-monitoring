<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gates', function (Blueprint $table) {
            $table->string('driver', 32)->default('simulated')->after('location');
            $table->string('controller_host', 255)->nullable()->after('driver');
            $table->unsignedInteger('controller_port')->nullable()->after('controller_host');
            $table->unsignedTinyInteger('relay_channel')->nullable()->after('controller_port');
            $table->boolean('maintenance_mode')->default(false)->after('online');
            $table->string('maintenance_message', 255)->nullable()->after('maintenance_mode');
        });

        Schema::create('gate_heartbeats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gate_id')->constrained('gates')->cascadeOnDelete();
            $table->string('device_type', 32);
            $table->string('device_key', 80);
            $table->string('status', 16)->default('offline');
            $table->timestamp('last_seen_at')->nullable();
            $table->json('details')->nullable();
            $table->timestamps();
            $table->unique(['gate_id', 'device_type', 'device_key']);
        });

        Schema::create('alerts', function (Blueprint $table) {
            $table->id();
            $table->string('type', 64);
            $table->string('severity', 16)->default('warning');
            $table->foreignId('gate_id')->nullable()->constrained('gates')->nullOnDelete();
            $table->string('subject_type', 64)->nullable();
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->text('message');
            $table->json('metadata')->nullable();
            $table->string('status', 16)->default('open');
            $table->foreignId('acknowledged_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('acknowledged_at')->nullable();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable();
            $table->text('resolution_note')->nullable();
            $table->timestamps();
            $table->index(['status', 'created_at']);
        });

        Schema::create('gate_emergency_releases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gate_id')->constrained('gates')->cascadeOnDelete();
            $table->foreignId('operator_id')->constrained('users')->cascadeOnDelete();
            $table->text('reason');
            $table->string('driver', 32);
            $table->boolean('acknowledged')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('gate_emergency_releases');
        Schema::dropIfExists('alerts');
        Schema::dropIfExists('gate_heartbeats');
        Schema::table('gates', function (Blueprint $table) {
            $table->dropColumn(['driver', 'controller_host', 'controller_port', 'relay_channel', 'maintenance_mode', 'maintenance_message']);
        });
    }
};
