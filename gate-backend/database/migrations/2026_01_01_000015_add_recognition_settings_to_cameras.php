<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cameras', function (Blueprint $table) {
            // Per-camera recognition settings; null means the vision
            // service defaults (detect width 1280, min face width 80px).
            // recognition_config holds optional ROI + sharpness/brightness
            // overrides: {"roi": {"x":0,"y":0,"w":1,"h":1},
            //             "min_sharpness": 30, "min_brightness": 40}
            $table->unsignedSmallInteger('detect_width')->nullable()->after('mirror');
            $table->unsignedSmallInteger('min_face_width')->nullable()->after('detect_width');
            $table->json('recognition_config')->nullable()->after('min_face_width');
        });
    }

    public function down(): void
    {
        Schema::table('cameras', function (Blueprint $table) {
            $table->dropColumn(['detect_width', 'min_face_width', 'recognition_config']);
        });
    }
};
