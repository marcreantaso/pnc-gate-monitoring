<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Gate extends Model
{
    protected $fillable = ['name', 'location', 'online'];

    protected function casts(): array
    {
        return ['online' => 'boolean'];
    }
}
