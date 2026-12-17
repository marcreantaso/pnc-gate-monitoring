<?php

namespace App\Events;

use App\Models\CameraEvent;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class CameraEventOccurred implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public CameraEvent $cameraEvent) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('cameras')];
    }

    public function broadcastAs(): string
    {
        return 'camera.event';
    }

    public function broadcastWith(): array
    {
        return [
            'id' => $this->cameraEvent->id,
            'cameraId' => $this->cameraEvent->camera_id,
            'trackId' => $this->cameraEvent->track_id,
            'direction' => $this->cameraEvent->direction,
            'eventAt' => $this->cameraEvent->event_at?->toJSON(),
            'hasSnapshot' => $this->cameraEvent->snapshot_path !== null,
        ];
    }
}
