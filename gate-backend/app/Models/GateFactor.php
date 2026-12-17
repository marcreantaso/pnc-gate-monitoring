<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GateFactor extends Model
{
    protected $fillable = ['gate_id', 'user_type', 'enabled', 'require_face', 'liveness_required'];

    public function gate(): BelongsTo
    {
        return $this->belongsTo(Gate::class);
    }

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'require_face' => 'boolean',
            'liveness_required' => 'boolean',
        ];
    }
}
