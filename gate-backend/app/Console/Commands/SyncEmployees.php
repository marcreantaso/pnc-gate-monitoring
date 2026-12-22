<?php

namespace App\Console\Commands;

use App\Enums\SecurityEventType;
use App\Models\FaceProfile;
use App\Models\Presence;
use App\Models\User;
use App\Services\EnrollmentImageValidator;
use App\Services\FaceMatchService;
use App\Services\SecurityLogService;
use App\Services\SettingsService;
use App\Services\VisionClientService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;

class SyncEmployees extends Command
{
    protected $signature = 'employees:sync
        {csv : Path or http(s) URL of the employees CSV (employee_id, name, image_path)}
        {images : Root folder that contains employee_pics/ (or the employee folders)}
        {--create-missing : Create users that do not exist}
        {--dry-run : Report what would be enrolled without saving}';

    protected $description = 'Enroll employees from a CSV and a folder of photos via the vision service';

    private const EXTENSIONS = ['jpg', 'jpeg', 'png'];

    public function handle(SettingsService $settings, SecurityLogService $audit, VisionClientService $vision, EnrollmentImageValidator $images): int
    {
        $rows = $this->readCsv((string) $this->argument('csv'));
        if ($rows === null) {
            return self::FAILURE;
        }
        $root = rtrim((string) $this->argument('images'), '/');

        $employees = [];
        foreach ($rows as $row) {
            $id = trim((string) ($row['employee_id'] ?? ''));
            if ($id !== '') {
                $employees[$id] = trim((string) ($row['name'] ?? $employees[$id] ?? ''));
            }
        }

        $threshold = (float) $settings->get('face_cosine_threshold');
        $enrolled = $skipped = 0;
        $report = [];

        foreach ($employees as $employeeId => $name) {
            [$folder, $fuzzy] = $this->findFolder($root, $employeeId);
            if ($folder === null) {
                $report[] = [$employeeId, $name, 'skipped', 'no folder with photos'];
                $skipped++;
                continue;
            }
            if ($fuzzy) {
                $report[] = [$employeeId, $name, 'note', "folder '".basename($folder)."' differs from the ID; used after O/0 normalization"];
            }

            [$embeddings, $ignored] = $this->embedFolder($folder, $vision, $images);
            if ($embeddings === []) {
                $report[] = [$employeeId, $name, 'skipped', 'no usable face photo'.($ignored ? '; ignored: '.implode(', ', $ignored) : '')];
                $skipped++;
                continue;
            }

            $centroid = $this->normalize($this->mean($embeddings));
            $user = User::where('display_id', $employeeId)->first();
            if ($user === null && !$this->option('create-missing')) {
                $report[] = [$employeeId, $name, 'skipped', 'user does not exist (use --create-missing)'];
                $skipped++;
                continue;
            }

            $duplicate = $this->duplicateOf($centroid, $user?->id ?? 0, $threshold);
            if ($duplicate !== null) {
                $report[] = [$employeeId, $name, 'skipped', "face already enrolled for {$duplicate->user?->display_id}"];
                $skipped++;
                continue;
            }

            if ($this->option('dry-run')) {
                $report[] = [$employeeId, $name, 'would enroll', count($embeddings).' photo(s)'];
                $enrolled++;
                continue;
            }

            $user ??= $this->createUser($employeeId, $name);
            FaceProfile::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'embedding' => $centroid,
                    'samples_count' => count($embeddings),
                    'consented_at' => now(),
                    'model' => config('gate.face.model'),
                    'model_version' => config('gate.face.model_version'),
                ],
            );
            $note = count($embeddings).' photo(s)';
            if ($ignored) {
                $note .= '; ignored: '.implode(', ', $ignored);
            }
            $report[] = [$employeeId, $name, 'enrolled', $note];
            $enrolled++;
        }

        if (!$this->option('dry-run')) {
            $audit->record(SecurityEventType::FaceProfilesImported, null, null, [
                'enrolled' => $enrolled,
                'skipped' => $skipped,
                'source' => 'employees:sync',
            ]);
            $vision->reloadGallery();
        }

        $this->table(['Employee', 'Name', 'Result', 'Details'], $report);
        $this->info("Enrolled {$enrolled}, skipped {$skipped}.");

        return self::SUCCESS;
    }

    /** @return array<int, array<string, string>>|null */
    private function readCsv(string $source): ?array
    {
        $content = str_starts_with($source, 'http')
            ? Http::timeout(20)->get($source)->body()
            : (@file_get_contents($source) ?: '');
        if ($content === '') {
            $this->error("Could not read CSV: {$source}");

            return null;
        }
        $lines = preg_split('/\r\n|\n|\r/', trim($content));
        $header = str_getcsv((string) array_shift($lines));
        $rows = [];
        foreach ($lines as $line) {
            if (trim($line) === '') {
                continue;
            }
            $values = str_getcsv($line);
            $row = [];
            foreach ($header as $i => $key) {
                $row[trim($key)] = $values[$i] ?? '';
            }
            $rows[] = $row;
        }

        return $rows;
    }

    /** @return array{0: ?string, 1: bool} */
    private function findFolder(string $root, string $employeeId): array
    {
        foreach ([$root.'/'.$employeeId, $root.'/employee_pics/'.$employeeId] as $path) {
            if (is_dir($path)) {
                return [$path, false];
            }
        }
        $normalized = strtoupper(str_replace('0', 'O', $employeeId));
        foreach ([$root, $root.'/employee_pics'] as $parent) {
            foreach (glob($parent.'/*', GLOB_ONLYDIR) ?: [] as $dir) {
                if (strtoupper(str_replace('0', 'O', basename($dir))) === $normalized) {
                    return [$dir, true];
                }
            }
        }

        return [null, false];
    }

    /** @return array{0: array<int, array<int, float>>, 1: array<int, string>} */
    private function embedFolder(string $folder, VisionClientService $vision, EnrollmentImageValidator $images): array
    {
        $embeddings = [];
        $ignored = [];
        foreach (glob($folder.'/*') ?: [] as $file) {
            if (!is_file($file)) {
                continue;
            }
            $extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
            if (!in_array($extension, self::EXTENSIONS, true)) {
                $ignored[] = basename($file);
                continue;
            }
            $bytes = @file_get_contents($file);
            if ($bytes === false) {
                $ignored[] = basename($file).' (unreadable)';
                continue;
            }
            // Signature decides, not the extension: HEIF bytes renamed to
            // .jpg (or PNG bytes with a .jpg name) never reach the matcher.
            $rejection = $images->rejectionReason($bytes, $extension);
            if ($rejection !== null) {
                $ignored[] = basename($file)." (signature: {$rejection})";
                continue;
            }
            $embedded = $vision->embedJpeg($bytes);
            if (!$embedded['ok'] || $embedded['embedding'] === null) {
                $ignored[] = basename($file).' ('.$embedded['reason'].')';
                continue;
            }
            $embeddings[] = $this->normalize($embedded['embedding']);
        }

        return [$embeddings, $ignored];
    }

    /** @param array<int, array<int, float>> $vectors @return array<int, float> */
    private function mean(array $vectors): array
    {
        $sum = array_fill(0, count($vectors[0]), 0.0);
        foreach ($vectors as $vector) {
            foreach ($vector as $i => $value) {
                $sum[$i] += $value;
            }
        }

        return array_map(fn ($v) => $v / count($vectors), $sum);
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

    private function createUser(string $employeeId, string $name): User
    {
        $user = User::create([
            'display_id' => $employeeId,
            'full_name' => $name !== '' ? $name : $employeeId,
            'email' => strtolower($employeeId).'@pnc.edu.ph',
            'password' => bcrypt(str()->random(24)),
            'role' => null,
            'department' => 'General',
            'status' => 'active',
        ]);
        Presence::create(['user_id' => $user->id, 'is_inside' => false]);

        return $user;
    }
}
