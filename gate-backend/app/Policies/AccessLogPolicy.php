<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\AccessLog;
use App\Models\User;

class AccessLogPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    public function view(User $user, AccessLog $model): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function update(User $user, AccessLog $model): bool
    {
        return false;
    }

    public function delete(User $user, AccessLog $model): bool
    {
        return false;
    }
}
