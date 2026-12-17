<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class CameraStatusChanged implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public ?int $cameraId,
        public ?int $gateId,
        public string $deviceKey,
        public string $status,
    ) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('cameras')];
    }

    public function broadcastAs(): string
    {
        return 'camera.status_changed';
    }

    public function broadcastWith(): array
    {
        return [
            'cameraId' => $this->cameraId,
            'gateId' => $this->gateId,
            'deviceKey' => $this->deviceKey,
            'status' => $this->status,
        ];
    }
}
