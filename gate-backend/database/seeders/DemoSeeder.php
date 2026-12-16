<?php

namespace Database\Seeders;

use App\Models\Camera;
use App\Models\Gate;
use App\Services\HeartbeatService;
use Illuminate\Database\Seeder;

/**
 * DEMO DATA ONLY — never seed in production.
 *
 * Creates the base demo users/gates (via GateSystemSeeder) plus one demo
 * camera and simulated heartbeats. Demo credentials are the well-known
 * seeded passwords in GateSystemSeeder; change or remove before any
 * non-local use.
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->environment('production')) {
            $this->command->warn('DemoSeeder refused in production.');

            return;
        }

        if (Gate::count() === 0) {
            $this->call(GateSystemSeeder::class);
        }

        $gate = Gate::orderBy('id')->first();
        $camera = Camera::firstOrCreate(
            ['gateway_stream_key' => 'demo-main-gate-cam1'],
            [
                'gate_id' => $gate?->id,
                'name' => 'Demo Main Gate Cam 1',
                'rtsp_url_encrypted' => 'rtsp://demo:demo@192.0.2.10:554/stream',
                'line_config' => ['x1' => 0.0, 'y1' => 0.5, 'x2' => 1.0, 'y2' => 0.5],
                'enabled' => true,
            ],
        );

        if ($gate) {
            app(HeartbeatService::class)->record(
                $gate, 'camera', $camera->gateway_stream_key, 'online', ['simulated' => true],
            );
        }

        $this->command->warn('Demo data seeded (demo only — not for production).');
    }
}
