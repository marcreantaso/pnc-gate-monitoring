<?php

namespace App\Console\Commands;

use App\Services\EnrollmentImageValidator;
use Illuminate\Console\Command;

class AuditEnrollmentPhotos extends Command
{
    protected $signature = 'faces:audit-photos {folder : Root folder to scan recursively for enrollment photo problems}';

    protected $description = 'Report-only audit of enrollment photos: signature mismatches, HEIF disguised as JPEG, duplicates, suspicious filenames. Never modifies files';

    /** @var array<int, string> */
    private const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'jog', 'heic', 'heif'];

    public function handle(EnrollmentImageValidator $images): int
    {
        $root = rtrim((string) $this->argument('folder'), '/');
        if (!is_dir($root)) {
            $this->error("Not a directory: {$root}");

            return self::FAILURE;
        }

        $files = [];
        $hashes = [];
        $iterator = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($root, \FilesystemIterator::SKIP_DOTS));
        foreach ($iterator as $file) {
            if (!$file->isFile()) {
                continue;
            }
            $path = $file->getPathname();
            $relative = str_starts_with($path, $root.'/') ? substr($path, strlen($root) + 1) : $path;
            $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            $bytes = @file_get_contents($path);

            $issues = [];
            if ($bytes === false || $bytes === '') {
                $issues[] = 'unreadable or empty file';
                $detected = 'unknown';
            } else {
                $detected = $images->detect($bytes) ?? 'unknown';
                $rejection = $images->rejectionReason($bytes, $extension);
                if ($rejection !== null) {
                    $issues[] = $rejection;
                }
                if (in_array($extension, self::IMAGE_EXTENSIONS, true) === false && $detected !== 'unknown') {
                    $issues[] = "image content in file without a standard image extension (.{$extension})";
                }
                if ($extension === 'jog') {
                    $issues[] = 'suspicious extension .jog (likely a typo for .jpg)';
                }
                if ($extension === '' && preg_match('/(jpg|jpeg|png|heic|heif)$/i', basename($path))) {
                    $issues[] = 'suspicious filename: image suffix without a dot separator';
                }
                $hashes[sha1($bytes)][] = $relative;
            }

            $files[] = ['path' => $relative, 'detected' => $detected, 'issues' => $issues];
        }

        $duplicates = array_filter($hashes, fn ($group) => count($group) > 1);
        foreach ($files as &$row) {
            // Duplicate-content flag needs every file sharing the same bytes.
            foreach ($duplicates as $group) {
                if (in_array($row['path'], $group, true)) {
                    $others = array_values(array_filter($group, fn ($p) => $p !== $row['path']));
                    $row['issues'][] = 'duplicate content of '.implode(', ', $others);
                }
            }
        }
        unset($row);

        $problems = array_values(array_filter($files, fn ($row) => $row['issues'] !== []));
        foreach ($problems as $row) {
            $this->table(
                ['File', 'Detected', 'Issue'],
                [[$row['path'], $row['detected'], implode('; ', $row['issues'])]],
            );
        }

        $this->info('Scanned '.count($files)." file(s); ".count($problems).' problem(s) found. Report only: no files were changed.');

        return self::SUCCESS;
    }
}
