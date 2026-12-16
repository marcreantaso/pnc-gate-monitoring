<?php

namespace App\Models;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens;

    protected $fillable = [
        'display_id',
        'full_name',
        'email',
        'password',
        'role',
        'department',
        'program',
        'year_level',
        'section',
        'status',
    ];

    protected $hidden = ['password'];

    protected function casts(): array
    {
        return [
            'role' => UserRole::class,
            'status' => UserStatus::class,
        ];
    }

    public function credentials(): HasMany
    {
        return $this->hasMany(Credential::class);
    }

    public function faceProfile(): HasOne
    {
        return $this->hasOne(FaceProfile::class);
    }

    public function presence(): HasOne
    {
        return $this->hasOne(Presence::class);
    }
}
