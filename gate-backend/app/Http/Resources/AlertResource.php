<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AlertResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'severity' => $this->severity,
            'gateId' => $this->gate_id,
            'gateName' => $this->gate?->name,
            'subjectType' => $this->subject_type,
            'subjectId' => $this->subject_id,
            'message' => $this->message,
            'metadata' => $this->metadata,
            'status' => $this->status,
            'acknowledgedBy' => $this->acknowledged_by,
            'acknowledgedAt' => $this->acknowledged_at?->toJSON(),
            'resolvedBy' => $this->resolved_by,
            'resolvedAt' => $this->resolved_at?->toJSON(),
            'resolutionNote' => $this->resolution_note,
            'createdAt' => $this->created_at?->toJSON(),
        ];
    }
}
