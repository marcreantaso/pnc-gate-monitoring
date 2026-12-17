<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\SecurityLog;
use App\Models\User;

class SecurityLogPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    public function view(User $user, SecurityLog $model): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function update(User $user, SecurityLog $model): bool
    {
        return false;
    }

    public function delete(User $user, SecurityLog $model): bool
    {
        return false;
    }
}
