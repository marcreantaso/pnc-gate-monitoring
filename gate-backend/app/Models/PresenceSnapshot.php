<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PresenceSnapshot extends Model
{
    protected $fillable = ['inside_count', 'recorded_at'];

    protected function casts(): array
    {
        return [
            'inside_count' => 'integer',
            'recorded_at' => 'datetime',
        ];
    }
}
