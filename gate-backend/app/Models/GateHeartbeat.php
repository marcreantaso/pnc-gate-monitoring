<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GateHeartbeat extends Model
{
    protected $fillable = ['gate_id', 'device_type', 'device_key', 'status', 'last_seen_at', 'details'];

    public function gate(): BelongsTo
    {
        return $this->belongsTo(Gate::class);
    }

    protected function casts(): array
    {
        return [
            'last_seen_at' => 'datetime',
            'details' => 'array',
        ];
    }
}
