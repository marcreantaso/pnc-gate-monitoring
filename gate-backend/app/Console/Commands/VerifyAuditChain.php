<?php

namespace App\Console\Commands;

use App\Services\AlertService;
use App\Services\SecurityLogService;
use Illuminate\Console\Command;
use RuntimeException;

class VerifyAuditChain extends Command
{
    protected $signature = 'audit:verify-scheduled';

    protected $description = 'Verify the security_logs hash chain and raise a critical alert if it is broken';

    public function handle(SecurityLogService $audit, AlertService $alerts): int
    {
        try {
            $result = $audit->verifyChain();
        } catch (RuntimeException $e) {
            $alerts->raise('audit_chain_broken', 'critical', null, null, 'Security log chain verification failed: '.$e->getMessage());
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info("Security log chain OK: {$result['count']} rows.");

        return self::SUCCESS;
    }
}
