<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Camera;
use App\Models\User;

class CameraPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    /**
     * Seeing identified faces (ID number, name, program) on the camera
     * view requires this separate permission. Admin-only today; the
     * system has no other login role yet.
     */
    public function viewIdentities(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    public function view(User $user, Camera $model): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function update(User $user, Camera $model): bool
    {
        return $this->viewAny($user);
    }

    public function delete(User $user, Camera $model): bool
    {
        return $this->viewAny($user);
    }
}
