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
        return Cache::remember('dashboard.summary', 5, function () {
            [$dayStart, $dayEnd] = $this->manilaDayRange(now('Asia/Manila'));
            $inDay = fn ($q) => $q->whereBetween('scanned_at', [$dayStart, $dayEnd]);
            $granted = fn ($q) => $q->where('decision', AccessDecision::Granted->value);

            $cameraRows = GateHeartbeat::where('device_type', 'camera')->get();
            $cameraOnline = $cameraRows->filter(fn ($h) => $this->heartbeats->effectiveStatus($h) === 'online')->count();

            return [
                'insideCount' => Presence::where('is_inside', true)->count(),
                'entriesToday' => AccessLog::query()->whereBetween('scanned_at', [$dayStart, $dayEnd])->where('direction', GateDirection::In->value)->where($granted)->count(),
                'exitsToday' => AccessLog::query()->whereBetween('scanned_at', [$dayStart, $dayEnd])->where('direction', GateDirection::Out->value)->where($granted)->count(),
                'failedToday' => AccessLog::query()->whereBetween('scanned_at', [$dayStart, $dayEnd])->where('decision', AccessDecision::Denied->value)->count(),
                'activeGates' => Gate::all()->filter(fn ($g) => $this->heartbeats->gateOnline($g))->count(),
                'totalGates' => Gate::count(),
                'cameraAvailability' => [
                    'online' => $cameraOnline,
                    'total' => $cameraRows->count(),
                    'percent' => $cameraRows->count() > 0 ? round($cameraOnline / $cameraRows->count() * 100, 1) : 0,
                ],
                'openAlerts' => Alert::where('status', 'open')->count(),
                'entriesPerHour' => $this->hourlyFlow(now('Asia/Manila')),
                'recentTransactions' => AccessLog::with(['user', 'gate'])->latest('scanned_at')->limit(10)->get()
                    ->map(fn ($l) => [
                        'id' => $l->id,
                        'personName' => $l->user?->full_name ?? 'Unknown',
                        'displayId' => $l->user?->display_id ?? 'Unknown',
                        'gateName' => $l->gate?->name ?? 'Unknown',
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
                ->get(['direction', 'decision', 'scanned_at']);

            $buckets = [];
            foreach ($labels as $label => $rangePair) {
                $buckets[$label] = ['label' => $label, 'entries' => 0, 'exits' => 0, 'granted' => 0, 'denied' => 0];
            }
            foreach ($rows as $row) {
                $local = $row->scanned_at->copy()->setTimezone('Asia/Manila');
                $label = $unit === 'hour'
                    ? $local->format('H:00')
                    : $local->format('Y-m-d');
                if (!isset($buckets[$label])) {
                    continue;
                }
                if ($row->direction === GateDirection::In->value && $row->decision === AccessDecision::Granted->value) {
                    $buckets[$label]['entries']++;
                }
                if ($row->direction === GateDirection::Out->value && $row->decision === AccessDecision::Granted->value) {
                    $buckets[$label]['exits']++;
                }
                if ($row->decision === AccessDecision::Granted->value) {
                    $buckets[$label]['granted']++;
                } else {
                    $buckets[$label]['denied']++;
                }
            }

            return ['range' => $range, 'buckets' => array_values($buckets)];
        });
    }

    public function populationReport(string $range, ?string $date): array
    {
        $access = $this->accessReport($range, $date);
        [$labels, $from, $to, $unit] = $this->buckets($range, $date);
        $current = Presence::where('is_inside', true)->count();

        $latestPerLabel = [];
        \App\Models\PresenceSnapshot::query()
            ->whereBetween('recorded_at', [$from, $to])
            ->orderBy('recorded_at')
            ->get()
            ->each(function ($snapshot) use (&$latestPerLabel, $unit) {
                $local = $snapshot->recorded_at->copy()->setTimezone('Asia/Manila');
                $latestPerLabel[$unit === 'hour' ? $local->format('H:00') : $local->format('Y-m-d')] = $snapshot->inside_count;
            });

        $accessByLabel = collect($access['buckets'])->keyBy('label');
        $buckets = [];
        foreach (array_keys($labels) as $label) {
            $buckets[] = [
                'label' => $label,
                'inside' => $latestPerLabel[$label] ?? null,
                'entries' => $accessByLabel[$label]['entries'] ?? 0,
                'exits' => $accessByLabel[$label]['exits'] ?? 0,
            ];
        }

        return [
            'range' => $range,
            'currentInside' => $current,
            'source' => 'presence_snapshots',
            'buckets' => $buckets,
        ];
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
        [$from, $to] = $this->manilaDayRange($day);
        $rows = AccessLog::query()
            ->whereBetween('scanned_at', [$from, $to])
            ->where('decision', AccessDecision::Granted->value)
            ->get(['direction', 'scanned_at']);
        foreach ($rows as $r) {
            $hour = (int) $r->scanned_at->copy()->setTimezone('Asia/Manila')->format('H');
            if ($r->direction === GateDirection::In->value) {
                $counts[$hour]['entries']++;
            } else {
                $counts[$hour]['exits']++;
            }
        }

        return array_values($counts);
    }

    private function manilaDayRange(CarbonInterface $anchor): array
    {
        $local = $anchor->copy()->setTimezone('Asia/Manila');

        return [
            $local->copy()->startOfDay()->setTimezone('UTC'),
            $local->copy()->endOfDay()->setTimezone('UTC'),
        ];
    }

    private function buckets(string $range, ?string $date): array
    {
        $anchor = $date ? Carbon::parse($date.' 00:00:00', 'Asia/Manila') : now('Asia/Manila');
        if ($range === 'weekly') {
            $labels = [];
            for ($i = 6; $i >= 0; $i--) {
                $d = $anchor->copy()->subDays($i);
                $labels[$d->format('Y-m-d')] = [$d->copy()->startOfDay(), $d->copy()->endOfDay()];
            }

            return [$labels, $this->manilaDayRange($anchor->copy()->subDays(6))[0], $this->manilaDayRange($anchor)[1], 'day'];
        }
        if ($range === 'monthly') {
            $labels = [];
            for ($i = 29; $i >= 0; $i--) {
                $d = $anchor->copy()->subDays($i);
                $labels[$d->format('Y-m-d')] = [$d->copy()->startOfDay(), $d->copy()->endOfDay()];
            }

            return [$labels, $this->manilaDayRange($anchor->copy()->subDays(29))[0], $this->manilaDayRange($anchor)[1], 'day'];
        }
        $labels = [];
        for ($h = 0; $h < 24; $h++) {
            $labels[sprintf('%02d:00', $h)] = [$anchor->copy()->setTime($h, 0), $anchor->copy()->setTime($h, 59)];
        }

        return [$labels, $this->manilaDayRange($anchor)[0], $this->manilaDayRange($anchor)[1], 'hour'];
    }
}
