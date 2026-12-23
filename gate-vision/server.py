"""Stateless OpenCV face service for PnCGA.

YuNet detection + SFace embeddings + IoU tracking with 3-of-5 voting.
Binds 127.0.0.1 only, holds no database. Laravel owns all data and
decisions; this service only computes embeddings and labels.
The camera view is informational: it never opens a gate.

Only this service opens cameras. Sources (laptop webcam or a stream URL
such as an IP camera / iPhone app) each get one capture thread keeping
only the latest frame; enrollment and the live view consume the same
service stream, so two programs never fight for one device.

Endpoints:
  GET  /health          (HTTP_PORT, default 8766)
  POST /embed           raw JPEG body -> {ok, embedding, quality, reason}
  POST /sources/open    {source_id, type, url?, rotation, mirror} -> register source (opens on first client, releases after the last)
  POST /sources/test    same config -> {ok, width, height, fps, previewFrame, reason}
  WS   /stream?token=..&source=<id>  frame + detections; identities
       stripped unless the Laravel-issued token allows them.
"""

import asyncio
import atexit
import base64
import errno
import hashlib
import hmac
import ipaddress
import json
import os
import re
import signal
import socket
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

# Force RTSP over TCP before OpenCV/FFmpeg loads; UDP drops frames badly.
os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")

import cv2
import numpy as np

from gallery import fetch_gallery
from matcher import MIN_FACE_WIDTH, IoUVoteTracker, best_match, frontal_ok, landmarks_inside_box, laplacian_sharpness, normalize, pose_metrics, quality_assessment

BASE = Path(__file__).resolve().parent
MODELS_DIR = Path(os.environ.get("MODELS_DIR", BASE / "models"))
YUNET = MODELS_DIR / os.environ.get("YUNET_MODEL", "face_detection_yunet_2023mar.onnx")
SFACE = MODELS_DIR / os.environ.get("SFACE_MODEL", "face_recognition_sface_2021dec.onnx")
HTTP_PORT = int(os.environ.get("VISION_HTTP_PORT", "8766"))
WS_PORT = int(os.environ.get("VISION_WS_PORT", "8765"))
IDENTITY_SECRET = os.environ.get("VISION_IDENTITY_SECRET") or os.environ.get("VISION_INTERNAL_SECRET", "")
COSINE_THRESHOLD = float(os.environ.get("FACE_COSINE_THRESHOLD", "0.45"))
MARGIN = float(os.environ.get("FACE_MARGIN", "0.08"))
MAX_WIDTH = 960
DETECT_MAX_WIDTH = int(os.environ.get("DETECT_MAX_WIDTH", "1600"))
DETECT_WIDTH = int(os.environ.get("DETECT_WIDTH", "1280"))
DEFAULT_SOURCE_ID = "webcam"

detector = None
recognizer = None
models_error = None


def recognition_settings(config):
    """Effective per-camera recognition settings for a source config.
    Null/missing values fall back to the global defaults; nothing here
    changes detection thresholds globally."""
    config = config or {}
    overrides = config.get("recognition_config") or {}
    if not isinstance(overrides, dict):
        overrides = {}
    return {
        "detect_width": config.get("detect_width") or DETECT_WIDTH,
        "min_face_width": config.get("min_face_width") or MIN_FACE_WIDTH,
        "min_sharpness": overrides.get("min_sharpness"),
        "min_brightness": overrides.get("min_brightness"),
        "roi": overrides.get("roi") if isinstance(overrides.get("roi"), dict) else None,
    }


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


# The YuNet detector is shared by every source capture thread (live
# view) and the HTTP /embed handler (enrollment). setInputSize()+detect()
# must be atomic: interleaving two frame sizes crashes OpenCV with
# "buf.shape() == m.shape()" and drops the /embed request.
detector_lock = threading.Lock()


_detector_size = None


def detect_faces(frame, detect_width=None):
    global _detector_size
    if detector is None:
        return []
    height, width = frame.shape[:2]
    # YuNet is much faster on smaller input; boxes are scaled back to
    # the original frame so every consumer keeps full-resolution coords.
    scale = min(1.0, float(detect_width or DETECT_WIDTH) / width) if width > 0 else 1.0
    probe = frame if scale == 1.0 else cv2.resize(frame, (int(width * scale), int(height * scale)))
    probe_h, probe_w = probe.shape[:2]
    with detector_lock:
        if _detector_size != (probe_w, probe_h):
            try:
                detector.setInputSize((probe_w, probe_h))
                _detector_size = (probe_w, probe_h)
            except Exception:
                pass
        retval, faces = detector.detect(probe)
        if faces is None:
            return []
        results = []
        inverse = 1.0 / scale
        for row in faces:
            x, y, w, h = [float(v) * inverse for v in row[:4]]
            landmarks = [[float(row[4 + i * 2]) * inverse, float(row[5 + i * 2]) * inverse] for i in range(5)]
            results.append({"box": [x, y, w, h], "landmarks": landmarks, "score": float(row[-1])})
        return results


def embed_face(frame, face) -> np.ndarray:
    """SFace embedding; small faces are upscaled first so distant people
    still produce a usable descriptor."""
    with detector_lock:
        x, y, w, h = face["box"]
        target = 112.0
        if w < target:
            scale = target / max(1.0, w)
            cx, cy = x + w / 2, y + h / 2
            half_w, half_h = max(w, 64.0), max(h, 64.0)
            x0, y0 = max(0, int(cx - half_w)), max(0, int(cy - half_h))
            x1, y1 = min(frame.shape[1], int(cx + half_w)), min(frame.shape[0], int(cy + half_h))
            crop = frame[y0:y1, x0:x1]
            if crop.size:
                crop = cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
                box = [(x - x0) * scale, (y - y0) * scale, w * scale, h * scale]
                landmarks = [[(px - x0) * scale, (py - y0) * scale] for px, py in face["landmarks"]]
                row = np.array(box + [v for pt in landmarks for v in pt] + [face["score"]], dtype=np.float32)
                return normalize(recognizer.feature(recognizer.alignCrop(crop, row)).flatten())
        row = np.array(face["box"] + [v for point in face["landmarks"] for v in point] + [face["score"]], dtype=np.float32)
        return normalize(recognizer.feature(recognizer.alignCrop(frame, row)).flatten())


def assess_quality(frame, face, settings=None, profile_pose=False):
    fx, fy, fw, fh = [float(v) for v in face["box"]]
    frame_h, frame_w = frame.shape[:2]
    # Measured before clamping: a box crossing the frame edge is truncated
    # evidence even when the visible slice looks usable.
    outside_frame = fx < 0 or fy < 0 or fx + fw > frame_w or fy + fh > frame_h
    landmarks_inside = landmarks_inside_box(face["landmarks"], face["box"])
    x, y, w, h = int(fx), int(fy), int(fw), int(fh)
    x, y = max(0, x), max(0, y)
    crop = frame[y:y + h, x:x + w]
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY) if crop.size else None
    sharpness = laplacian_sharpness(gray) if gray is not None else 0.0
    brightness = round(float(cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)[..., 2].mean()), 1) if crop.size else 0.0
    contrast = round(float(gray.std()), 1) if gray is not None and gray.size else 0.0
    frontal = frontal_ok(face["landmarks"], w)
    metrics = pose_metrics(face["landmarks"], w)
    yaw = metrics.get("yaw")
    # Profile poses (enrollment left/right samples) intentionally turn the
    # head, so the frontal gate is replaced by "turned enough, still visible".
    turned_enough = yaw is not None and abs(yaw) >= 0.25
    profile_reason = None
    if profile_pose and (frontal or not turned_enough):
        profile_reason = "Face not turned enough for a profile pose - turn your head to the side."
    score = round(float(face["score"]), 3)
    gate_kwargs = {}
    if settings:
        if settings.get("min_face_width"):
            gate_kwargs["min_width"] = settings["min_face_width"]
        if settings.get("min_sharpness") is not None:
            gate_kwargs["min_sharpness"] = settings["min_sharpness"]
        if settings.get("min_brightness") is not None:
            gate_kwargs["min_brightness"] = settings["min_brightness"]
    result = quality_assessment(w, sharpness, frontal or (profile_pose and turned_enough), brightness=brightness, height=h,
                                score=score, outside_frame=outside_frame,
                                landmarks_inside=landmarks_inside, **gate_kwargs)
    quality = {"width": w, "height": h, "sharpness": round(sharpness, 1), "frontal": frontal,
               "brightness": brightness, "contrast": contrast, "score": score,
               "outsideFrame": outside_frame, "landmarksInside": landmarks_inside,
               "reasonCode": "not_turned" if profile_reason and result["ok"] else result["reason_code"],
               **metrics}
    ok = result["ok"] and profile_reason is None
    reason = None if ok else (result["reason"] or profile_reason)
    return ok, reason, quality


def embed_jpeg(data: bytes, pose: str = "front"):
    """Returns (ok, embedding|None, quality dict, reason|None) for the
    single face in an enrollment image. Zero or multiple faces reject.
    pose=left/right allows a turned head for profile enrollment samples."""
    if models_error:
        return False, None, {}, models_error
    frame = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        return False, None, {}, "Frame could not be decoded as an image."
    if frame.shape[1] > 1280:
        frame = cv2.resize(frame, (1280, int(frame.shape[0] * 1280 / frame.shape[1])))
    try:
        faces = detect_faces(frame)
    except Exception as exc:
        return False, None, {}, f"Face detection failed: {exc}"
    if not faces:
        return False, None, {"reasonCode": "no_face_detected"}, "No face detected. Center face in frame."
    if len(faces) > 1:
        # Enrollment only: the intended person must be the only face.
        # Silently picking the largest face could enroll a bystander.
        return False, None, {"reasonCode": "multiple_faces_detected", "faceCount": len(faces)}, "Multiple faces detected. Only the enrolled person should be in frame."
    face = faces[0]
    ok, reason, quality = assess_quality(frame, face, profile_pose=pose in ("left", "right"))
    if not ok:
        return False, None, quality, reason
    try:
        return True, embed_face(frame, face), quality, None
    except Exception as exc:
        return False, None, quality, f"Face embedding failed: {exc}"


# ---- stream URL validation (defense in depth; Laravel enforces too) ------

def validate_stream_url(url):
    """Only rtsp/http URLs pointing at private LAN or loopback addresses."""
    if not url or not isinstance(url, str):
        return False, "Stream URL is required."
    parsed = urlparse(url)
    if parsed.scheme not in ("rtsp", "http"):
        return False, "Stream URL must start with rtsp:// or http://."
    host = parsed.hostname or ""
    if not host:
        return False, "Stream URL must include a host."
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback:
            return True, None
        return False, "Stream URL must point to a private LAN address, not a public address."
    except ValueError:
        pass
    lower = host.lower()
    if lower == "localhost" or lower.endswith(".local") or "." not in host:
        return True, None
    return False, "Stream URL host cannot be verified as a private LAN address."


def mask_stream_url(url: str) -> str:
    """rtsp://user:***@host:554/path. Never expose the password."""
    parsed = urlparse(url or "")
    host = parsed.hostname or "host"
    port = parsed.port or (554 if parsed.scheme == "rtsp" else 80)
    user = f"{parsed.username}:***@" if parsed.username else ""
    return f"{parsed.scheme}://{user}{host}:{port}{parsed.path or '/'}"


def _rtsp_exchange(sock, host, port, path, timeout, authorization=None):
    """Send one DESCRIBE and return (code, headers dict, status text)."""
    cseq = _rtsp_exchange.cseq = getattr(_rtsp_exchange, "cseq", 0) + 1
    auth = f"Authorization: {authorization}\r\n" if authorization else ""
    request = (
        f"DESCRIBE rtsp://{host}:{port}{path} RTSP/1.0\r\n"
        f"CSeq: {cseq}\r\nUser-Agent: PnCGA\r\nAccept: application/sdp\r\n{auth}\r\n"
    )
    sock.settimeout(timeout)
    sock.sendall(request.encode())
    buffer = b""
    while b"\r\n\r\n" not in buffer and len(buffer) < 4096:
        chunk = sock.recv(512)
        if not chunk:
            break
        buffer += chunk
    head = buffer.split(b"\r\n\r\n", 1)[0].decode(errors="replace")
    lines = head.split("\r\n")
    status = lines[0].strip() if lines else ""
    headers = {}
    for line in lines[1:]:
        if ":" in line:
            key, value = line.split(":", 1)
            headers[key.strip().lower()] = value.strip()
    parts = status.split(" ", 2)
    code = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else None
    return code, headers, status


def _basic_auth(user, password):
    return "Basic " + base64.b64encode(f"{user}:{password}".encode()).decode()


def _digest_auth(challenge, method, uri, user, password):
    values = {}
    for key, quoted, bare in re.findall(r'(\w+)=(?:"([^"]*)"|([^,\s]+))', challenge):
        values[key] = quoted or bare
    realm = values.get("realm", "")
    nonce = values.get("nonce", "")
    qop = values.get("qop")
    md5 = lambda text: hashlib.md5(text.encode()).hexdigest()
    ha1 = md5(f"{user}:{realm}:{password}")
    ha2 = md5(f"{method}:{uri}")
    if qop and "auth" in qop:
        nc, cnonce = "00000001", hashlib.md5(str(time.time()).encode()).hexdigest()[:8]
        response = md5(f"{ha1}:{nonce}:{nc}:{cnonce}:auth:{ha2}")
        return (f'Digest username="{user}", realm="{realm}", nonce="{nonce}", uri="{uri}", '
                f'response="{response}", qop=auth, nc={nc}, cnonce="{cnonce}"')
    response = md5(f"{ha1}:{nonce}:{ha2}")
    return f'Digest username="{user}", realm="{realm}", nonce="{nonce}", uri="{uri}", response="{response}"'


def preflight_stream(url: str, timeout: float = 3.0):
    """Cheap reachability + authenticated RTSP status probe.

    Returns a readable reason or None. The URL is never echoed with
    credentials; only host/port appear in messages.
    """
    parsed = urlparse(url or "")
    host = parsed.hostname
    if not host:
        return "Stream URL must include a host."
    scheme = parsed.scheme
    port = parsed.port or (554 if scheme == "rtsp" else 80)

    try:
        sock = socket.create_connection((host, port), timeout=timeout)
    except socket.gaierror:
        return f"Cannot resolve host {host}"
    except socket.timeout:
        return f"Cannot reach {host}:{port} (timed out or no route)"
    except OSError as exc:
        if exc.errno == errno.ECONNREFUSED:
            return f"Connection refused on port {port} (RTSP may be disabled)"
        return f"Cannot reach {host}:{port} (timed out or no route)"

    try:
        if scheme != "rtsp":
            return None
        path = parsed.path or "/"
        if parsed.query:
            path += "?" + parsed.query
        uri = f"rtsp://{host}:{port}{path}"
        user, password = parsed.username, parsed.password

        code, headers, status = _rtsp_exchange(sock, host, port, path, timeout)
        challenge = headers.get("www-authenticate")
        if code == 401 and user is not None:
            if challenge and challenge.lower().startswith("digest"):
                code, headers, status = _rtsp_exchange(
                    sock, host, port, path, timeout, _digest_auth(challenge, "DESCRIBE", uri, user, password or ""))
            else:
                code, headers, status = _rtsp_exchange(
                    sock, host, port, path, timeout, _basic_auth(user, password or ""))

        if code == 401:
            if not user:
                return "Camera requires a username and password in the stream URL"
            return "Camera rejected the username or password"
        if code == 404:
            return "Stream path not found (try /stream2 or check the camera manual)"
        if code is not None and code >= 400:
            return f"RTSP server answered: {status}"
        return None
    except (socket.timeout, OSError):
        return f"Cannot reach {host}:{port} (timed out or no route)"
    finally:
        sock.close()


def transform_frame(frame, rotation=0, mirror=False):
    if mirror:
        frame = cv2.flip(frame, 1)
    if rotation == 90:
        frame = cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
    elif rotation == 180:
        frame = cv2.rotate(frame, cv2.ROTATE_180)
    elif rotation == 270:
        frame = cv2.rotate(frame, cv2.ROTATE_90_COUNTERCLOCKWISE)
    return frame


def open_capture(config):
    if config.get("type") == "stream":
        cap = cv2.VideoCapture(config["url"], cv2.CAP_FFMPEG)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        return cap
    return cv2.VideoCapture(int(config.get("webcam_index", 0)))


def default_source_config():
    rtsp = os.environ.get("RTSP_URL", "")
    if rtsp:
        return {"type": "stream", "url": rtsp, "rotation": 0, "mirror": False}
    return {"type": "webcam", "webcam_index": int(os.environ.get("WEBCAM_INDEX", "0")), "rotation": 0, "mirror": False}


# ---- capture sources -----------------------------------------------------

class SourceCapture:
    """One capture thread per source; keeps only the latest frame."""

    def __init__(self, source_id, config):
        self.source_id = source_id
        self.config = config
        self.latest_frame = None
        self.latest_detect_frame = None
        self.latest_at = 0.0
        self.lock = threading.Lock()
        self.stop_event = threading.Event()
        self.thread = None
        self.frame_times = deque(maxlen=300)
        # One recognition per source, shared by every viewer.
        self.faces_wanted = 0
        self.tracker = IoUVoteTracker()
        self.process_lock = threading.Lock()
        self.detections = []
        self.last_processed_at = 0.0
        self.native_size = (0, 0)
        self.process_ms = 0.0
        self.settings = recognition_settings(config)
        self.process_ms_samples = deque(maxlen=300)

    def start(self):
        if self.thread is not None and self.thread.is_alive():
            return
        self.stop_event.clear()
        self.thread = threading.Thread(target=self._loop, daemon=True)
        self.thread.start()

    def stop(self):
        self.stop_event.set()
        thread = self.thread
        if thread is not None and thread.is_alive() and thread is not threading.current_thread():
            thread.join(timeout=3)

    def is_running(self):
        return self.thread is not None and self.thread.is_alive()

    def get_frame(self):
        with self.lock:
            return self.latest_frame, self.latest_at

    def is_open(self):
        return self.latest_frame is not None and (time.time() - self.latest_at) < 3.0

    def want_faces(self, on: bool) -> None:
        with self.lock:
            self.faces_wanted = max(0, self.faces_wanted + (1 if on else -1))

    def maybe_process(self) -> None:
        """Run the face pipeline at most once per PROCESS_INTERVAL,
        no matter how many clients are watching this source. Detection
        runs on the larger frame; boxes are scaled to the sent frame."""
        if self.faces_wanted <= 0 or models_error is not None:
            return
        if time.time() - self.last_processed_at < PROCESS_INTERVAL:
            return
        with self.process_lock:
            if time.time() - self.last_processed_at < PROCESS_INTERVAL:
                return
            with self.lock:
                hd_frame = self.latest_detect_frame
                send_frame = self.latest_frame
            if hd_frame is None or send_frame is None:
                return
            self.last_processed_at = time.time()
            started = time.time()
            detections = process_frame(hd_frame, True, self.tracker, True, settings=self.settings)
            self.process_ms = round((time.time() - started) * 1000, 1)
            self.process_ms_samples.append(self.process_ms)
            scale = send_frame.shape[1] / max(1, hd_frame.shape[1])
            if scale != 1.0:
                for d in detections:
                    d["box"] = [round(v * scale, 1) for v in d["box"]]
            self.detections = detections

    def get_detections(self):
        with self.lock:
            return list(self.detections)

    def diagnostics(self):
        with self.lock:
            native = self.native_size
            inference = self.latest_detect_frame.shape[1::-1] if self.latest_detect_frame is not None else (0, 0)
            preview = self.latest_frame.shape[1::-1] if self.latest_frame is not None else (0, 0)
        yunet_w = min(int(inference[0] or 0), int(self.settings.get("detect_width") or DETECT_WIDTH))
        yunet_h = int(round(int(inference[1] or 0) * yunet_w / int(inference[0]))) if inference[0] else 0
        samples = sorted(self.process_ms_samples)
        def percentile(pct):
            return samples[min(len(samples) - 1, int(len(samples) * pct))] if samples else 0.0
        return {
            "camera": list(native),
            "inference": list(inference),
            "yunet": [yunet_w, yunet_h],
            "preview": list(preview),
            "processMs": self.process_ms,
            "processMsP50": percentile(0.5),
            "processMsP95": percentile(0.95),
            "detectWidth": int(self.settings.get("detect_width") or DETECT_WIDTH),
            "minFaceWidth": int(self.settings.get("min_face_width") or MIN_FACE_WIDTH),
            "embeddings": getattr(self.tracker, "metrics", {}).get("embeddings", 0),
            "waiting": getattr(self.tracker, "metrics", {}).get("waiting", 0),
            "qualityRejected": getattr(self.tracker, "metrics", {}).get("quality_rejected", 0),
        }

    def fps(self):
        cutoff = time.time() - 2.0
        while self.frame_times and self.frame_times[0] < cutoff:
            self.frame_times.popleft()
        return round(len(self.frame_times) / 2.0, 1)

    def _loop(self):
        cap = None
        delay = 1.0
        try:
            while not self.stop_event.is_set():
                if cap is None or not cap.isOpened():
                    print(f"capture[{self.source_id}]: opening source (retry in {delay:.0f}s if it fails)", flush=True)
                    cap = open_capture(self.config)
                    if cap is None or not cap.isOpened():
                        if self.stop_event.wait(delay):
                            break
                        delay = min(delay * 2, 30.0)
                        continue
                ok, frame = cap.read()
                if not ok or frame is None:
                    cap.release()
                    cap = None
                    continue
                delay = 1.0
                native_h, native_w = frame.shape[:2]
                frame = transform_frame(frame, int(self.config.get("rotation", 0)), bool(self.config.get("mirror", False)))
                send_frame = frame
                if send_frame.shape[1] > MAX_WIDTH:
                    send_frame = cv2.resize(send_frame, (MAX_WIDTH, int(send_frame.shape[0] * MAX_WIDTH / send_frame.shape[1])))
                detect_frame = frame
                if detect_frame.shape[1] > DETECT_MAX_WIDTH:
                    detect_frame = cv2.resize(detect_frame, (DETECT_MAX_WIDTH, int(detect_frame.shape[0] * DETECT_MAX_WIDTH / detect_frame.shape[1])))
                with self.lock:
                    self.native_size = (native_w, native_h)
                    self.latest_frame = send_frame
                    self.latest_detect_frame = detect_frame
                    self.latest_at = time.time()
                self.frame_times.append(time.time())
        finally:
            if cap is not None:
                cap.release()
            with self.lock:
                self.latest_frame = None
                self.latest_detect_frame = None
                self.latest_at = 0.0
            print(f"capture[{self.source_id}]: released", flush=True)


RELEASE_DELAY = float(os.environ.get("CAMERA_RELEASE_DELAY", "10"))


class SourceManager:
    """Per-source lazy lifecycle: a source's device is opened on the
    first acquire() and released RELEASE_DELAY seconds after the last
    release(). register() alone never opens a device."""

    def __init__(self):
        self.sources: dict[str, SourceCapture] = {}
        self.lock = threading.Lock()
        self._clients: dict[str, int] = {}
        self._timers: dict[str, threading.Timer] = {}

    def register(self, source_id, config):
        old = None
        with self.lock:
            existing = self.sources.get(source_id)
            if existing is not None and existing.config == config:
                return existing
            old = existing
            source = SourceCapture(source_id, config)
            self.sources[source_id] = source
            self._clients.setdefault(source_id, 0)
        if old is not None:
            # Config changed: stop the old capture so its thread does
            # not keep holding the device under the replaced entry.
            old.stop()
        return source

    def get(self, source_id):
        with self.lock:
            return self.sources.get(source_id)

    def acquire(self, source_id):
        with self.lock:
            source = self.sources.get(source_id)
            if source is None:
                return None
            self._clients[source_id] = self._clients.get(source_id, 0) + 1
            timer = self._timers.pop(source_id, None)
            if timer is not None:
                timer.cancel()
        source.start()
        return source

    def release(self, source_id):
        with self.lock:
            count = self._clients.get(source_id, 0)
            if count <= 0:
                return
            self._clients[source_id] = count - 1
            if count - 1 > 0:
                return
            old_timer = self._timers.pop(source_id, None)
            if old_timer is not None:
                old_timer.cancel()
            timer = threading.Timer(RELEASE_DELAY, self._expire, args=(source_id,))
            timer.daemon = True
            self._timers[source_id] = timer
            timer.start()

    def _expire(self, source_id):
        with self.lock:
            if self._clients.get(source_id, 0) > 0:
                return
            self._timers.pop(source_id, None)
            source = self.sources.get(source_id)
        if source is not None:
            print(f"capture[{source_id}]: no clients for {RELEASE_DELAY:.0f}s, releasing camera", flush=True)
            source.stop()

    def stop_all(self):
        with self.lock:
            timers = list(self._timers.values())
            self._timers.clear()
            all_sources = list(self.sources.values())
        for timer in timers:
            timer.cancel()
        for source in all_sources:
            source.stop()


sources = SourceManager()


def _live_source_for(config):
    """A running source already holding this device, if any."""
    with sources.lock:
        candidates = list(sources.sources.values())
    for source in candidates:
        if not source.is_running():
            continue
        same_device = (
            source.config.get("type") == config.get("type")
            and source.config.get("url") == config.get("url")
            and source.config.get("webcam_index", 0) == config.get("webcam_index", 0)
        )
        if same_device:
            return source
    return None


def test_source(config, timeout_s=5.0):
    """Open a source briefly: report resolution/fps/preview or a readable reason."""
    if config.get("type") == "stream":
        ok_url, reason = validate_stream_url(config.get("url", ""))
        if not ok_url:
            return {"ok": False, "reason": reason, "width": None, "height": None, "fps": None, "previewFrame": None}
    live = _live_source_for(config)
    if live is not None:
        frame, _at = live.get_frame()
        if frame is None:
            # The live view holds the device but nothing arrives: probe
            # reachability (no second capture) and report the real cause.
            if config.get("type") == "stream":
                reason = preflight_stream(str(config.get("url") or ""))
                if reason:
                    return {"ok": False, "reason": reason, "width": None, "height": None, "fps": None, "previewFrame": None}
            return {"ok": False, "reason": "Camera is in use by the live view. No frames yet; wait a moment or stop the live view.", "width": None, "height": None, "fps": None, "previewFrame": None}
        ok_jpg, encoded = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
        height, width = frame.shape[:2]
        return {"ok": True, "reason": None, "width": int(width), "height": int(height), "fps": live.fps(), "previewFrame": base64.b64encode(encoded.tobytes()).decode() if ok_jpg else None}
    if config.get("type") == "stream":
        preflight_reason = preflight_stream(str(config.get("url") or ""))
        if preflight_reason:
            return {"ok": False, "reason": preflight_reason, "width": None, "height": None, "fps": None, "previewFrame": None}

    cap = open_capture(config)
    if cap is None or not cap.isOpened():
        reason = (
            "Host reachable and RTSP responded, but OpenCV could not open the stream. "
            "Codec hint: H.264 is recommended over H.265/HEVC."
        ) if config.get("type") == "stream" else (
            "Could not open the camera. Check that it is connected and not in use by another app."
        )
        return {"ok": False, "reason": reason, "width": None, "height": None, "fps": None, "previewFrame": None}

    deadline = time.time() + timeout_s
    timestamps = []
    preview = None
    width = height = None
    try:
        while time.time() < deadline:
            ok, frame = cap.read()
            if not ok or frame is None:
                time.sleep(0.05)
                continue
            timestamps.append(time.time())
            frame = transform_frame(frame, int(config.get("rotation", 0)), bool(config.get("mirror", False)))
            if preview is None:
                preview = frame.copy()
                height, width = frame.shape[:2]
            if len(timestamps) >= 10:
                break
    finally:
        cap.release()

    if preview is None:
        return {"ok": False, "reason": "Connected but no frames arrived within 5 seconds (invalid data or timeout). Check the codec (H.264), path (/stream1 vs /stream2), and credentials.", "width": None, "height": None, "fps": None, "previewFrame": None}

    fps = None
    if len(timestamps) >= 2:
        fps = round((len(timestamps) - 1) / max(0.001, timestamps[-1] - timestamps[0]), 1)
    ok_jpg, encoded = cv2.imencode(".jpg", preview, [cv2.IMWRITE_JPEG_QUALITY, 70])
    return {
        "ok": True,
        "reason": None,
        "width": int(width),
        "height": int(height),
        "fps": fps,
        "previewFrame": base64.b64encode(encoded.tobytes()).decode() if ok_jpg else None,
    }


# ---- gallery --------------------------------------------------------------

gallery: dict = {}
gallery_lock = threading.Lock()
processed_times = deque(maxlen=240)


def refresh_gallery():
    global gallery
    fetched = fetch_gallery()
    # None = fetch failed/invalid: keep the previous gallery. An empty
    # dict is a successful empty gallery and must clear recognition.
    if fetched is not None:
        with gallery_lock:
            gallery = fetched


def gallery_embeddings():
    with gallery_lock:
        return {uid: info["embedding"] for uid, info in gallery.items()}


def gallery_info(uid):
    with gallery_lock:
        info = gallery.get(str(uid)) if uid is not None else None
        return dict(info) if info else None


def default_source_open() -> bool:
    source = sources.get(DEFAULT_SOURCE_ID)
    return bool(source and source.is_open())


def _handle_signal(signum, frame):
    # Signal handlers run inside whatever the main thread is doing
    # (often an asyncio task), where raising SystemExit gets swallowed
    # by the event loop. Release explicitly, then exit the process.
    print(f"signal {signum}: releasing camera and shutting down", flush=True)
    sources.stop_all()
    os._exit(0)


encoded_lock = threading.Lock()
encoded_frame = None
encoded_b64 = None
PROCESS_INTERVAL = float(os.environ.get("FACE_PROCESS_INTERVAL", "0.2"))
# At most this many embeddings per processing cycle, round-robin across
# tracks needing a check, so a crowded frame never freezes the stream.
MAX_EMBEDS_PER_CYCLE = int(os.environ.get("FACE_MAX_EMBEDS_PER_CYCLE", "3"))
STREAM_FPS = max(1.0, float(os.environ.get("STREAM_FPS", "15")))


def frame_b64(frame):
    """JPEG + base64 for a frame, computed once and shared by all clients."""
    global encoded_frame, encoded_b64
    with encoded_lock:
        if encoded_frame is frame and encoded_b64 is not None:
            return encoded_b64
    ok, encoded = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
    value = base64.b64encode(encoded.tobytes()).decode() if ok else None
    with encoded_lock:
        encoded_frame = frame
        encoded_b64 = value
    return value


def fps_now() -> float:
    cutoff = time.time() - 2.0
    while processed_times and processed_times[0] < cutoff:
        processed_times.popleft()
    return len(processed_times) / 2.0


# ---- recognition pipeline ----------------------------------------------

def client_view(detections, can_see_identities: bool, diagnostics: bool):
    """Strip names and tuning data a client's token does not allow."""
    view = []
    for d in detections:
        item = {k: v for k, v in d.items() if k != "match" or diagnostics}
        if not can_see_identities and item.get("state") == "recognized":
            item["state"] = "unknown"
            item["identity"] = None
        view.append(item)
    return view


def _identity_for(uid):
    """Public identity payload for a confirmed track, or None when the
    gallery has no such user (caller then falls back to Unknown)."""
    if uid is None:
        return None
    info = gallery_info(uid)
    if not info:
        return None
    return {
        "displayId": info.get("display_id"),
        "name": info.get("full_name"),
        "program": info.get("program"),
        "department": info.get("department"),
    }


def _dedupe_same_identity(detections, tracker):
    """One person cannot appear twice in a frame: when two tracks confirm
    the same identity, only the higher-similarity track keeps the label;
    the other falls back to Checking for this frame (tracker vote state
    is left untouched)."""
    by_uid = {}
    for entry in detections:
        if entry.get("state") == "recognized" and entry.get("identity"):
            by_uid.setdefault(entry["identity"].get("displayId"), []).append(entry)
    for entries in by_uid.values():
        if len(entries) < 2:
            continue
        def keeper_key(entry):
            # Higher similarity wins; on a tie the track with the longer
            # confirmation history (more checks) is the established one.
            track = tracker.tracks.get(entry.get("trackId"))
            if track is None:
                return (-1.0, 0)
            score = track.last_score if track.last_score is not None else -1.0
            return (score, getattr(track, "checks", 0))
        keeper = max(entries, key=keeper_key)
        for entry in entries:
            if entry is not keeper:
                entry["state"] = "checking"
                entry["identity"] = None


def process_frame(frame, can_see_identities: bool, tracker: IoUVoteTracker, diagnostics: bool = False, settings=None):
    settings = settings or {}
    faces = detect_faces(frame, settings.get("detect_width"))
    roi = settings.get("roi")
    if roi:
        fh, fw = frame.shape[:2]
        x0, y0 = float(roi.get("x", 0)) * fw, float(roi.get("y", 0)) * fh
        x1, y1 = x0 + float(roi.get("w", 1)) * fw, y0 + float(roi.get("h", 1)) * fh
        faces = [f for f in faces
                 if x0 <= f["box"][0] + f["box"][2] / 2 <= x1 and y0 <= f["box"][1] + f["box"][3] / 2 <= y1]
    assignments = tracker.update([f["box"] for f in faces])
    # Quality first, then longest-waiting track: a blurry face must not
    # consume an embedding slot while a good face waits, and detector
    # ordering must not starve a persistent track.
    assessments = [assess_quality(frame, face, settings) for face in faces]
    waiting = [
        track_id for position, (track_id, need_check) in enumerate(assignments)
        if need_check and assessments[position][0]
    ]
    waiting.sort(key=lambda tid: (-tracker.tracks[tid].since_check, tid))
    embed_tids = set(waiting[:MAX_EMBEDS_PER_CYCLE]) if MAX_EMBEDS_PER_CYCLE > 0 else set()
    metrics = getattr(tracker, "metrics", None)
    if metrics is None:
        metrics = {"embeddings": 0, "quality_rejected": 0, "waiting": 0}
        tracker.metrics = metrics
    metrics["waiting"] = max(0, len(waiting) - len(embed_tids))
    detections = []
    gallery_snapshot = None
    for position, (face, (track_id, need_check)) in enumerate(zip(faces, assignments)):
        ok, quality_reason, quality = assessments[position]
        match = None
        if need_check and models_error is None:
            if not ok:
                # Quality rejection casts no vote: only real embedded
                # checks may advance or break a 3-of-5 sequence. The
                # track keeps needing a check (since_check is untouched),
                # so the first good frame embeds immediately instead of
                # waiting out a recheck interval. Metrics still count it.
                metrics["quality_rejected"] += 1
            elif track_id in embed_tids:
                if gallery_snapshot is None:
                    gallery_snapshot = gallery_embeddings()
                embedding = embed_face(frame, face)
                match = best_match(embedding, gallery_snapshot, COSINE_THRESHOLD, MARGIN)
                tracker.record_candidate(track_id, match["user_id"], score=match.get("score"))
                metrics["embeddings"] += 1
            # else: quality-approved but waiting for a slot. No candidate
            # is recorded, so since_check keeps growing and this track
            # wins priority in a later cycle.
        state, uid = tracker.state(track_id)
        identity = _identity_for(uid) if can_see_identities else None
        if state == "recognized" and identity is None:
            state = "unknown"  # no gallery entry or no identity permission
        entry = {
            "box": [round(v, 1) for v in face["box"]],
            "trackId": track_id,
            "state": state,
            "identity": identity,
            "tooFar": (not ok) and quality["width"] < int(settings.get("min_face_width") or MIN_FACE_WIDTH),
            "quality": {**quality, "ok": ok, "reason": quality_reason},
        }
        if diagnostics and match is not None:
            entry["match"] = {
                "score": None if match["score"] is None else round(match["score"], 4),
                "margin": None if match.get("margin") is None else round(match["margin"], 4),
                "second": None if match["second_score"] is None else round(match["second_score"], 4),
            }
        detections.append(entry)

    # Tracks kept alive by Kalman prediction across 1-2 missed detections.
    for track_id, box in tracker.coasted():
        state, uid = tracker.state(track_id)
        identity = _identity_for(uid) if can_see_identities else None
        if state == "recognized" and identity is None:
            state = "unknown"
        detections.append({"box": [round(v, 1) for v in box], "trackId": track_id, "state": state, "identity": identity, "coasted": True})

    _dedupe_same_identity(detections, tracker)
    processed_times.append(time.time())
    return detections


# ---- HTTP: /health, /embed, /sources/* ------------------------------------

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # client went away; the work (gallery reload etc.) already ran

    def _body_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b""
        try:
            return json.loads(raw or b"{}")
        except Exception:
            return {}

    def do_GET(self):
        if self.path == "/health":
            with sources.lock:
                source_list = [
                    {"id": sid, "cameraOpen": src.is_open(), "fps": src.fps()}
                    for sid, src in sources.sources.items()
                ]
            self._send(200, {
                "status": "ok" if models_error is None else "degraded",
                "modelsLoaded": models_error is None,
                "modelsError": models_error,
                "galleryCount": len(gallery_embeddings()),
                "cameraOpen": default_source_open(),
                "fps": round(fps_now(), 1),
                "sources": source_list,
            })
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path == "/sources/open":
            config = self._body_json()
            source_id = str(config.get("source_id") or DEFAULT_SOURCE_ID)
            source_type = config.get("type", "webcam")
            if source_type == "stream":
                ok_url, reason = validate_stream_url(config.get("url", ""))
                if not ok_url:
                    self._send(422, {"ok": False, "reason": reason})
                    return
            sources.register(source_id, {
                "type": source_type,
                "url": config.get("url"),
                "webcam_index": config.get("webcam_index", 0),
                "rotation": int(config.get("rotation", 0)),
                "mirror": bool(config.get("mirror", False)),
            })
            print(f"sources: registered {source_id} ({source_type})", flush=True)
            self._send(200, {"ok": True, "source_id": source_id})
            return

        if self.path == "/sources/test":
            config = self._body_json()
            print(f"sources/test: type={config.get('type')} rotation={config.get('rotation')} mirror={config.get('mirror')}", flush=True)
            self._send(200, test_source({
                "type": config.get("type", "webcam"),
                "url": config.get("url"),
                "webcam_index": config.get("webcam_index", 0),
                "rotation": int(config.get("rotation", 0)),
                "mirror": bool(config.get("mirror", False)),
            }))
            return

        if self.path == "/reload-gallery":
            self._body_json()
            refresh_gallery()
            self._send(200, {"galleryCount": len(gallery_embeddings())})
            return

        parsed_path = urlparse(self.path)
        if parsed_path.path == "/embed":
            length = int(self.headers.get("Content-Length", "0"))
            data = self.rfile.read(length) if length > 0 else b""
            pose = (parse_qs(parsed_path.query).get("pose") or ["front"])[0]
            if models_error:
                self._send(503, {"ok": False, "embedding": None, "quality": {}, "reason": models_error})
                return
            ok, embedding, quality, reason = embed_jpeg(data, pose)
            print(f"embed: pose={pose} ok={ok} quality={quality} reason={reason}", flush=True)
            self._send(200, {
                "ok": ok,
                "embedding": [round(float(v), 6) for v in embedding] if embedding is not None else None,
                "quality": quality,
                "reason": reason,
            })
            return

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


def wants_frames(query):
    """False only when the client explicitly asks for detections-only
    (frames=0): used by gateway/HLS tiles that already show video and
    only need JSON detections, saving JPEG bandwidth."""
    return (query.get("frames") or ["1"])[0] != "0"


async def ws_handler(ws):
    try:
        path = ws.request.path
    except Exception:
        path = getattr(ws, "path", "/stream")
    query = parse_qs(urlparse(path).query)
    token = (query.get("token") or [""])[0]
    source_id = (query.get("source") or [DEFAULT_SOURCE_ID])[0]
    valid, can_see = verify_token(token)
    if IDENTITY_SECRET and not valid:
        await ws.close(code=4401, reason="invalid or missing token")
        return
    if not IDENTITY_SECRET:
        can_see = False
    diagnostics = (query.get("diagnostics") or ["0"])[0] == "1" and can_see
    wants_faces = (query.get("faces") or ["1"])[0] == "1"
    send_frames = wants_frames(query)
    sources.acquire(source_id)
    source_for_faces = sources.get(source_id)
    if wants_faces and source_for_faces is not None:
        source_for_faces.want_faces(True)
    print(f"ws: client connected source={source_id} (identities={'yes' if can_see else 'no'})", flush=True)
    process_task = None
    try:
        last_seen_frame = None
        interval = 1.0 / STREAM_FPS
        while True:
            tick = time.time()
            source = sources.get(source_id)
            if source is None:
                await ws.send(json.dumps({
                    "type": "status", "cameraOpen": False, "source": source_id,
                    "message": f"Source '{source_id}' is not open. Open it from camera settings first.",
                    "detections": [],
                }))
                await asyncio.sleep(0.5)
                continue
            frame, _at = source.get_frame()
            if frame is not None and frame is not last_seen_frame and models_error is None:
                last_seen_frame = frame
                detections = []
                if wants_faces:
                    # Never let face work slow the video: run it in the
                    # background and keep sending the latest detections.
                    if process_task is None or process_task.done():
                        process_task = asyncio.create_task(asyncio.to_thread(source.maybe_process))
                    detections = client_view(source.get_detections(), can_see, diagnostics)
                await ws.send(json.dumps({
                    "type": "frame",
                    "source": source_id,
                    "width": int(frame.shape[1]),
                    "height": int(frame.shape[0]),
                    "cameraOpen": source.is_open(),
                    "fps": round(fps_now(), 1),
                    "frame": frame_b64(frame) if send_frames else None,
                    "detections": detections,
                    **({"diag": source.diagnostics()} if diagnostics else {}),
                }))
            elif frame is None or not source.is_open():
                await ws.send(json.dumps({
                    "type": "status", "cameraOpen": False, "source": source_id,
                    "message": "Camera offline. Waiting for frames.",
                    "detections": [],
                }))
            await asyncio.sleep(max(0.0, interval - (time.time() - tick)))
    except Exception:
        pass
    finally:
        final_source = sources.get(source_id)
        if wants_faces and final_source is not None:
            final_source.want_faces(False)
        sources.release(source_id)
        print("ws: client disconnected", flush=True)


def gallery_refresh_loop():
    while True:
        time.sleep(30)
        refresh_gallery()


def main():
    load_models()
    refresh_gallery()
    sources.register(DEFAULT_SOURCE_ID, default_source_config())
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)
    atexit.register(sources.stop_all)
    threading.Thread(target=gallery_refresh_loop, daemon=True).start()
    threading.Thread(
        target=lambda: ThreadingHTTPServer(("127.0.0.1", HTTP_PORT), Handler).serve_forever(),
        daemon=True,
    ).start()
    print(f"http on 127.0.0.1:{HTTP_PORT} (/health, /embed, /sources/*); ws on 127.0.0.1:{WS_PORT} (/stream)", flush=True)

    async def run():
        from websockets.asyncio.server import serve

        async with serve(ws_handler, "127.0.0.1", WS_PORT, max_size=8 * 1024 * 1024):
            await asyncio.Future()  # serve forever

    try:
        asyncio.run(run())
    finally:
        sources.stop_all()


if __name__ == "__main__":
    main()
