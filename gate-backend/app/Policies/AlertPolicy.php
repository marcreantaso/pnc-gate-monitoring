<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Alert;
use App\Models\User;

class AlertPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    public function view(User $user, Alert $model): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function update(User $user, Alert $model): bool
    {
        return $this->viewAny($user);
    }

    public function delete(User $user, Alert $model): bool
    {
        return false;
    }
}
