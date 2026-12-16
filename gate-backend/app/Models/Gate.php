<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Gate extends Model
{
    protected $fillable = ['name', 'location', 'online'];

    public function schedules(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(AccessSchedule::class);
    }

    protected function casts(): array
    {
        return ['online' => 'boolean'];
    }
}
