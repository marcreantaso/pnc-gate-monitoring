<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CampusUser;
use App\Models\Credential;
use App\Models\Gate;
use App\Services\AccessDecisionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GateTerminalController extends Controller
{
    public function scan(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'gate_id' => ['required', 'integer', 'exists:gates,id'],
            'direction' => ['required', 'in:IN,OUT'],
            'credential_type' => ['required', 'in:BARCODE,RFID,QR'],
            'credential_value' => ['required', 'string', 'max:120'],
        ]);

        $credential = Credential::with('campusUser')
            ->where('type', $validated['credential_type'])
            ->where('value', $validated['credential_value'])
            ->where('active', true)
            ->first();

        if (!$credential || !$credential->campusUser) {
            return response()->json(['decision' => 'DENIED', 'reason' => 'CREDENTIAL_NOT_FOUND'], 404);
        }

        return response()->json([
            'status' => 'CREDENTIAL_OK',
            'user' => $credential->campusUser,
            'attempt_token' => bin2hex(random_bytes(16)),
        ]);
    }

    public function verify(Request $request, AccessDecisionService $decisionService): JsonResponse
    {
        $validated = $request->validate([
            'gate_id' => ['required', 'integer', 'exists:gates,id'],
            'user_id' => ['required', 'integer', 'exists:campus_users,id'],
            'direction' => ['required', 'in:IN,OUT'],
            'credential_type' => ['required', 'in:BARCODE,RFID,QR'],
            'distance' => ['required', 'numeric', 'min:0', 'max:2'],
            'liveness_passed' => ['required', 'boolean'],
        ]);

        $gate = Gate::findOrFail($validated['gate_id']);
        $user = CampusUser::findOrFail($validated['user_id']);

        $result = $decisionService->evaluateFaceAttempt(
            $gate,
            $user,
            $validated['direction'],
            $validated['credential_type'],
            (float) $validated['distance'],
            (bool) $validated['liveness_passed']
        );

        return response()->json($result);
    }

    public function override(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'gate_id' => ['required', 'integer', 'exists:gates,id'],
            'user_id' => ['required', 'integer', 'exists:campus_users,id'],
            'direction' => ['required', 'in:IN,OUT'],
            'reason' => ['required', 'string', 'min:5', 'max:160'],
        ]);

        return response()->json([
            'decision' => 'OVERRIDE',
            'reason' => $validated['reason'],
        ]);
    }
}
