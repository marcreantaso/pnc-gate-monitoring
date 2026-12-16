<?php

namespace App\Console\Commands;

use App\Models\AccessLog;
use App\Services\SettingsService;
use Illuminate\Console\Command;

class RetentionPrune extends Command
{
    protected $signature = 'security:prune-retention';

    protected $description = 'Delete access logs older than the retention setting (security_logs are never pruned: hash chain)';

    public function handle(SettingsService $settings): int
    {
        $days = (int) $settings->get('access_log_retention_days');
        $cutoff = now()->subDays($days);
        $deleted = AccessLog::query()->where('scanned_at', '<', $cutoff)->delete();

        $snapshotDays = (int) $settings->get('snapshot_retention_days');
        $snapshotCutoff = now()->subDays($snapshotDays);
        $expiredEvents = \App\Models\CameraEvent::where('event_at', '<', $snapshotCutoff)->get();
        foreach ($expiredEvents as $event) {
            if ($event->snapshot_path) {
                \Illuminate\Support\Facades\Storage::disk('local')->delete($event->snapshot_path);
            }
        }
        $snapshotDeleted = $expiredEvents->count();
        $expiredEvents->each->delete();

        $this->info("Pruned {$deleted} access logs older than {$days} days; {$snapshotDeleted} camera events/snapshots older than {$snapshotDays} days (cutoff {$cutoff->toJSON()}). security_logs are never pruned.");

        return self::SUCCESS;
    }
}
