<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Camera extends Model
{
    protected $fillable = ['gate_id', 'name', 'source_type', 'rotation', 'mirror', 'rtsp_url_encrypted', 'gateway_stream_key', 'line_config', 'enabled', 'detect_width', 'min_face_width', 'recognition_config'];

    public function gate(): BelongsTo
    {
        return $this->belongsTo(Gate::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(CameraEvent::class);
    }

    protected function casts(): array
    {
        return [
            'rtsp_url_encrypted' => 'encrypted',
            'line_config' => 'array',
            'recognition_config' => 'array',
            'detect_width' => 'integer',
            'min_face_width' => 'integer',
            'enabled' => 'boolean',
            'rotation' => 'integer',
            'mirror' => 'boolean',
        ];
    }
}
