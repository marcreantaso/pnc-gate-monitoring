<?php

namespace App\Console\Commands;

use App\Models\GateHeartbeat;
use App\Services\AlertService;
use App\Services\HeartbeatService;
use App\Services\SettingsService;
use Illuminate\Console\Command;

class CheckHeartbeats extends Command
{
    protected $signature = 'alerts:check-heartbeats';

    protected $description = 'Raise alerts for stale camera/device heartbeats';

    public function handle(HeartbeatService $heartbeats, AlertService $alerts, SettingsService $settings): int
    {
        $offlineMinutes = (int) $settings->get('alert_offline_minutes');
        $raised = 0;

        foreach (GateHeartbeat::with('gate')->get() as $heartbeat) {
            $stale = !$heartbeat->last_seen_at
                || $heartbeat->last_seen_at->lt(now()->subMinutes($offlineMinutes));
            if (!$stale || $heartbeats->effectiveStatus($heartbeat) !== 'offline') {
                continue;
            }

            $isCamera = $heartbeat->device_type === 'camera';
            $alerts->raise(
                $isCamera ? 'camera_offline' : 'heartbeat_missed',
                $isCamera ? 'critical' : 'warning',
                $heartbeat->gate,
                $heartbeat,
                ($isCamera ? 'Camera' : 'Device')." {$heartbeat->device_key} offline at {$heartbeat->gate?->name} (>{$offlineMinutes}m).",
                ['device_type' => $heartbeat->device_type, 'device_key' => $heartbeat->device_key],
            );
            $raised++;
        }

        $this->info("Checked heartbeats; {$raised} stale device(s) evaluated.");

        return self::SUCCESS;
    }
}
