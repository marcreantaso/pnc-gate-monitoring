<?php

namespace Database\Seeders;

use App\Enums\AccessDecision;
use App\Enums\CredentialType;
use App\Enums\GateDirection;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\AccessLog;
use App\Models\Credential;
use App\Models\FaceProfile;
use App\Models\Gate;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class GateSystemSeeder extends Seeder
{
    public function run(): void
    {
        $mainGate = Gate::create(['name' => 'Main Gate', 'location' => 'Katapatan Main Entrance', 'online' => true]);
        Gate::create(['name' => 'Back Gate', 'location' => 'Rear Parking Exit', 'online' => true]);

        $admin = User::create([
            'display_id' => 'ADMIN001',
            'full_name' => 'System Administrator',
            'email' => 'admin@pnc.edu.ph',
            'password' => Hash::make('Password123!'),
            'role' => UserRole::Admin,
            'department' => 'MIS / CCS',
            'status' => UserStatus::Active,
        ]);

        $guard = User::create([
            'display_id' => 'GRD001',
            'full_name' => 'Juan Dela Cruz',
            'email' => 'guard@pnc.edu.ph',
            'password' => Hash::make('Password123!'),
            'role' => UserRole::Guard,
            'department' => 'Campus Security',
            'status' => UserStatus::Active,
        ]);

        $student = User::create([
            'display_id' => '2302510',
            'full_name' => 'Marc Gian R. Reantaso',
            'email' => '2302510@pnc.edu.ph',
            'password' => Hash::make('Password123!'),
            'role' => null,
            'department' => 'BSCS - 4CS-C',
            'status' => UserStatus::Active,
        ]);

        Credential::create(['user_id' => $admin->id, 'type' => CredentialType::Rfid, 'value' => 'RFID-ADMIN001', 'active' => true]);
        Credential::create(['user_id' => $guard->id, 'type' => CredentialType::Rfid, 'value' => 'RFID-GRD001', 'active' => true]);
        Credential::create(['user_id' => $student->id, 'type' => CredentialType::Barcode, 'value' => '2302510', 'active' => true]);
        Credential::create(['user_id' => $student->id, 'type' => CredentialType::Qr, 'value' => 'PNC-QR-2302510', 'active' => true]);

        foreach ([$admin, $guard, $student] as $person) {
            FaceProfile::create([
                'user_id' => $person->id,
                'embedding' => array_fill(0, 128, 0.05),
                'samples_count' => 1,
                'consented_at' => now(),
            ]);
            Presence::create([
                'user_id' => $person->id,
                'last_gate_id' => $mainGate->id,
                'is_inside' => $person->id !== $student->id,
            ]);
        }

        AccessLog::create([
            'user_id' => $guard->id,
            'gate_id' => $mainGate->id,
            'direction' => GateDirection::In,
            'credential_type' => CredentialType::Rfid,
            'face_score' => 0.3120,
            'decision' => AccessDecision::Granted,
            'reason' => 'FACE_MATCHED',
            'scanned_at' => now(),
        ]);
    }
}
