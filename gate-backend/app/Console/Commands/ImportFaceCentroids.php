<?php

namespace App\Console\Commands;

use App\Enums\SecurityEventType;
use App\Models\FaceProfile;
use App\Models\Presence;
use App\Models\User;
use App\Services\FaceMatchService;
use App\Services\SecurityLogService;
use App\Services\SettingsService;
use App\Services\VisionClientService;
use Illuminate\Console\Command;

class ImportFaceCentroids extends Command
{
    protected $signature = 'faces:import-centroids
        {centroids : Path to centroids.npy (float32, N x D)}
        {labels : Path to labels.json (list with employee_id, name, samples)}
        {--create-missing : Create users that do not exist yet}';

    protected $description = 'Import per-person SFace centroids as face profiles';

    public function handle(SettingsService $settings, SecurityLogService $audit, VisionClientService $vision): int
    {
        try {
            [$shape, $rows] = $this->readNpy((string) $this->argument('centroids'));
        } catch (\RuntimeException $e) {
            $this->error($e->getMessage());
            return self::FAILURE;
        }
        $labels = json_decode((string) file_get_contents((string) $this->argument('labels')), true);
        if (!is_array($labels)) {
            $this->error('labels.json is not a JSON list.');
            return self::FAILURE;
        }

        $threshold = (float) $settings->get('face_cosine_threshold');
        $imported = $skipped = 0;

        foreach (array_values($labels) as $position => $label) {
            $index = (int) ($label['index'] ?? $position);
            $employeeId = trim((string) ($label['employee_id'] ?? ''));
            $name = trim((string) ($label['name'] ?? ''));
            if ($employeeId === '' || $name === '' || !isset($rows[$index])) {
                $this->warn("Row {$position}: missing employee_id/name or centroid; skipped.");
                $skipped++;
                continue;
            }

            $user = User::where('display_id', $employeeId)->first();
            if ($user === null) {
                if (!$this->option('create-missing')) {
                    $this->warn("{$employeeId} ({$name}): no user with this ID; skipped (use --create-missing).");
                    $skipped++;
                    continue;
                }
                $user = User::create([
                    'display_id' => $employeeId,
                    'full_name' => $name,
                    'email' => strtolower($employeeId).'@pnc.edu.ph',
                    'password' => bcrypt(str()->random(24)),
                    'role' => null,
                    'department' => 'General',
                    'status' => 'active',
                ]);
                Presence::create(['user_id' => $user->id, 'is_inside' => false]);
                $this->line("Created user {$employeeId} ({$name}).");
            }

            $embedding = $this->normalize($rows[$index]);
            $duplicate = $this->duplicateOf($embedding, $user->id, $threshold);
            if ($duplicate !== null) {
                $this->warn("{$employeeId}: centroid matches {$duplicate->user?->display_id}; skipped.");
                $skipped++;
                continue;
            }

            FaceProfile::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'embedding' => $embedding,
                    'samples_count' => max(1, (int) ($label['samples'] ?? 1)),
                    'consented_at' => now(),
                    'model' => config('gate.face.model'),
                    'model_version' => config('gate.face.model_version'),
                ],
            );
            $imported++;
        }

        $audit->record(SecurityEventType::FaceProfilesImported, null, null, [
            'imported' => $imported,
            'skipped' => $skipped,
            'shape' => $shape,
        ]);
        $vision->reloadGallery();

        $this->info("Imported {$imported} centroid(s), skipped {$skipped}.");
        return self::SUCCESS;
    }

    /**
     * Minimal NPY reader for C-order float32 arrays.
     *
     * @return array{0: array<int, int>, 1: array<int, array<int, float>>}
     */
    private function readNpy(string $path): array
    {
        $raw = @file_get_contents($path);
        if ($raw === false || substr($raw, 0, 6) !== "\x93NUMPY") {
            throw new \RuntimeException("Not a .npy file: {$path}");
        }
        $major = ord($raw[6]);
        if ($major === 1) {
            $headerLen = unpack('v', substr($raw, 8, 2))[1];
            $offset = 10;
        } else {
            $headerLen = unpack('V', substr($raw, 8, 4))[1];
            $offset = 12;
        }
        $header = substr($raw, $offset, $headerLen);
        $data = substr($raw, $offset + $headerLen);
        if (!preg_match("/'descr':\s*'([^']+)'/", $header, $d) || $d[1] !== '<f4') {
            throw new \RuntimeException('Only little-endian float32 arrays are supported.');
        }
        if (!preg_match("/'shape':\s*\(([^)]*)\)/", $header, $m)) {
            throw new \RuntimeException('Array shape missing from header.');
        }
        $shape = array_values(array_filter(array_map('intval', explode(',', $m[1])), fn ($v) => true));
        $floats = array_values(unpack('g*', $data) ?: []);
        $count = array_product($shape);
        if ($count !== count($floats)) {
            throw new \RuntimeException("Shape {$m[1]} does not match ".count($floats).' values.');
        }
        $dim = $shape[1] ?? count($floats);

        return [$shape, array_chunk($floats, $dim)];
    }

    /** @param array<int, float> $vector @return array<int, float> */
    private function normalize(array $vector): array
    {
        $norm = sqrt(array_sum(array_map(fn ($v) => $v * $v, $vector)));

        return $norm > 0 ? array_map(fn ($v) => $v / $norm, $vector) : $vector;
    }

    private function duplicateOf(array $embedding, int $excludeUserId, float $threshold): ?FaceProfile
    {
        $best = null;
        $bestScore = -1.0;
        foreach (FaceProfile::with('user')->where('user_id', '!=', $excludeUserId)->get() as $other) {
            if (!is_array($other->embedding)) {
                continue;
            }
            $score = FaceMatchService::cosine($other->embedding, $embedding);
            if ($score > $bestScore) {
                $bestScore = $score;
                $best = $other;
            }
        }

        return $bestScore >= $threshold ? $best : null;
    }
}
