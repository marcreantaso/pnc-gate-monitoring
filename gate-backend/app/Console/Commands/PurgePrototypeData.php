<?php

namespace App\Console\Commands;

use App\Models\Camera;
use App\Models\CameraEvent;
use App\Models\Credential;
use App\Models\FaceProfile;
use App\Models\Gate;
use App\Models\IdempotencyKey;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PurgePrototypeData extends Command
{
    protected $signature = 'data:purge-prototype {--force}';

    protected $description = 'List (dry-run) or delete prototype/smoke rows. Deletes only with --force; security_logs and reference data are never touched.';

    public function handle(): int
    {
        $force = (bool) $this->option('force');

        if ($force && app()->environment('production')) {
            $this->error('Refusing to purge in production. Run against a verified backup with explicit approval.');

            return self::FAILURE;
        }

        $plan = $this->plan();

        $this->table(
            ['Table', 'Rows'],
            collect($plan['counts'])->map(fn ($count, $table) => [$table, $count])->values()->all(),
        );
        $this->line('Reference data kept: gates (lowest id per name), settings, roles, env-seeded admin, security_logs (audit chain).');
        $this->line('Prototype users: '.$plan['userIds']->implode(', '));
        $this->line('Duplicate gates to remove: '.$plan['gateIds']->implode(', '));
        $this->line('Prototype cameras: '.$plan['cameraIds']->implode(', '));

        if (!$force) {
            $this->warn('Dry run only — nothing deleted. Re-run with --force after confirming a mysqldump backup exists.');

            return self::SUCCESS;
        }

        $deleted = DB::transaction(function () use ($plan) {
            $counts = [];

            $counts['camera_events'] = CameraEvent::whereIn('id', $plan['eventIds'])->count();
            CameraEvent::whereIn('id', $plan['eventIds'])->get()
                ->each(fn ($event) => $event->snapshot_path ? Storage::disk('local')->delete($event->snapshot_path) : null);
            CameraEvent::whereIn('id', $plan['eventIds'])->delete();

            $counts['face_profiles'] = FaceProfile::whereIn('user_id', $plan['faceProfileUserIds'])->count();
            FaceProfile::whereIn('user_id', $plan['faceProfileUserIds'])->delete();

            $counts['credentials'] = Credential::whereIn('id', $plan['credentialIds'])->count();
            Credential::whereIn('id', $plan['credentialIds'])->delete();

            $counts['presence'] = Presence::whereIn('user_id', $plan['userIds'])->count();
            Presence::whereIn('user_id', $plan['userIds'])->delete();

            $counts['idempotency_keys'] = IdempotencyKey::whereIn('user_id', $plan['userIds'])->count();
            IdempotencyKey::whereIn('user_id', $plan['userIds'])->delete();

            $counts['access_logs'] = DB::table('access_logs')->whereIn('user_id', $plan['userIds'])->count();
            DB::table('access_logs')->whereIn('user_id', $plan['userIds'])->delete();

            DB::table('alerts')->where('subject_type', User::class)->whereIn('subject_id', $plan['userIds'])->delete();
            $counts['alerts'] = DB::table('alerts')->whereIn('id', $plan['alertIds'])->count();
            DB::table('alerts')->whereIn('id', $plan['alertIds'])->delete();

            $counts['cameras'] = Camera::whereIn('id', $plan['cameraIds'])->count();
            Camera::whereIn('id', $plan['cameraIds'])->delete();

            $counts['gates'] = Gate::whereIn('id', $plan['gateIds'])->count();
            Gate::whereIn('id', $plan['gateIds'])->delete();

            $counts['users'] = User::whereIn('id', $plan['userIds'])->count();
            User::whereIn('id', $plan['userIds'])->delete();

            return $counts;
        });

        $this->table(['Table', 'Deleted'], collect($deleted)->map(fn ($c, $t) => [$t, $c])->values()->all());
        $this->info('Prototype data purged. security_logs and reference data untouched.');

        return self::SUCCESS;
    }

    private function plan(): array
    {
        $userIds = User::query()
            ->where(fn ($q) => $q
                ->where('email', 'like', '%@example.com')
                ->orWhere('display_id', 'like', '2026-90%')
                ->orWhereIn('display_id', ['ADMIN002', 'GRD001']))
            ->pluck('id');

        $keepGateIds = Gate::query()->selectRaw('MIN(id) AS id')->groupBy('name')->pluck('id');
        $gateIds = Gate::whereNotIn('id', $keepGateIds)->pluck('id');

        $cameraIds = Camera::query()
            ->where(fn ($q) => $q
                ->where('gateway_stream_key', 'like', 'demo-%')
                ->orWhere('gateway_stream_key', 'main-gate-cam1')
                ->orWhere('name', 'like', 'Demo %')
                ->orWhere('name', 'like', 'DEMO %'))
            ->pluck('id');

        $eventIds = CameraEvent::query()
            ->where(fn ($q) => $q
                ->whereIn('camera_id', $cameraIds)
                ->orWhere('track_id', 't1')
                ->orWhereRaw("JSON_EXTRACT(metadata, '$.source') = '\"smoke\"'"))
            ->pluck('id');

        $credentialIds = Credential::query()
            ->whereIn('user_id', $userIds)
            ->orWhereIn('value', ['RFID-ADMIN001', 'RFID-GRD001', 'PNC-QR-2302510'])
            ->pluck('id');

        $faceProfileUserIds = FaceProfile::query()
            ->whereIn('user_id', $userIds)
            ->orWhere('user_id', User::where('display_id', '2302510')->value('id'))
            ->pluck('user_id')
            ->unique()
            ->values();

        $alertIds = DB::table('alerts')
            ->where(function ($q) {
                $q->where('type', 'emergency_release')
                    ->orWhere('message', 'like', '%smoke%')
                    ->orWhere('message', 'like', '%test%');
            })
            ->orWhere(function ($q) use ($userIds) {
                $q->whereIn('type', ['invalid_credential', 'face_failure', 'liveness_failure', 'repeated_failures', 'camera_offline', 'heartbeat_missed'])
                    ->where('created_at', '>=', '2026-12-16 00:00:00');
            })
            ->pluck('id');

        $counts = [
            'camera_events' => $eventIds->count(),
            'face_profiles' => $faceProfileUserIds->count(),
            'credentials' => $credentialIds->count(),
            'presence' => Presence::whereIn('user_id', $userIds)->count(),
            'idempotency_keys' => IdempotencyKey::whereIn('user_id', $userIds)->count(),
            'access_logs' => DB::table('access_logs')->whereIn('user_id', $userIds)->count(),
            'alerts' => $alertIds->count(),
            'cameras' => $cameraIds->count(),
            'gates (duplicates)' => $gateIds->count(),
            'users' => $userIds->count(),
        ];

        return [
            'counts' => $counts,
            'userIds' => $userIds,
            'gateIds' => $gateIds,
            'cameraIds' => $cameraIds,
            'eventIds' => $eventIds,
            'credentialIds' => $credentialIds,
            'faceProfileUserIds' => $faceProfileUserIds,
            'alertIds' => $alertIds,
        ];
    }
}
