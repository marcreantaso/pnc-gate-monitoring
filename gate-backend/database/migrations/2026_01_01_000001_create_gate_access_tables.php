<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('display_id', 32)->unique();
            $table->string('full_name', 120);
            $table->string('email', 160)->unique();
            $table->string('password');
            $table->string('role', 20)->nullable();
            $table->string('department', 80);
            $table->string('status', 20)->default('active');
            $table->timestamps();
        });

        Schema::create('credentials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type', 16);
            $table->string('value', 120)->unique();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('face_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->longText('embedding')->nullable();
            $table->unsignedTinyInteger('samples_count')->default(0);
            $table->timestamp('consented_at')->nullable();
            $table->timestamps();
        });

        Schema::create('gates', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('location', 120);
            $table->boolean('online')->default(true);
            $table->timestamps();
        });

        Schema::create('presence', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->foreignId('last_gate_id')->nullable()->constrained('gates')->nullOnDelete();
            $table->boolean('is_inside')->default(false);
            $table->timestamps();
        });

        Schema::create('access_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('gate_id')->constrained('gates')->cascadeOnDelete();
            $table->string('direction', 8);
            $table->string('credential_type', 16);
            $table->decimal('face_score', 6, 4)->nullable();
            $table->string('decision', 16);
            $table->string('reason', 120);
            $table->timestamp('scanned_at');
            $table->timestamps();
            $table->index(['gate_id', 'scanned_at']);
            $table->index(['decision', 'direction']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('access_logs');
        Schema::dropIfExists('presence');
        Schema::dropIfExists('gates');
        Schema::dropIfExists('face_profiles');
        Schema::dropIfExists('credentials');
        Schema::dropIfExists('users');
    }
};
