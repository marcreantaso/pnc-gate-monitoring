<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gate_factors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gate_id')->constrained('gates')->cascadeOnDelete();
            $table->string('user_type', 32);
            $table->boolean('enabled')->default(true);
            $table->boolean('require_face')->default(true);
            $table->boolean('liveness_required')->default(false);
            $table->timestamps();
            $table->unique(['gate_id', 'user_type']);
        });

        Schema::create('access_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gate_id')->constrained('gates')->cascadeOnDelete();
            $table->string('user_type', 32);
            $table->unsignedTinyInteger('day_of_week');
            $table->time('start_time');
            $table->time('end_time');
            $table->boolean('enabled')->default(true);
            $table->timestamps();
            $table->index(['gate_id', 'user_type', 'day_of_week']);
        });

        Schema::create('access_overrides', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('gate_id')->constrained('gates')->cascadeOnDelete();
            $table->string('direction', 8);
            $table->foreignId('operator_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('approver_id')->constrained('users')->cascadeOnDelete();
            $table->text('reason');
            $table->timestamps();
        });

        Schema::table('access_logs', function (Blueprint $table) {
            $table->unsignedInteger('duration_ms')->nullable()->after('face_score');
            $table->json('factors')->nullable()->after('duration_ms');
            $table->boolean('is_override')->default(false)->after('factors');
            $table->string('gate_command_status', 32)->nullable()->after('is_override');
        });
    }

    public function down(): void
    {
        Schema::table('access_logs', function (Blueprint $table) {
            $table->dropColumn(['duration_ms', 'factors', 'is_override', 'gate_command_status']);
        });

        Schema::dropIfExists('access_overrides');
        Schema::dropIfExists('access_schedules');
        Schema::dropIfExists('gate_factors');
    }
};
