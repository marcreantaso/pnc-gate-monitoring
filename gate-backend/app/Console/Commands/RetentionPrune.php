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
        $this->info("Pruned {$deleted} access logs older than {$days} days (cutoff {$cutoff->toJSON()}). Snapshots: none stored yet.");

        return self::SUCCESS;
    }
}
