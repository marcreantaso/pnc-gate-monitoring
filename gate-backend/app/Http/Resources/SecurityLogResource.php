<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SecurityLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'eventType' => $this->event_type->value,
            'actorId' => $this->actor_id,
            'actorName' => $this->whenLoaded('actor', fn () => $this->actor?->full_name),
            'subjectType' => $this->subject_type,
            'subjectId' => $this->subject_id,
            'ipAddress' => $this->ip_address,
            'metadata' => $this->metadata,
            'createdAt' => $this->created_at?->toJSON(),
        ];
    }
}
