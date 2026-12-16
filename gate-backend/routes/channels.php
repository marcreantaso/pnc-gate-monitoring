<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('gates', function ($user) {
    return $user->role === \App\Enums\UserRole::Admin;
});

Broadcast::channel('alerts', function ($user) {
    return $user->role === \App\Enums\UserRole::Admin;
});

Broadcast::channel('cameras', function ($user) {
    return $user->role === \App\Enums\UserRole::Admin;
});
