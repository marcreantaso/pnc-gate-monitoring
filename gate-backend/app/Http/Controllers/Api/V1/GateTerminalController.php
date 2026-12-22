<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CredentialType;
use App\Enums\GateDirection;
use App\Enums\SecurityEventType;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\GateScanRequest;
use App\Http\Requests\GateVerifyRequest;
use App\Http\Requests\OverrideGateRequest;
use App\Http\Resources\AccessLogResource;
use App\Http\Resources\UserResource;
use App\Models\Credential;
use App\Models\Gate;
use App\Models\User;
use App\Services\AccessDecisionService;
use App\Services\IdempotencyService;
use App\Services\SecurityLogService;
use App\Services\SignedQrService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class GateTerminalController extends Controller
{
    public function scan(GateScanRequest $request, AccessDecisionService $decisionService, SecurityLogService $audit, SignedQrService $qr, IdempotencyService $idempotency): JsonResponse
    {
        $this->authorize('operate', Gate::class);

        return $idempotency->execute(
            $request->header('Idempotency-Key'),
            $request->user(),
            'gate.scan',
            function () use ($request, $decisionService, $audit, $qr) {
                $gate = Gate::findOrFail($request->integer('gate_id'));
                $direction = GateDirection::from($request->string('direction')->toString());
                $type = CredentialType::from($request->string('credential_type')->toString());

                $credential = Credential::with(['user.credentials', 'user.faceProfile', 'user.presence'])
                    ->where('type', $type)
                    ->where('value', $request->string('credential_value'))
                    ->where('active', true)
                    ->whereNull('archived_at')
                    ->first();

                if ($credential && $type === CredentialType::Qr && $qr->isSigned($credential->value)
                    && !$qr->validate($credential->value, $credential)) {
                    $credential = null;
                }

                if (!$credential || !$credential->user) {
                    $decisionService->logDeniedScan($gate, $direction, $type, 'CREDENTIAL_NOT_FOUND');

                    return [404, ['message' => 'CREDENTIAL_NOT_FOUND'], true];
                }

                $audit->record(SecurityEventType::DeviceTokenIssued, $request->user(), $gate, [
                    'type' => 'attempt_token',
                    'credential_type' => $type->value,
                    'direction' => $direction->value,
                ], $request);

                $requirements = $decisionService->requirementsFor($gate, $credential->user);

                return [200, [
                    'attemptToken' => $decisionService->issueAttemptToken($gate, $credential, $direction, $request->user()?->id),
                    'person' => (new UserResource($credential->user))->toArray($request),
                    'credentialType' => $type->value,
                    'faceRequired' => $requirements['faceRequired'],
                    'livenessRequired' => $requirements['livenessRequired'],
                ], true];
            },
        );
    }

    public function verify(GateVerifyRequest $request, AccessDecisionService $decisionService, IdempotencyService $idempotency): JsonResponse
    {
        $this->authorize('operate', Gate::class);

        return $idempotency->execute(
            $request->header('Idempotency-Key'),
            $request->user(),
            'gate.verify',
            function () use ($request, $decisionService) {
                $gate = Gate::findOrFail($request->integer('gate_id'));
                $direction = GateDirection::from($request->string('direction')->toString());
                $embedding = $this->resolveEmbedding($request);
                if ($embedding instanceof \Illuminate\Http\JsonResponse) {
                    return [$embedding->getStatusCode(), $embedding->getData(true), false];
                }

                $result = $decisionService->verify(
                    $request->string('attempt_token')->toString(),
                    $gate,
                    $direction,
                    $embedding,
                    (bool) $request->input('liveness_passed', false),
                );

                $body = [
                    'decision' => $result['decision'],
                    'reason' => $result['reason'],
                    'faceScore' => $result['face_score'],
                    'log' => $result['log'] ? (new AccessLogResource($result['log']))->toArray($request) : null,
                ];

                return [200, $body, $result['decision'] !== 'RETRY'];
            },
        );
    }

    /**
     * @return array<int, float>|\Illuminate\Http\JsonResponse
     */
    private function resolveEmbedding(\App\Http\Requests\GateVerifyRequest $request): array|\Illuminate\Http\JsonResponse
    {
        $frameBase64 = $request->input('frame_base64');
        if (!is_string($frameBase64) || $frameBase64 === '') {
            return array_map('floatval', $request->input('embedding') ?? []);
        }

        $jpeg = base64_decode($frameBase64, true);
        if ($jpeg === false || $jpeg === '') {
            return response()->json([
                'decision' => 'ERROR',
                'reason' => 'FACE_FRAME_INVALID',
                'message' => 'The captured face frame could not be read. Please retry.',
            ], 422);
        }

        try {
            $embedded = app(\App\Services\VisionClientService::class)->embedJpeg($jpeg);
        } catch (\RuntimeException $e) {
            return response()->json([
                'decision' => 'ERROR',
                'reason' => 'FACE_SERVICE_UNAVAILABLE',
                'message' => $e->getMessage(),
            ], 503);
        }

        if (!$embedded['ok'] || $embedded['embedding'] === null) {
            return response()->json([
                'decision' => 'RETRY',
                'reason' => 'FACE_QUALITY',
                'message' => $embedded['reason'] ?? 'No usable face found in the frame.',
            ], 200);
        }

        return $embedded['embedding'];
    }

    public function override(OverrideGateRequest $request, AccessDecisionService $decisionService): JsonResponse
    {
        $this->authorize('operate', Gate::class);
        $operator = $request->user();
        $approver = User::findOrFail($request->integer('approver_id'));

        if ($approver->id === $operator->id) {
            throw ValidationException::withMessages(['approver_id' => 'Approver must be a different administrator.']);
        }
        if ($approver->role !== UserRole::Admin || !Hash::check($request->string('approver_password')->toString(), $approver->password)) {
            throw ValidationException::withMessages(['approver_password' => 'Approver credentials are invalid.']);
        }

        $gate = Gate::findOrFail($request->integer('gate_id'));
        $subject = User::findOrFail($request->integer('user_id'));
        $direction = GateDirection::from($request->string('direction')->toString());
        $log = $decisionService->override(
            $operator, $approver, $subject, $gate, $direction,
            $request->string('reason')->toString(),
        );

        return response()->json([
            'decision' => 'GRANTED',
            'reason' => 'OVERRIDE',
            'faceScore' => null,
            'log' => new AccessLogResource($log),
        ]);
    }
}
