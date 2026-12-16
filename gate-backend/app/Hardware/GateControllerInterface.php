<?php

namespace App\Hardware;

use App\Models\Gate;

interface GateControllerInterface
{
    public function open(Gate $gate, string $direction): bool;

    public function name(): string;
}
