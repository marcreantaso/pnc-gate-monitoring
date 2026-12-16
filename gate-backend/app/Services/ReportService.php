<?php

namespace App\Services;

use App\Enums\AccessDecision;
use App\Enums\GateDirection;
use App\Models\AccessLog;
use App\Models\Alert;
use App\Models\CameraStatusHistory;
use App\Models\Gate;
use App\Models\GateHeartbeat;
use App\Models\Presence;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class ReportService
{
    public function __construct(private readonly HeartbeatService $heartbeats) {}

    public function dashboardSummary(): array
    {
        return Cache::remember('dashboard.summary.'.now()->format('YmdHi'), 60, function () {
            $today = today();
            $granted = fn ($q) => $q->where('decision', AccessDecision::Granted->value);

            $cameraRows = GateHeartbeat::where('device_type', 'camera')->get();
            $cameraOnline = $cameraRows->filter(fn ($h) => $this->heartbeats->effectiveStatus($h) === 'online')->count();

            return [
                'insideCount' => Presence::where('is_inside', true)->count(),
                'entriesToday' => AccessLog::whereDate('scanned_at', $today)->where('direction', GateDirection::In->value)->where($granted)->count(),
                'exitsToday' => AccessLog::whereDate('scanned_at', $today)->where('direction', GateDirection::Out->value)->where($granted)->count(),
                'failedToday' => AccessLog::whereDate('scanned_at', $today)->where('decision', AccessDecision::Denied->value)->count(),
                'activeGates' => Gate::where('online', true)->count(),
                'totalGates' => Gate::count(),
                'cameraAvailability' => [
                    'online' => $cameraOnline,
                    'total' => $cameraRows->count(),
                    'percent' => $cameraRows->count() > 0 ? round($cameraOnline / $cameraRows->count() * 100, 1) : 0,
                ],
                'openAlerts' => Alert::where('status', 'open')->count(),
                'entriesPerHour' => $this->hourlyFlow($today),
                'recentTransactions' => AccessLog::with(['user', 'gate'])->latest('scanned_at')->limit(10)->get()
                    ->map(fn ($l) => [
                        'id' => $l->id,
                        'personName' => $l->user?->full_name ?? 'Unknown',
                        'displayId' => $l->user?->display_id ?? '-',
                        'gateName' => $l->gate?->name ?? '-',
                        'direction' => $l->direction->value,
                        'decision' => $l->decision->value,
                        'reason' => $l->reason,
                        'scannedAt' => $l->scanned_at?->toJSON(),
                    ])->all(),
            ];
        });
    }

    public function accessReport(string $range, ?string $date): array
    {
        $key = "reports.access.{$range}.".($date ?? 'today');

        return Cache::remember($key, 120, function () use ($range, $date) {
            [$labels, $from, $to, $unit] = $this->buckets($range, $date);
            $rows = AccessLog::query()
                ->whereBetween('scanned_at', [$from, $to])
                ->selectRaw('direction, decision, COUNT(*) as c, '.($unit === 'hour' ? "HOUR(scanned_at) as b" : 'DATE(scanned_at) as b'))
                ->groupByRaw($unit === 'hour' ? 'b, direction, decision' : 'b, direction, decision')
                ->get();

            $buckets = [];
            foreach ($labels as $label => $rangePair) {
                $buckets[$label] = ['label' => $label, 'entries' => 0, 'exits' => 0, 'granted' => 0, 'denied' => 0];
            }
            foreach ($rows as $row) {
                $label = $unit === 'hour'
                    ? sprintf('%02d:00', (int) $row->b)
                    : Carbon::parse($row->b)->format('Y-m-d');
                if (!isset($buckets[$label])) {
                    continue;
                }
                if ($row->direction === GateDirection::In->value && $row->decision === AccessDecision::Granted->value) {
                    $buckets[$label]['entries'] += (int) $row->c;
                }
                if ($row->direction === GateDirection::Out->value && $row->decision === AccessDecision::Granted->value) {
                    $buckets[$label]['exits'] += (int) $row->c;
                }
                if ($row->decision === AccessDecision::Granted->value) {
                    $buckets[$label]['granted'] += (int) $row->c;
                } else {
                    $buckets[$label]['denied'] += (int) $row->c;
                }
            }

            return ['range' => $range, 'buckets' => array_values($buckets)];
        });
    }

    public function populationReport(string $range, ?string $date): array
    {
        $access = $this->accessReport($range, $date);
        $current = Presence::where('is_inside', true)->count();
        $netTotal = collect($access['buckets'])->sum(fn ($b) => $b['entries'] - $b['exits']);
        $running = $current - $netTotal;

        $buckets = collect($access['buckets'])->map(function ($b) use (&$running) {
            $running += $b['entries'] - $b['exits'];

            return ['label' => $b['label'], 'inside' => max(0, $running), 'entries' => $b['entries'], 'exits' => $b['exits']];
        })->all();

        return ['range' => $range, 'currentInside' => $current, 'buckets' => $buckets];
    }

    public function gateUtilization(): array
    {
        return Cache::remember('reports.gates', 120, function () {
            $totals = AccessLog::query()->selectRaw('gate_id, decision, COUNT(*) as c')->groupBy('gate_id', 'decision')->get()
                ->groupBy('gate_id');

            return Gate::orderBy('id')->get()->map(function ($gate) use ($totals) {
                $rows = $totals->get($gate->id, collect());
                $granted = (int) ($rows->firstWhere('decision', AccessDecision::Granted->value)?->c ?? 0);
                $denied = (int) ($rows->firstWhere('decision', AccessDecision::Denied->value)?->c ?? 0);
                $total = $granted + $denied;

                return [
                    'gateId' => $gate->id,
                    'gateName' => $gate->name,
                    'total' => $total,
                    'granted' => $granted,
                    'denied' => $denied,
                    'successRate' => $total > 0 ? round($granted / $total * 100, 1) : 0,
                ];
            })->all();
        });
    }

    public function authRates(): array
    {
        return Cache::remember('reports.auth', 120, function () {
            $total = AccessLog::count();
            $granted = AccessLog::where('decision', AccessDecision::Granted->value)->count();

            $byCredential = AccessLog::query()
                ->selectRaw('credential_type, decision, COUNT(*) as c')
                ->groupBy('credential_type', 'decision')
                ->get()
                ->groupBy('credential_type')
                ->map(function ($rows, $type) {
                    $g = (int) ($rows->firstWhere('decision', AccessDecision::Granted->value)?->c ?? 0);
                    $d = (int) ($rows->firstWhere('decision', AccessDecision::Denied->value)?->c ?? 0);

                    return [
                        'credentialType' => $type,
                        'granted' => $g,
                        'denied' => $d,
                        'successRate' => ($g + $d) > 0 ? round($g / ($g + $d) * 100, 1) : 0,
                    ];
                })->values()->all();

            $topReasons = AccessLog::query()
                ->where('decision', AccessDecision::Denied->value)
                ->selectRaw('reason, COUNT(*) as c')
                ->groupBy('reason')
                ->orderByDesc('c')
                ->limit(5)
                ->get()
                ->map(fn ($r) => ['reason' => $r->reason, 'count' => (int) $r->c])
                ->all();

            return [
                'total' => $total,
                'granted' => $granted,
                'denied' => $total - $granted,
                'successRate' => $total > 0 ? round($granted / $total * 100, 1) : 0,
                'byCredential' => $byCredential,
                'topFailureReasons' => $topReasons,
            ];
        });
    }

    public function cameraUptime(): array
    {
        $since = now()->subDays(30);
        $rows = CameraStatusHistory::query()
            ->where('recorded_at', '>=', $since)
            ->selectRaw('device_key, COUNT(*) as samples, SUM(status = ?) as online_samples', ['online'])
            ->groupBy('device_key')
            ->get();

        $current = GateHeartbeat::where('device_type', 'camera')->get()
            ->keyBy('device_key');

        return $rows->map(function ($row) use ($current) {
            $samples = (int) $row->samples;
            $online = (int) ($row->online_samples ?? 0);
            $hb = $current->get($row->device_key);

            return [
                'deviceKey' => $row->device_key,
                'samples' => $samples,
                'uptimePercent' => $samples > 0 ? round($online / $samples * 100, 1) : 0,
                'currentStatus' => $hb ? $this->heartbeats->effectiveStatus($hb) : 'unknown',
            ];
        })->all();
    }

    private function hourlyFlow(CarbonInterface $day): array
    {
        $counts = [];
        for ($h = 0; $h < 24; $h++) {
            $counts[$h] = ['hour' => sprintf('%02d:00', $h), 'entries' => 0, 'exits' => 0];
        }
        $rows = AccessLog::query()
            ->whereDate('scanned_at', $day)
            ->where('decision', AccessDecision::Granted->value)
            ->selectRaw('HOUR(scanned_at) as h, direction, COUNT(*) as c')
            ->groupByRaw('h, direction')
            ->get();
        foreach ($rows as $r) {
            if ($r->direction === GateDirection::In->value) {
                $counts[(int) $r->h]['entries'] = (int) $r->c;
            } else {
                $counts[(int) $r->h]['exits'] = (int) $r->c;
            }
        }

        return array_values($counts);
    }

    private function buckets(string $range, ?string $date): array
    {
        $anchor = $date ? Carbon::parse($date) : today();
        if ($range === 'weekly') {
            $labels = [];
            for ($i = 6; $i >= 0; $i--) {
                $d = $anchor->copy()->subDays($i);
                $labels[$d->format('Y-m-d')] = [$d->copy()->startOfDay(), $d->copy()->endOfDay()];
            }

            return [$labels, $anchor->copy()->subDays(6)->startOfDay(), $anchor->copy()->endOfDay(), 'day'];
        }
        if ($range === 'monthly') {
            $labels = [];
            for ($i = 29; $i >= 0; $i--) {
                $d = $anchor->copy()->subDays($i);
                $labels[$d->format('Y-m-d')] = [$d->copy()->startOfDay(), $d->copy()->endOfDay()];
            }

            return [$labels, $anchor->copy()->subDays(29)->startOfDay(), $anchor->copy()->endOfDay(), 'day'];
        }
        $labels = [];
        for ($h = 0; $h < 24; $h++) {
            $labels[sprintf('%02d:00', $h)] = [$anchor->copy()->setTime($h, 0), $anchor->copy()->setTime($h, 59)];
        }

        return [$labels, $anchor->copy()->startOfDay(), $anchor->copy()->endOfDay(), 'hour'];
    }
}
