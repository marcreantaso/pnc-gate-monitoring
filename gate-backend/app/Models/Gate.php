<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Gate extends Model
{
    protected $fillable = [
        'name', 'location', 'online', 'driver', 'controller_host', 'controller_port',
        'relay_channel', 'maintenance_mode', 'maintenance_message',
    ];

    public function schedules(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(AccessSchedule::class);
    }

    public function heartbeats(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(GateHeartbeat::class);
    }

    protected function casts(): array
    {
        return [
            'online' => 'boolean',
            'maintenance_mode' => 'boolean',
            'controller_port' => 'integer',
            'relay_channel' => 'integer',
        ];
    }
}
