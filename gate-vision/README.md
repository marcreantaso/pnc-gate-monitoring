# gate-vision

Optional Python vision worker for PnCGA gate cameras. It runs YOLO person
detection with ByteTrack tracking, counts line crossings per camera, and
POSTs each crossing (camera_id, track_id, direction, timestamp, JPEG
snapshot) to Laravel's authenticated internal endpoint. Laravel is the
source of truth; these counts are informational only and never change
access decisions, access logs, or the campus population count.

The worker reads RTSP directly on the server side. Raw RTSP URLs and
snapshots are never sent to the browser except as short-lived, logged
footage views through the Laravel API (Phase 7).

## Run

```bash
cd gate-vision
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then export the variables below
export $(grep -v '^#' .env | xargs)
python3 main.py
```

One process watches one camera (`CAMERA_ID`). Run one process per camera.
The counting line is configured per camera with normalized coordinates
(`LINE_X1/Y1` → `LINE_X2/Y2`, 0–1); crossing from negative to positive side
of the line is reported as `IN`, the reverse as `OUT` — orient the line so
this matches the physical gate direction. Snapshots follow Laravel's
`snapshot_retention_days` setting (`php artisan security:prune-retention`).

## Licenses

- YOLO models from Ultralytics are licensed under **AGPL-3.0** — confirm
  compliance (or obtain a Ultralytics enterprise license) before any
  commercial or closed-source deployment.
- Tracking uses Ultralytics' ByteTrack integration.
- No InsightFace models are used anywhere in this project. Face
  verification stays in the browser with the existing face-api models.
