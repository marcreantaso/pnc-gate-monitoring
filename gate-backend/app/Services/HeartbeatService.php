<?php

namespace App\Services;

use App\Models\CameraStatusHistory;
use App\Models\Gate;
use App\Models\GateHeartbeat;
use Illuminate\Support\Facades\Cache;

class HeartbeatService
{
    public const STALE_SECONDS = 45;

    public const DEVICE_TYPES = ['rfid_reader', 'qr_reader', 'camera', 'controller'];

    public function record(Gate $gate, string $deviceType, string $deviceKey, string $status, array $details = []): GateHeartbeat
    {
        $previous = GateHeartbeat::where('gate_id', $gate->id)
            ->where('device_type', $deviceType)
            ->where('device_key', $deviceKey)
            ->first();
        $previousStatus = $previous ? $this->effectiveStatus($previous) : 'unknown';
        $previousGateOnline = $this->gateOnline($gate);

        $heartbeat = GateHeartbeat::updateOrCreate(
            ['gate_id' => $gate->id, 'device_type' => $deviceType, 'device_key' => $deviceKey],
            ['status' => $status, 'last_seen_at' => now(), 'details' => $details !== [] ? $details : null],
        );

        if ($deviceType === 'camera') {
            CameraStatusHistory::create([
                'gate_id' => $gate->id,
                'device_key' => $deviceKey,
                'status' => $status,
                'recorded_at' => now(),
            ]);
        }

        Cache::forget('dashboard.summary');

        $this->dispatchStatusEvents($gate, $deviceType, $deviceKey, $previousStatus, $previousGateOnline);

        return $heartbeat;
    }

    public function effectiveStatus(GateHeartbeat $heartbeat): string
    {
        if (!$heartbeat->last_seen_at || $heartbeat->last_seen_at->lt(now()->subSeconds(self::STALE_SECONDS))) {
            return 'offline';
        }

        return $heartbeat->status ?: 'offline';
    }

    public function gateOnline(Gate $gate): bool
    {
        $controller = GateHeartbeat::where('gate_id', $gate->id)
            ->where('device_type', 'controller')
            ->latest('last_seen_at')
            ->first();

        $heartbeat = $controller
            ?? GateHeartbeat::where('gate_id', $gate->id)
                ->where('device_type', '!=', 'terminal')
                ->latest('last_seen_at')
                ->first();

        return $heartbeat !== null && $this->effectiveStatus($heartbeat) === 'online';
    }

    private function dispatchStatusEvents(Gate $gate, string $deviceType, string $deviceKey, string $previousStatus, bool $previousGateOnline): void
    {
        try {
            if ($deviceType === 'camera') {
                $current = GateHeartbeat::where('gate_id', $gate->id)
                    ->where('device_type', 'camera')
                    ->where('device_key', $deviceKey)
                    ->first();
                $status = $current ? $this->effectiveStatus($current) : 'unknown';
                if ($status !== $previousStatus) {
                    $camera = \App\Models\Camera::where('gateway_stream_key', $deviceKey)->first();
                    \App\Events\CameraStatusChanged::dispatch($camera?->id, $gate->id, $deviceKey, $status);
                }
            }

            $online = $this->gateOnline($gate);
            if ($online !== $previousGateOnline) {
                \App\Events\GateStatusChanged::dispatch($gate->id, $gate->name, $online, (bool) $gate->maintenance_mode);
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }

    public function forGate(Gate $gate)
    {
        return GateHeartbeat::where('gate_id', $gate->id)
            ->orderBy('device_type')
            ->orderBy('device_key')
            ->get()
            ->map(fn (GateHeartbeat $h) => [
                'id' => $h->id,
                'deviceType' => $h->device_type,
                'deviceKey' => $h->device_key,
                'status' => $this->effectiveStatus($h),
                'reportedStatus' => $h->status,
                'lastSeenAt' => $h->last_seen_at?->toJSON(),
                'details' => $h->details,
            ]);
    }
}
