<?php

namespace App\Hardware;

use App\Models\Gate;
use Illuminate\Support\Facades\Log;

class SimulatedGateController implements GateControllerInterface
{
    public function open(Gate $gate, string $direction): bool
    {
        Log::info('Simulated gate open command acknowledged.', [
            'gate_id' => $gate->id,
            'gate' => $gate->name,
            'direction' => $direction,
        ]);

        return true;
    }

    public function name(): string
    {
        return 'simulated';
    }
}
