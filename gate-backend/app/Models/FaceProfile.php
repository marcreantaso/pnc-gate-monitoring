<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FaceProfile extends Model
{
    protected $fillable = ['user_id', 'embedding', 'samples_count', 'consented_at', 'model', 'model_version'];

    protected function casts(): array
    {
        return [
            'embedding' => 'encrypted:array',
            'consented_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
