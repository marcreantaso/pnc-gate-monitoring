<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AccessLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'userId' => $this->user_id,
            'personName' => $this->user?->full_name ?? 'Unknown',
            'displayId' => $this->user?->display_id ?? 'UNKNOWN',
            'department' => $this->user?->department ?? 'N/A',
            'gateId' => $this->gate_id,
            'gateName' => $this->gate?->name ?? 'Gate',
            'direction' => $this->direction->value,
            'credentialType' => $this->credential_type->value,
            'faceScore' => $this->face_score,
            'durationMs' => $this->duration_ms,
            'factors' => $this->factors,
            'isOverride' => (bool) $this->is_override,
            'gateCommandStatus' => $this->gate_command_status,
            'decision' => $this->decision->value,
            'reason' => $this->reason,
            'scannedAt' => $this->scanned_at->format('h:i:s A'),
        ];
    }
}
