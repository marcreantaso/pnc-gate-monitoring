<?php

namespace App\Models;

use App\Enums\CredentialType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Credential extends Model
{
    protected $fillable = ['user_id', 'type', 'value', 'active', 'revoked_at', 'replaced_by_id', 'archived_at'];

    protected function casts(): array
    {
        return [
            'type' => CredentialType::class,
            'active' => 'boolean',
            'revoked_at' => 'datetime',
            'archived_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function replacedBy(): BelongsTo
    {
        return $this->belongsTo(Credential::class, 'replaced_by_id');
    }
}
