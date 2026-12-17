<?php

namespace App\Console\Commands;

use App\Services\SettingsService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class BackupDatabase extends Command
{
    protected $signature = 'backup:database';

    protected $description = 'Dump the configured MySQL database to BACKUP_PATH and prune old dumps';

    public function handle(SettingsService $settings): int
    {
        $connection = config('database.default');
        $config = config("database.connections.{$connection}");
        if (($config['driver'] ?? '') !== 'mysql') {
            $this->error("backup:database supports MySQL only (current driver: ".($config['driver'] ?? 'none').').');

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
