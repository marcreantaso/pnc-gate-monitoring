<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Models\FaceProfile;
use App\Services\SecurityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Internal (service-to-service) gallery feed for the stateless vision
 * service. Authenticated with the shared vision secret, never reachable
 * from browsers, and every fetch is written to security_logs.
 */
class InternalFaceController extends Controller
{
    public function gallery(Request $request, SecurityLogService $audit): JsonResponse
    {
        $secret = (string) config('gate.vision.internal_secret');
        abort_if($secret === '', 503, 'Vision gallery is not configured.');
        abort_unless(
            hash_equals($secret, (string) $request->header('X-Vision-Secret', '')),
            401,
            'Invalid vision secret.',
        );

        $profiles = FaceProfile::query()
            ->with('user')
            ->whereNotNull('consented_at')
            ->where('samples_count', '>', 0)
            ->where('model', config('gate.face.model'))
            ->get()
            ->filter(fn (FaceProfile $p) => $p->user !== null && is_array($p->embedding))
            ->values();

        $audit->record(SecurityEventType::FaceGalleryFetched, null, null, [
            'count' => $profiles->count(),
        ], $request);

        return response()->json(['data' => $profiles->map(fn (FaceProfile $p) => [
            'user_id' => $p->user_id,
            'display_id' => $p->user->display_id,
            'full_name' => $p->user->full_name,
            'program' => $p->user->program,
            'department' => $p->user->department,
            'embedding' => $p->embedding,
            'model' => $p->model,
            'model_version' => $p->model_version,
        ])->all()]);
    }
}
