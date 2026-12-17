<?php

namespace App\Console\Commands;

use App\Models\Camera;
use App\Models\Gate;
use App\Models\Presence;
use Database\Factories\UserFactory;
use Illuminate\Console\Command;

/**
 * DEMO DATA ONLY. Creates example students/camera so the UI can be
 * explored locally. Refuses to run in production. Never run by the
 * default seeder; purge with data:purge-prototype (Phase 4) afterwards.
 */
class DemoSeedCommand extends Command
{
    protected $signature = 'demo:seed';

    protected $description = 'Seed clearly-marked DEMO students/camera (refuses in production)';

    public function handle(): int
    {
        if (app()->environment('production')) {
            $this->error('demo:seed refused in production.');

            return self::FAILURE;
        }

        $students = UserFactory::new()->count(3)->create();
        foreach ($students as $student) {
            Presence::firstOrCreate(['user_id' => $student->id], ['is_inside' => false]);
        }

        Camera::firstOrCreate(
            ['gateway_stream_key' => 'demo-main-gate-cam1'],
            [
                'gate_id' => Gate::where('name', 'Main Gate')->value('id'),
                'name' => 'DEMO Main Gate Cam 1',
                'rtsp_url_encrypted' => 'rtsp://demo:demo@192.0.2.10:554/stream',
                'line_config' => ['x1' => 0.0, 'y1' => 0.5, 'x2' => 1.0, 'y2' => 0.5],
                'enabled' => true,
            ],
        );

        $this->warn('DEMO data seeded ('.$students->count().' demo students + demo camera). Delete before production use.');

        return self::SUCCESS;
    }
}
