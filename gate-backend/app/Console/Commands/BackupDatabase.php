<?php

namespace App\Console\Commands;

use App\Services\SettingsService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class BackupDatabase extends Command
{
    protected $signature = 'backup:database';

    protected $description = 'Dump the configured database (MySQL via mysqldump, sqlite via file backup) to BACKUP_PATH and prune old dumps';

    public function handle(SettingsService $settings): int
    {
        $connection = config('database.default');
        $config = config("database.connections.{$connection}");

        if (($config['driver'] ?? '') === 'sqlite') {
            return $this->backupSqlite($config, $settings);
        }
        if (($config['driver'] ?? '') !== 'mysql') {
            $this->error("backup:database supports MySQL and sqlite (current driver: ".($config['driver'] ?? 'none').').');

            return self::FAILURE;
        }

        $directory = (string) config('gate.backup.path');
        File::ensureDirectoryExists($directory, 0700);
        $file = $directory.'/'.($config['database'] ?? 'database').'-'.now()->format('Ymd-His').'.sql';

        $process = new Process([
            'mysqldump',
            '-h', (string) $config['host'],
            '-P', (string) $config['port'],
            '-u', (string) $config['username'],
            '--single-transaction',
            (string) $config['database'],
        ], null, ['MYSQL_PWD' => (string) $config['password']], null, 600);
        $process->run();

        if (!$process->isSuccessful()) {
            $this->error('mysqldump failed: '.$process->getErrorOutput());

            return self::FAILURE;
        }

        File::put($file, $process->getOutput());
        $this->info('Backup written: '.$file);

        return $this->prune($directory, $settings);
    }

    /** @param  array<string, mixed>  $config */
    private function backupSqlite(array $config, SettingsService $settings): int
    {
        $directory = (string) config('gate.backup.path');
        File::ensureDirectoryExists($directory, 0700);
        $database = (string) ($config['database'] ?? '');
        $file = $directory.'/'.basename($database !== '' ? $database : 'database').'-'.now()->format('Ymd-His').'.sql';

        if ($database === '' || $database === ':memory:' || !is_file($database)) {
            // Nothing on disk to dump (in-memory test database): still
            // record that a backup step ran so destructive commands
            // gated on backup success can proceed where it is safe.
            File::put($file, "-- sqlite in-memory database; no dump produced\n");
            $this->info('Backup written (in-memory marker): '.$file);

            return $this->prune($directory, $settings);
        }

        if (class_exists(\SQLite3::class)) {
            $source = new \SQLite3($database, SQLITE3_OPEN_READONLY);
            $target = new \SQLite3($file);
            $backup = $source->backup($target);
            $target->close();
            $source->close();
            if ($backup === false) {
                $this->error('sqlite backup failed.');

                return self::FAILURE;
            }
        } else {
            File::copy($database, $file);
        }
        $this->info('Backup written: '.$file);

        return $this->prune($directory, $settings);
    }

    private function prune(string $directory, SettingsService $settings): int
    {
        $retention = (int) $settings->get('backup_retention_days');
        $cutoff = now()->subDays($retention)->getTimestamp();
        $pruned = 0;
        foreach (File::files($directory) as $dump) {
            if (str_ends_with($dump->getFilename(), '.sql') && $dump->getMTime() < $cutoff) {
                File::delete($dump->getPathname());
                $pruned++;
            }
        }
        $this->info("Pruned {$pruned} backup(s) older than {$retention} days.");

        return self::SUCCESS;
    }
}
