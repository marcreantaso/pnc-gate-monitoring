<?php

namespace App\Models;

use App\Enums\AccessDecision;
use App\Enums\CredentialType;
use App\Enums\GateDirection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccessLog extends Model
{
    protected $fillable = [
        'user_id',
        'gate_id',
        'direction',
        'credential_type',
        'face_score',
        'duration_ms',
        'factors',
        'is_override',
        'gate_command_status',
        'decision',
        'reason',
        'scanned_at',
    ];

    protected function casts(): array
    {
        return [
            'direction' => GateDirection::class,
            'credential_type' => CredentialType::class,
            'decision' => AccessDecision::class,
            'face_score' => 'float',
            'duration_ms' => 'integer',
            'factors' => 'array',
            'is_override' => 'boolean',
            'scanned_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function gate(): BelongsTo
    {
        return $this->belongsTo(Gate::class);
    }
}
