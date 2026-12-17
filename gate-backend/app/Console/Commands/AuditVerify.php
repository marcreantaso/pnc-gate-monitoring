<?php

namespace App\Console\Commands;

use App\Services\SecurityLogService;
use Illuminate\Console\Command;
use RuntimeException;

class AuditVerify extends Command
{
    protected $signature = 'audit:verify';

    protected $description = 'Verify the security_logs hash chain';

    public function handle(SecurityLogService $audit): int
    {
        try {
            $result = $audit->verifyChain();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info("Security log chain OK: {$result['count']} rows, last_hash {$result['last_hash']}");

        return self::SUCCESS;
    }
}
