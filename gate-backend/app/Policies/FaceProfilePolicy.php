<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\FaceProfile;
use App\Models\User;

class FaceProfilePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    public function view(User $user, FaceProfile $model): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function update(User $user, FaceProfile $model): bool
    {
        return $this->viewAny($user);
    }

    public function delete(User $user, FaceProfile $model): bool
    {
        return $this->viewAny($user);
    }
}
