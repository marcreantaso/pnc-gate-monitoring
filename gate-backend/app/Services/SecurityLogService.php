<?php

namespace App\Services;

use App\Enums\SecurityEventType;
use App\Models\SecurityLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SecurityLogService
{
    public function record(
        SecurityEventType $event,
        ?User $actor = null,
        ?Model $subject = null,
        array $metadata = [],
        ?Request $request = null,
    ): SecurityLog {
        $request ??= request();

        return DB::transaction(function () use ($event, $actor, $subject, $metadata, $request) {
            $prevHash = SecurityLog::query()
                ->orderByDesc('id')
                ->lockForUpdate()
                ->value('row_hash') ?? str_repeat('0', 64);

            $now = now()->startOfSecond();
            $payload = [
                'event_type' => $event->value,
                'actor_id' => $actor?->id,
                'subject_type' => $subject ? $subject->getMorphClass() : null,
                'subject_id' => $subject?->getKey(),
                'ip_address' => $request?->ip(),
                'user_agent' => $request?->userAgent(),
                'metadata' => self::canonical($metadata),
                'prev_hash' => $prevHash,
                'created_at' => $now->toJSON(),
            ];

            return SecurityLog::create([
                ...$payload,
                'created_at' => $now,
                'row_hash' => hash('sha256', $payload['prev_hash'].'|'.json_encode($payload, JSON_UNESCAPED_SLASHES)),
            ]);
        });
    }

    public function verifyChain(): array
    {
        $prevHash = str_repeat('0', 64);
        $count = 0;

        SecurityLog::query()->orderBy('id')->chunkById(200, function ($rows) use (&$prevHash, &$count) {
            foreach ($rows as $row) {
                $payload = [
                    'event_type' => $row->event_type->value,
                    'actor_id' => $row->actor_id,
                    'subject_type' => $row->subject_type,
                    'subject_id' => $row->subject_id,
                    'ip_address' => $row->ip_address,
                    'user_agent' => $row->user_agent,
                    'metadata' => self::canonical($row->metadata ?? []),
                    'prev_hash' => $row->prev_hash,
                    'created_at' => $row->created_at->toJSON(),
                ];
                $expected = hash('sha256', $row->prev_hash.'|'.json_encode($payload, JSON_UNESCAPED_SLASHES));
                if (!hash_equals($prevHash, $row->prev_hash) || !hash_equals($expected, $row->row_hash)) {
                    throw new \RuntimeException("Security log chain broken at id {$row->id}.");
                }
                $prevHash = $row->row_hash;
                $count++;
            }
        });

        return ['ok' => true, 'count' => $count, 'last_hash' => $prevHash];
    }

    private static function canonical(array $data): array
    {
        ksort($data);
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                $data[$key] = self::canonical($value);
            }
        }

        return $data;
    }
}
