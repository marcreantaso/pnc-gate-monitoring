<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('campus_users', function (Blueprint $table) {
            $table->id();
            $table->string('display_id', 32)->unique();
            $table->string('full_name', 120);
            $table->string('email', 160)->unique();
            $table->enum('user_type', ['admin', 'guard', 'staff', 'student', 'faculty']);
            $table->string('department', 80);
            $table->enum('status', ['active', 'suspended'])->default('active');
            $table->boolean('is_inside')->default(false);
            $table->boolean('biometric_consent')->default(false);
            $table->timestamps();
        });

        Schema::create('credentials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campus_user_id')->constrained('campus_users')->cascadeOnDelete();
            $table->enum('type', ['BARCODE', 'RFID', 'QR']);
            $table->string('value', 120)->unique();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('gates', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('location', 120);
            $table->enum('direction_mode', ['BOTH', 'IN', 'OUT'])->default('BOTH');
            $table->string('api_token_hash', 128);
            $table->timestamps();
        });

        Schema::create('access_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campus_user_id')->nullable()->constrained('campus_users')->nullOnDelete();
            $table->foreignId('gate_id')->constrained('gates')->cascadeOnDelete();
            $table->enum('direction', ['IN', 'OUT']);
            $table->enum('credential_type', ['BARCODE', 'RFID', 'QR']);
            $table->decimal('face_score', 6, 4)->nullable();
            $table->enum('decision', ['GRANTED', 'DENIED', 'OVERRIDE']);
            $table->string('reason', 160);
            $table->timestamp('scanned_at');
            $table->timestamps();
            $table->index(['gate_id', 'scanned_at']);
        });

        Schema::create('alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('access_log_id')->constrained('access_logs')->cascadeOnDelete();
            $table->string('type', 64);
            $table->enum('severity', ['high', 'medium', 'low'])->default('medium');
            $table->enum('status', ['open', 'resolved'])->default('open');
            $table->string('resolution_note', 240)->nullable();
            $table->timestamps();
        });

        Schema::create('visitors', function (Blueprint $table) {
            $table->id();
            $table->string('full_name', 120);
            $table->string('contact_no', 40);
            $table->string('id_presented', 80);
            $table->string('purpose', 180);
            $table->string('qr_token', 96)->unique();
            $table->timestamp('valid_from');
            $table->timestamp('valid_until');
            $table->enum('status', ['pending', 'checked_in', 'completed', 'cancelled'])->default('pending');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visitors');
        Schema::dropIfExists('alerts');
        Schema::dropIfExists('access_logs');
        Schema::dropIfExists('gates');
        Schema::dropIfExists('credentials');
        Schema::dropIfExists('campus_users');
    }
};
