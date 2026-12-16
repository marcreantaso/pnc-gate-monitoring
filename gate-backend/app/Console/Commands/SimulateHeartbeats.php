<?php

namespace App\Console\Commands;

use App\Models\Gate;
use App\Services\HeartbeatService;
use Illuminate\Console\Command;

class SimulateHeartbeats extends Command
{
    protected $signature = 'gates:simulate-heartbeats';

    protected $description = 'Record simulated heartbeats for all gates (testing only; real devices POST /gates/{gate}/heartbeats)';

    public function handle(HeartbeatService $heartbeats): int
    {
        $count = 0;
        foreach (Gate::all() as $gate) {
            foreach (HeartbeatService::DEVICE_TYPES as $type) {
                $heartbeats->record($gate, $type, $type.'-1', 'online', ['simulated' => true]);
                $count++;
            }
        }
        $this->info("Recorded {$count} simulated heartbeats.");

        return self::SUCCESS;
    }
}
