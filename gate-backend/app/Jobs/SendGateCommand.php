<?php

namespace App\Jobs;

use App\Hardware\GateControllerInterface;
use App\Models\AccessLog;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class SendGateCommand implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(
        public int $gateId,
        public int $accessLogId,
        public string $direction,
    ) {}

    public function backoff(): array
    {
        return [5, 15, 30];
    }

    public function handle(GateControllerInterface $controller): void
    {
        $log = AccessLog::find($this->accessLogId);
        if (!$log) {
            return;
        }

        try {
            $ack = $controller->open($log->gate, $this->direction);
            $log->update(['gate_command_status' => $ack ? 'acknowledged' : 'failed']);
            if (!$ack) {
                throw new \RuntimeException('Gate controller did not acknowledge.');
            }
        } catch (Throwable $e) {
            $log->update(['gate_command_status' => 'failed']);
            throw $e;
        }
    }
}
