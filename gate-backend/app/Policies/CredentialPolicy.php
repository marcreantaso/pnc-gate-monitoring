<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Credential;
use App\Models\User;

class CredentialPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    public function view(User $user, Credential $model): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function update(User $user, Credential $model): bool
    {
        return $this->viewAny($user);
    }

    public function delete(User $user, Credential $model): bool
    {
        return $this->viewAny($user);
    }
}
