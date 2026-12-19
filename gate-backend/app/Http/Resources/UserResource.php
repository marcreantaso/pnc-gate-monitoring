<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'displayId' => $this->display_id,
            'fullName' => $this->full_name,
            'email' => $this->email,
            'role' => $this->role?->value,
            'department' => $this->department,
            'program' => $this->program,
            'yearLevel' => $this->year_level,
            'section' => $this->section,
            'status' => $this->status->value,
            'isInside' => (bool) ($this->presence?->is_inside ?? false),
            'credentials' => CredentialResource::collection($this->whenLoaded('credentials')),
            'faceProfile' => [
                'consentedAt' => $this->faceProfile?->consented_at?->toIso8601String(),
                'samplesCount' => (int) ($this->faceProfile?->samples_count ?? 0),
                'model' => $this->faceProfile?->model,
                'modelVersion' => $this->faceProfile?->model_version,
                'enrolled' => (bool) ($this->faceProfile && $this->faceProfile->consented_at !== null && $this->faceProfile->samples_count > 0 && $this->faceProfile->model === config('gate.face.model')),
                'reenrollRequired' => (bool) ($this->faceProfile && $this->faceProfile->samples_count > 0 && $this->faceProfile->model !== config('gate.face.model')),
            ],
        ];
    }
}
