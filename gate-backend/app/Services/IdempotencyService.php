<?php

namespace App\Services;

use App\Models\IdempotencyKey;
use App\Models\User;
use Closure;
use Illuminate\Http\JsonResponse;

class IdempotencyService
{
    /**
     * Runs $callback once per (user, key). Completed responses are replayed
     * verbatim; callbacks return [status, bodyArray, completed] where
     * completed=false (e.g. RETRY) leaves the key reusable.
     */
    public function execute(?string $key, ?User $user, string $endpoint, Closure $callback): JsonResponse
    {
        if ($key === null || trim($key) === '') {
            [$status, $body] = $callback();

            return response()->json($body, $status);
        }

        $existing = IdempotencyKey::where('key', $key)->where('user_id', $user?->id)->first();
        if ($existing && $existing->response_status !== null) {
            return response()->json($existing->response_body, $existing->response_status);
        }

        [$status, $body, $completed] = $callback();
        if ($completed) {
            IdempotencyKey::updateOrCreate(
                ['key' => $key, 'user_id' => $user?->id],
                ['endpoint' => $endpoint, 'response_status' => $status, 'response_body' => $body],
            );
        }

        return response()->json($body, $status);
    }
}
