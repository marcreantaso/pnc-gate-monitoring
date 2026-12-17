<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccessSchedule extends Model
{
    protected $fillable = ['gate_id', 'user_type', 'day_of_week', 'start_time', 'end_time', 'enabled'];

    public function gate(): BelongsTo
    {
        return $this->belongsTo(Gate::class);
    }

    protected function casts(): array
    {
        return [
            'day_of_week' => 'integer',
            'enabled' => 'boolean',
        ];
    }
}
