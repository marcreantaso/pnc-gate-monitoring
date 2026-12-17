<?php

namespace App\Events;

use App\Models\AccessLog;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class AccessDecided implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public AccessLog $accessLog) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('gates')];
    }

    public function broadcastAs(): string
    {
        return 'access.decided';
    }

    public function broadcastWith(): array
    {
        return [
            'id' => $this->accessLog->id,
            'gateId' => $this->accessLog->gate_id,
            'userId' => $this->accessLog->user_id,
            'personName' => $this->accessLog->user?->full_name,
            'direction' => $this->accessLog->direction->value,
            'decision' => $this->accessLog->decision->value,
            'reason' => $this->accessLog->reason,
            'isOverride' => (bool) $this->accessLog->is_override,
            'scannedAt' => $this->accessLog->scanned_at?->toJSON(),
        ];
    }
}
