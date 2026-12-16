<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SecurityEventType;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateSettingsRequest;
use App\Models\Setting;
use App\Services\SecurityLogService;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;

class SettingsController extends Controller
{
    public function index(SettingsService $settings): JsonResponse
    {
        $this->authorize('viewAny', Setting::class);

        return response()->json(['data' => $settings->all()]);
    }

    public function update(UpdateSettingsRequest $request, SettingsService $settings, SecurityLogService $audit): JsonResponse
    {
        $this->authorize('update', new Setting);
        $changed = $settings->update($request->validated(), $request->user());
        $audit->record(SecurityEventType::SettingChanged, $request->user(), null, ['keys' => $changed], $request);

        return response()->json(['data' => $settings->all()]);
    }
}
