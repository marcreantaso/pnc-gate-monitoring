"""Legacy YOLO vision worker (disabled unless YOLO_ENABLED=true).

Kept for reference/rollback. Imported only when the flag is on, so
ultralytics is never loaded when YOLO is off.

Informational only. It never changes access decisions or campus population:
crossing events are POSTed to Laravel, which stores them as camera_events.
Raw RTSP is read here (server side) and never sent to the browser.
"""

import atexit
import base64
import os
import signal
import time
from collections import deque

import cv2
import numpy as np
import requests

RTSP_URL = os.environ["RTSP_URL"]
CAMERA_ID = int(os.environ["CAMERA_ID"])
API_URL = os.environ.get("LARAVEL_API_URL", "http://localhost:8000/api/internal/camera-events")
SECRET = os.environ["VISION_INTERNAL_SECRET"]
MODEL_PATH = os.environ.get("MODEL_PATH", "yolov8n.pt")
CONFIDENCE = float(os.environ.get("CONFIDENCE", "0.4"))
LINE = (
    float(os.environ.get("LINE_X1", "0.0")),
    float(os.environ.get("LINE_Y1", "0.5")),
    float(os.environ.get("LINE_X2", "1.0")),
    float(os.environ.get("LINE_Y2", "0.5")),
)
PERSON_CLASS = 0


def side_of_line(point, width, height):
    x1, y1, x2, y2 = LINE[0] * width, LINE[1] * height, LINE[2] * width, LINE[3] * height
    return (x2 - x1) * (point[1] - y1) - (y2 - y1) * (point[0] - x1)


class CentroidTracker:
    """Fallback tracker used only if ByteTrack ids are unavailable."""

    def __init__(self):
        self.next_id = 1
        self.tracks = {}

    def update(self, centroids):
        assigned = {}
        used = set()
        for tid, (point, seen) in list(self.tracks.items()):
            best, best_dist = None, 80.0
            for idx, c in enumerate(centroids):
                if idx in used:
                    continue
                d = float(np.hypot(c[0] - point[0], c[1] - point[1]))
                if d < best_dist:
                    best, best_dist = idx, d
            if best is not None:
                assigned[best] = tid
                used.add(best)
                self.tracks[tid] = (centroids[best], seen)
        for idx, c in enumerate(centroids):
            if idx not in assigned:
                assigned[idx] = self.next_id
                self.tracks[self.next_id] = (c, 0)
                self.next_id += 1
        return assigned


def post_event(payload, pending):
    try:
        response = requests.post(
            API_URL, json=payload, timeout=10,
            headers={"X-Vision-Secret": SECRET, "Accept": "application/json"},
        )
        response.raise_for_status()
    except requests.RequestException as exc:
        print(f"event delivery failed, queueing: {exc}")
        pending.append(payload)
        while len(pending) > 1000:
            pending.popleft()


def flush_pending(pending):
    while pending:
        payload = pending[0]
        try:
            requests.post(
                API_URL, json=payload, timeout=10,
                headers={"X-Vision-Secret": SECRET, "Accept": "application/json"},
            ).raise_for_status()
            pending.popleft()
        except requests.RequestException:
            break


stop_requested = False


def _handle_signal(signum, frame):
    global stop_requested
    stop_requested = True


def main():
    from ultralytics import YOLO

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)
    model = YOLO(MODEL_PATH)
    capture = cv2.VideoCapture(RTSP_URL)
    atexit.register(capture.release)
    try:
        if not capture.isOpened():
            raise SystemExit(f"Cannot open RTSP stream: {RTSP_URL.split('@')[-1]}")

        fallback = CentroidTracker()
        last_side = {}
        pending = deque()
        print(f"camera {CAMERA_ID}: tracking started")

        while not stop_requested:
            ok, frame = capture.read()
            if not ok:
                print("stream read failed, retrying in 2s")
                capture.release()
                time.sleep(2)
                capture = cv2.VideoCapture(RTSP_URL)
                last_side.clear()
                continue

            height, width = frame.shape[:2]
            results = model.track(
                frame, classes=[PERSON_CLASS], conf=CONFIDENCE,
                tracker="bytetrack.yaml", persist=True, verbose=False,
            )
            boxes = results[0].boxes
            centroids = []
            track_ids = []
            if boxes is not None and len(boxes) > 0:
                xyxy = boxes.xyxy.cpu().numpy()
                centroids = [((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) for b in xyxy]
                if boxes.id is not None:
                    track_ids = [int(i) for i in boxes.id.cpu().numpy()]
            if track_ids and len(track_ids) == len(centroids):
                ids = track_ids
            else:
                assigned = fallback.update(centroids)
                ids = [assigned[i] for i in range(len(centroids))]

            for tid, point in zip(ids, centroids):
                side = side_of_line(point, width, height)
                previous = last_side.get(tid)
                last_side[tid] = side
                if previous is None or previous == 0 or side == 0 or (previous > 0) == (side > 0):
                    continue
                direction = "IN" if side > 0 else "OUT"
                ok_jpg, encoded = cv2.imencode(".jpg", frame)
                payload = {
                    "camera_id": CAMERA_ID,
                    "track_id": str(tid),
                    "direction": direction,
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime()),
                    "snapshot_base64": base64.b64encode(encoded.tobytes()).decode() if ok_jpg else None,
                    "metadata": {"source": "gate-vision", "line": list(LINE)},
                }
                post_event(payload, pending)
                print(f"camera {CAMERA_ID}: track {tid} crossed -> {direction}")

            flush_pending(pending)
    finally:
        capture.release()


if __name__ == "__main__":
    main()
