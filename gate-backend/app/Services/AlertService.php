<?php

namespace App\Services;

use App\Models\Alert;
use App\Models\Gate;
use Illuminate\Database\Eloquent\Model;

class AlertService
{
    public function raise(string $type, string $severity, ?Gate $gate, ?Model $subject, string $message, array $metadata = []): Alert
    {
        $existing = Alert::where('type', $type)
            ->where('status', 'open')
            ->where('gate_id', $gate?->id)
            ->where('subject_type', $subject?->getMorphClass())
            ->where('subject_id', $subject?->getKey())
            ->where('created_at', '>=', now()->subMinutes(15))
            ->latest('id')
            ->first();

        if ($existing) {
            return $existing;
        }

        return Alert::create([
            'type' => $type,
            'severity' => $severity,
            'gate_id' => $gate?->id,
            'subject_type' => $subject?->getMorphClass(),
            'subject_id' => $subject?->getKey(),
            'message' => $message,
            'metadata' => $metadata !== [] ? $metadata : null,
            'status' => 'open',
        ]);
    }
}
