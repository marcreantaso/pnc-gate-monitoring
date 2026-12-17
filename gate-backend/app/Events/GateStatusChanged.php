<?php

namespace App\Events;

use App\Models\Gate;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class GateStatusChanged implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public int $gateId,
        public string $gateName,
        public bool $online,
        public bool $maintenanceMode,
    ) {}

    public static function forGate(Gate $gate, bool $online): self
    {
        return new self($gate->id, $gate->name, $online, (bool) $gate->maintenance_mode);
    }

    public function broadcastOn(): array
    {
        return [new PrivateChannel('gates')];
    }

    public function broadcastAs(): string
    {
        return 'gate.status_changed';
    }

    public function broadcastWith(): array
    {
        return [
            'gateId' => $this->gateId,
            'gateName' => $this->gateName,
            'online' => $this->online,
            'maintenanceMode' => $this->maintenanceMode,
        ];
    }
}
