<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GateResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'location' => $this->location,
            'online' => app(\App\Services\HeartbeatService::class)->gateOnline($this->resource),
            'driver' => $this->driver,
            'controllerHost' => $this->controller_host,
            'controllerPort' => $this->controller_port,
            'relayChannel' => $this->relay_channel,
            'maintenanceMode' => (bool) $this->maintenance_mode,
            'maintenanceMessage' => $this->maintenance_message,
        ];
    }
}
