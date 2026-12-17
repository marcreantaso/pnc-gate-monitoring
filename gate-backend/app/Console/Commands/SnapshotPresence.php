<?php

namespace App\Console\Commands;

use App\Models\Presence;
use App\Models\PresenceSnapshot;
use Illuminate\Console\Command;

class SnapshotPresence extends Command
{
    protected $signature = 'presence:snapshot';

    protected $description = 'Store an hourly snapshot of the campus inside-count (idempotent per hour)';

    public function handle(): int
    {
        $hour = now()->startOfHour();
        $count = Presence::where('is_inside', true)->count();

        PresenceSnapshot::updateOrCreate(
            ['recorded_at' => $hour],
            ['inside_count' => $count],
        );

        $this->info("Snapshot for {$hour->toDateTimeString()}: {$count} inside.");

        return self::SUCCESS;
    }
}
