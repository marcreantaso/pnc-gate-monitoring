<?php

namespace App\Hardware;

use App\Models\Gate;
use RuntimeException;

class RealGateController implements GateControllerInterface
{
    public function open(Gate $gate, string $direction): bool
    {
        throw new RuntimeException('Real gate controller driver is not configured for gate '.$gate->name.'.');
    }

    public function name(): string
    {
        return 'real';
    }
}
