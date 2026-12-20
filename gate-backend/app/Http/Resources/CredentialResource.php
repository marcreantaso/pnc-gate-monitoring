<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CredentialResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type->value,
            'value' => $this->value,
            'active' => $this->active,
            'revokedAt' => $this->revoked_at?->toIso8601String(),
            'replacedById' => $this->replaced_by_id,
            'archivedAt' => $this->archived_at?->toIso8601String(),
        ];
    }
}
