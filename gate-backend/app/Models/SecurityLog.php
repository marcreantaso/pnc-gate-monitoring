<?php

namespace App\Models;

use App\Enums\SecurityEventType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class SecurityLog extends Model
{
    protected $fillable = [
        'event_type',
        'actor_id',
        'subject_type',
        'subject_id',
        'ip_address',
        'user_agent',
        'metadata',
        'prev_hash',
        'row_hash',
    ];

    protected static function booted(): void
    {
        static::updating(function (): void {
            throw new LogicException('Security logs are append-only.');
        });

        static::deleting(function (): void {
            throw new LogicException('Security logs are append-only.');
        });
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    protected function casts(): array
    {
        return [
            'event_type' => SecurityEventType::class,
            'metadata' => 'array',
            'subject_id' => 'integer',
        ];
    }
}
