<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Gate;
use App\Models\User;

class GatePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    public function view(User $user, Gate $model): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function update(User $user, Gate $model): bool
    {
        return $this->viewAny($user);
    }

    public function delete(User $user, Gate $model): bool
    {
        return $this->viewAny($user);
    }

    public function operate(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function emergencyRelease(User $user): bool
    {
        return $this->viewAny($user);
    }
}
