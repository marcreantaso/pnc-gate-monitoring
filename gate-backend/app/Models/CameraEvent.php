<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CameraEvent extends Model
{
    protected $fillable = ['camera_id', 'track_id', 'direction', 'event_at', 'snapshot_path', 'metadata'];

    public function camera(): BelongsTo
    {
        return $this->belongsTo(Camera::class);
    }

    protected function casts(): array
    {
        return [
            'event_at' => 'datetime',
            'metadata' => 'array',
        ];
    }
}
