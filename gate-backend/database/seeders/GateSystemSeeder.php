<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class GateSystemSeeder extends Seeder
{
    public function run(): void
    {
        $password = (string) env('SEED_ADMIN_PASSWORD', '');
        $displayId = (string) env('SEED_ADMIN_DISPLAY_ID', 'ADMIN001');

        if ($password === '') {
            $this->command?->warn('SEED_ADMIN_PASSWORD is not set; initial admin not created. Set it in .env and re-run db:seed.');

            return;
        }

        $admin = User::firstOrNew(['display_id' => $displayId]);
        $admin->fill([
            'full_name' => (string) env('SEED_ADMIN_NAME', 'System Administrator'),
            'email' => (string) env('SEED_ADMIN_EMAIL', 'admin@pnc.edu.ph'),
            'password' => Hash::make($password),
            'role' => UserRole::Admin,
            'department' => (string) env('SEED_ADMIN_DEPARTMENT', 'MIS / CCS'),
            'status' => UserStatus::Active,
        ]);
        $admin->save();

        app(SettingsService::class)->seedDefaults($admin);
    }
}
