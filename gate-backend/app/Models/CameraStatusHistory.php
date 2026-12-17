<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CameraStatusHistory extends Model
{
    protected $table = 'camera_status_history';

    protected $fillable = ['gate_id', 'device_key', 'status', 'recorded_at'];

    public function gate(): BelongsTo
    {
        return $this->belongsTo(Gate::class);
    }

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime'];
    }
}
