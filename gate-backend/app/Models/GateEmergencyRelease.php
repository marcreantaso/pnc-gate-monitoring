<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GateEmergencyRelease extends Model
{
    protected $fillable = ['gate_id', 'operator_id', 'reason', 'driver', 'acknowledged'];

    public function gate(): BelongsTo
    {
        return $this->belongsTo(Gate::class);
    }

    public function operator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'operator_id');
    }

    protected function casts(): array
    {
        return ['acknowledged' => 'boolean'];
    }
}
