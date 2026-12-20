"""Stateless OpenCV face service for PnCGA.

YuNet detection + SFace embeddings + IoU tracking with 3-of-5 voting.
Binds 127.0.0.1 only, holds no database. Laravel owns all data and
decisions; this service only computes embeddings and labels.
The camera view is informational: it never opens a gate.

Endpoints:
  GET  /health          (HTTP_PORT, default 8766)
  POST /embed           raw JPEG body -> {ok, embedding, quality, reason}
  WS   /stream?token=.. (WS_PORT, default 8765) frame + detections;
       identities stripped unless the Laravel-issued token allows them.
"""

import asyncio
import atexit
import base64
import hashlib
import hmac
import json
import os
import signal
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import cv2
import numpy as np

from gallery import fetch_gallery
from matcher import IoUVoteTracker, best_match, frontal_ok, laplacian_sharpness, normalize, quality_gate

BASE = Path(__file__).resolve().parent
MODELS_DIR = Path(os.environ.get("MODELS_DIR", BASE / "models"))
YUNET = MODELS_DIR / os.environ.get("YUNET_MODEL", "face_detection_yunet_2023mar.onnx")
SFACE = MODELS_DIR / os.environ.get("SFACE_MODEL", "face_recognition_sface_2021dec.onnx")
HTTP_PORT = int(os.environ.get("VISION_HTTP_PORT", "8766"))
WS_PORT = int(os.environ.get("VISION_WS_PORT", "8765"))
IDENTITY_SECRET = os.environ.get("VISION_IDENTITY_SECRET") or os.environ.get("VISION_INTERNAL_SECRET", "")
COSINE_THRESHOLD = float(os.environ.get("FACE_COSINE_THRESHOLD", "0.45"))
MARGIN = float(os.environ.get("FACE_MARGIN", "0.08"))

detector = None
recognizer = None
models_error = None


def load_models():
    global detector, recognizer, models_error
    if not YUNET.exists() or not SFACE.exists():
        missing = [str(p.name) for p in (YUNET, SFACE) if not p.exists()]
        models_error = f"Model files missing: {', '.join(missing)} (see gate-vision/README.md)"
        print(f"models: {models_error}", flush=True)
        return
    detector = cv2.FaceDetectorYN_create(str(YUNET), "", (320, 320), 0.6, 0.3, 5000)
    recognizer = cv2.FaceRecognizerSF_create(str(SFACE), "")
    print("models: YuNet + SFace loaded", flush=True)


def detect_faces(frame):
    if detector is None:
        return []
    height, width = frame.shape[:2]
    try:
        detector.setInputSize((width, height))
    except Exception:
        pass
    retval, faces = detector.detect(frame)
    if faces is None:
        return []
    results = []
    for row in faces:
        x, y, w, h = [float(v) for v in row[:4]]
        landmarks = [[float(row[4 + i * 2]), float(row[5 + i * 2])] for i in range(5)]
        results.append({"box": [x, y, w, h], "landmarks": landmarks, "score": float(row[-1])})
    return results


def embed_face(frame, face) -> np.ndarray:
    aligned = recognizer.alignCrop(frame, np.array(
        face["box"] + [v for point in face["landmarks"] for v in point] + [face["score"]], dtype=np.float32))
    return normalize(recognizer.feature(aligned).flatten())


def assess_quality(frame, face):
    x, y, w, h = [int(v) for v in face["box"]]
    x, y = max(0, x), max(0, y)
    crop = frame[y:y + h, x:x + w]
    sharpness = laplacian_sharpness(cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)) if crop.size else 0.0
    frontal = frontal_ok(face["landmarks"], w)
    ok, reason = quality_gate(w, sharpness, frontal)
    return ok, reason, {"width": w, "sharpness": round(sharpness, 1), "frontal": frontal}


def embed_jpeg(data: bytes):
    """Returns (ok, embedding|None, quality dict, reason|None) for the best face."""
    if models_error:
        return False, None, {}, models_error
    frame = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        return False, None, {}, "Frame could not be decoded as an image."
    if frame.shape[1] > 1280:
        frame = cv2.resize(frame, (1280, int(frame.shape[0] * 1280 / frame.shape[1])))
    faces = detect_faces(frame)
    if not faces:
        return False, None, {}, "No face detected. Center face in frame."
    face = max(faces, key=lambda f: f["box"][2] * f["box"][3])
    ok, reason, quality = assess_quality(frame, face)
    if not ok:
        return False, None, quality, reason
    return True, embed_face(frame, face), quality, None


# ---- shared state -------------------------------------------------------

gallery: dict = {}
gallery_lock = threading.Lock()
latest_frame = None
latest_frame_at = 0.0
capture_lock = threading.Lock()
processed_times = deque(maxlen=240)


def refresh_gallery():
    global gallery
    fetched = fetch_gallery()
    if fetched:
        with gallery_lock:
            gallery = fetched


def gallery_embeddings():
    with gallery_lock:
        return {uid: info["embedding"] for uid, info in gallery.items()}


def gallery_info(uid):
    with gallery_lock:
        info = gallery.get(str(uid)) if uid is not None else None
        return dict(info) if info else None


def camera_open() -> bool:
    return latest_frame is not None and (time.time() - latest_frame_at) < 3.0


def open_capture():
    rtsp = os.environ.get("RTSP_URL", "")
    if rtsp:
        cap = cv2.VideoCapture(rtsp, cv2.CAP_FFMPEG)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        return cap
    return cv2.VideoCapture(int(os.environ.get("WEBCAM_INDEX", "0")))


capture_stop = threading.Event()
capture_thread: threading.Thread | None = None
capture_state_lock = threading.Lock()
ws_client_count = 0
release_timer: threading.Timer | None = None
RELEASE_DELAY = float(os.environ.get("CAMERA_RELEASE_DELAY", "10"))


def capture_loop():
    global latest_frame, latest_frame_at
    cap = None
    try:
        while not capture_stop.is_set():
            if cap is None or not cap.isOpened():
                print("capture: camera not open, retrying in 2s", flush=True)
                if capture_stop.wait(2):
                    break
                cap = open_capture()
                continue
            ok, frame = cap.read()
            if not ok or frame is None:
                cap.release()
                cap = None
                continue
            if frame.shape[1] > 960:
                frame = cv2.resize(frame, (960, int(frame.shape[0] * 960 / frame.shape[1])))
            with capture_lock:
                latest_frame = frame
                latest_frame_at = time.time()
    finally:
        if cap is not None:
            cap.release()
        with capture_lock:
            latest_frame = None
            latest_frame_at = 0.0
        print("capture: released", flush=True)


def _start_capture_locked():
    global capture_thread
    if capture_thread is not None and capture_thread.is_alive():
        return
    capture_stop.clear()
    capture_thread = threading.Thread(target=capture_loop, daemon=True)
    capture_thread.start()


def _stop_capture():
    global release_timer
    with capture_state_lock:
        if release_timer is not None:
            release_timer.cancel()
            release_timer = None
    capture_stop.set()
    thread = capture_thread
    if thread is not None and thread.is_alive():
        thread.join(timeout=3)


def client_connected():
    global ws_client_count, release_timer
    with capture_state_lock:
        ws_client_count += 1
        if release_timer is not None:
            release_timer.cancel()
            release_timer = None
        _start_capture_locked()


def _release_if_idle():
    global release_timer
    with capture_state_lock:
        if ws_client_count > 0:
            return
        release_timer = None
    print("capture: no clients for %.0fs, releasing camera" % RELEASE_DELAY, flush=True)
    _stop_capture()


def client_disconnected():
    global ws_client_count, release_timer
    with capture_state_lock:
        ws_client_count = max(0, ws_client_count - 1)
        if ws_client_count > 0:
            return
        if release_timer is not None:
            release_timer.cancel()
        release_timer = threading.Timer(RELEASE_DELAY, _release_if_idle)
        release_timer.daemon = True
        release_timer.start()


def release_capture():
    _stop_capture()


def _handle_signal(signum, frame):
    # Signal handlers run inside whatever the main thread is doing
    # (often an asyncio task), where raising SystemExit gets swallowed
    # by the event loop. Release explicitly, then exit the process.
    print(f"signal {signum}: releasing camera and shutting down", flush=True)
    release_capture()
    os._exit(0)


def fps_now() -> float:
    cutoff = time.time() - 2.0
    while processed_times and processed_times[0] < cutoff:
        processed_times.popleft()
    return len(processed_times) / 2.0


# ---- recognition pipeline ----------------------------------------------

def process_frame(frame, can_see_identities: bool, tracker: IoUVoteTracker):
    faces = detect_faces(frame)
    assignments = tracker.update([f["box"] for f in faces])
    detections = []
    for face, (track_id, need_check) in zip(faces, assignments):
        ok, _reason, _quality = assess_quality(frame, face)
        if ok and need_check and models_error is None:
            embedding = embed_face(frame, face)
            match = best_match(embedding, gallery_embeddings(), COSINE_THRESHOLD, MARGIN)
            tracker.record_candidate(track_id, match["user_id"])
        elif ok and not need_check:
            pass  # confirmed/recent tracks are not re-embedded every frame
        state, uid = tracker.state(track_id)
        identity = None
        if state == "recognized" and can_see_identities:
            info = gallery_info(uid)
            if info:
                identity = {
                    "displayId": info.get("display_id"),
                    "name": info.get("full_name"),
                    "program": info.get("program"),
                }
            else:
                state = "unknown"
        elif state == "recognized" and not can_see_identities:
            state = "unknown"  # boxes only for roles without identity permission
        detections.append({
            "box": [round(v, 1) for v in face["box"]],
            "trackId": track_id,
            "state": state,
            "identity": identity,
        })
    processed_times.append(time.time())
    return detections


# ---- HTTP: /health, /embed, /reload-gallery -----------------------------

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {
                "status": "ok" if models_error is None else "degraded",
                "modelsLoaded": models_error is None,
                "modelsError": models_error,
                "galleryCount": len(gallery_embeddings()),
                "cameraOpen": camera_open(),
                "fps": round(fps_now(), 1),
            })
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        data = self.rfile.read(length) if length > 0 else b""
        if self.path == "/embed":
            if models_error:
                self._send(503, {"ok": False, "embedding": None, "quality": {}, "reason": models_error})
                return
            ok, embedding, quality, reason = embed_jpeg(data)
            self._send(200, {
                "ok": ok,
                "embedding": [round(float(v), 6) for v in embedding] if embedding is not None else None,
                "quality": quality,
                "reason": reason,
            })
        elif self.path == "/reload-gallery":
            refresh_gallery()
            self._send(200, {"galleryCount": len(gallery_embeddings())})
        else:
            self._send(404, {"error": "not found"})


def verify_token(token: str):
    """Laravel-issued HMAC token -> (valid, canSeeIdentities)."""
    if not IDENTITY_SECRET or not token or "." not in token:
        return False, False
    payload, signature = token.rsplit(".", 1)
    expected = hmac.new(IDENTITY_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return False, False
    try:
        padded = payload + "=" * (-len(payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded))
        if int(data.get("exp", 0)) < int(time.time()):
            return False, False
        return True, bool(data.get("identities"))
    except Exception:
        return False, False


async def ws_handler(ws):
    try:
        path = ws.request.path
    except Exception:
        path = getattr(ws, "path", "/stream")
    query = parse_qs(urlparse(path).query)
    token = (query.get("token") or [""])[0]
    valid, can_see = verify_token(token)
    if IDENTITY_SECRET and not valid:
        # Require a Laravel-issued token so every session is logged and
        # attributable; boxes-only sessions carry identities=false.
        await ws.close(code=4401, reason="invalid or missing token")
        return
    if not IDENTITY_SECRET:
        can_see = False
    tracker = IoUVoteTracker()
    client_connected()
    print(f"ws: client connected (identities={'yes' if can_see else 'no'})", flush=True)
    try:
        last_seen_frame = None
        while True:
            with capture_lock:
                frame = latest_frame
                frame_at = latest_frame_at
            if frame is not None and frame is not last_seen_frame and models_error is None:
                last_seen_frame = frame
                detections = process_frame(frame, can_see, tracker)
                ok_jpg, encoded = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
                await ws.send(json.dumps({
                    "type": "frame",
                    "width": int(frame.shape[1]),
                    "height": int(frame.shape[0]),
                    "cameraOpen": camera_open(),
                    "fps": round(fps_now(), 1),
                    "frame": base64.b64encode(encoded.tobytes()).decode() if ok_jpg else None,
                    "detections": detections,
                }))
            elif frame is None or not camera_open():
                await ws.send(json.dumps({
                    "type": "status", "cameraOpen": False,
                    "message": "Camera offline — waiting for frames…",
                    "detections": [],
                }))
            await asyncio.sleep(0.12)
    except Exception:
        pass
    finally:
        client_disconnected()
        print("ws: client disconnected", flush=True)


def gallery_refresh_loop():
    while True:
        time.sleep(30)
        refresh_gallery()


def main():
    load_models()
    refresh_gallery()
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)
    atexit.register(release_capture)
    threading.Thread(target=gallery_refresh_loop, daemon=True).start()
    threading.Thread(
        target=lambda: ThreadingHTTPServer(("127.0.0.1", HTTP_PORT), Handler).serve_forever(),
        daemon=True,
    ).start()
    print(f"http on 127.0.0.1:{HTTP_PORT} (/health, /embed); ws on 127.0.0.1:{WS_PORT} (/stream)", flush=True)

    async def run():
        from websockets.asyncio.server import serve

        async with serve(ws_handler, "127.0.0.1", WS_PORT, max_size=8 * 1024 * 1024):
            await asyncio.Future()  # serve forever

    try:
        asyncio.run(run())
    finally:
        release_capture()


if __name__ == "__main__":
    main()
