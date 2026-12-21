<?php

namespace App\Console\Commands;

use App\Models\FaceProfile;
use App\Services\SecurityLogService;
use App\Services\VisionClientService;
use App\Enums\SecurityEventType;
use Illuminate\Console\Command;

class ResetFaceProfiles extends Command
{
    protected $signature = 'faces:reset {--force : Delete every face profile (backup first)}';

    protected $description = 'List or delete all enrolled face profiles so students can re-enroll';

    public function handle(SecurityLogService $audit, VisionClientService $vision): int
    {
        $profiles = FaceProfile::query()->with('user')->get();

        if ($profiles->isEmpty()) {
            $this->info('No face profiles to reset.');
            return self::SUCCESS;
        }

        $this->table(
            ['User ID', 'Student', 'Samples', 'Model'],
            $profiles->map(fn (FaceProfile $p) => [
                $p->user_id,
                $p->user?->display_id ?? 'missing user',
                (int) $p->samples_count,
                $p->model ?? 'legacy',
            ])->all(),
        );

        if (!$this->option('force')) {
            $this->warn('Dry run: nothing deleted. Re-run with --force after a backup.');
            return self::SUCCESS;
        }

        $backup = $this->call('backup:database');
        if ($backup !== self::SUCCESS) {
            $this->error('Backup failed; aborting the reset.');
            return self::FAILURE;
        }

        $count = $profiles->count();
        FaceProfile::query()->delete();
        $audit->record(SecurityEventType::FaceProfilesReset, null, null, ['deleted' => $count]);
        $vision->reloadGallery();

        $this->info("Deleted {$count} face profile(s). Every student must enroll again.");
        return self::SUCCESS;
    }
}
