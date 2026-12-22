"""Pure matching/tracking logic for the OpenCV face service.

No camera or model access here: everything operates on boxes and
128-dim embeddings so the rules (threshold, margin, 3-of-5 voting,
IoU tracking, quality gates) are unit-testable without hardware.
"""

from collections import deque

import numpy as np

DEFAULT_THRESHOLD = 0.45
DEFAULT_MARGIN = 0.08
MIN_FACE_WIDTH = 80
MIN_FACE_HEIGHT = 80
MIN_SHARPNESS = 30.0
MIN_BRIGHTNESS = 40.0
# Matches the YuNet score threshold the detector is created with in
# server.load_models(); kept here so the gate is explicit and testable.
MIN_DETECTION_SCORE = 0.6


def cosine(a, b) -> float:
    a = np.asarray(a, dtype=np.float64)
    b = np.asarray(b, dtype=np.float64)
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom <= 0:
        return -1.0
    return float(np.dot(a, b) / denom)


def normalize(vector):
    v = np.asarray(vector, dtype=np.float64)
    norm = float(np.linalg.norm(v))
    return v / norm if norm > 0 else v


def best_match(embedding, gallery: dict, threshold=DEFAULT_THRESHOLD, margin=DEFAULT_MARGIN):
    """Gallery maps user_id -> embedding. Returns the best identity only
    when it clears the threshold AND beats the runner-up by the margin;
    otherwise the face is Unknown (never a guess)."""
    if not gallery or embedding is None:
        return {"status": "unknown", "user_id": None, "score": None, "second_score": None}

    scored = sorted(
        ((cosine(embedding, emb), uid) for uid, emb in gallery.items()),
        key=lambda item: item[0],
        reverse=True,
    )
    best_score, best_id = scored[0]
    second_score = scored[1][0] if len(scored) > 1 else None

    gap = None if second_score is None else best_score - second_score
    if best_score < threshold:
        return {"status": "unknown", "user_id": None, "score": best_score, "second_score": second_score, "margin": gap}
    if second_score is not None and gap < margin:
        return {"status": "unknown", "user_id": None, "score": best_score, "second_score": second_score, "margin": gap}
    return {"status": "matched", "user_id": best_id, "score": best_score, "second_score": second_score, "margin": gap}


def laplacian_sharpness(gray) -> float:
    if gray is None or gray.size == 0:
        return 0.0
    import cv2

    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def frontal_ok(landmarks, width) -> bool:
    """YuNet landmarks: right eye, left eye, nose, right mouth, left mouth.
    Frontal enough when the eyes are level and the nose sits between them."""
    if landmarks is None or len(landmarks) < 3 or width <= 0:
        return False
    right_eye, left_eye, nose = landmarks[0], landmarks[1], landmarks[2]
    if abs(float(right_eye[1]) - float(left_eye[1])) > 0.15 * width:
        return False
    lo, hi = sorted([float(right_eye[0]), float(left_eye[0])])
    return lo - 0.1 * width <= float(nose[0]) <= hi + 0.1 * width


def pose_metrics(landmarks, width):
    """Measured pose proxies from YuNet landmarks (right eye, left eye,
    nose, right mouth, left mouth).

    yaw: nose offset from the eye midpoint, normalized by eye distance
    (near 0 frontal, approaching +-0.5 in profile). roll: eye-line tilt,
    normalized by eye distance. Recorded for diagnostics/evaluation;
    the frontal gate itself remains frontal_ok() above."""
    if landmarks is None or len(landmarks) < 3 or width <= 0:
        return {"yaw": None, "roll": None, "eyeDistanceRatio": None}
    right_eye, left_eye, nose = landmarks[0], landmarks[1], landmarks[2]
    eye_distance = abs(float(left_eye[0]) - float(right_eye[0]))
    if eye_distance <= 0:
        return {"yaw": None, "roll": None, "eyeDistanceRatio": None}
    midpoint_x = (float(right_eye[0]) + float(left_eye[0])) / 2.0
    return {
        "yaw": round((float(nose[0]) - midpoint_x) / eye_distance, 3),
        "roll": round(abs(float(right_eye[1]) - float(left_eye[1])) / eye_distance, 3),
        "eyeDistanceRatio": round(eye_distance / float(width), 3),
    }


def landmarks_inside_box(landmarks, box) -> bool:
    """All five landmarks inside the face box (10% tolerance). A landmark
    outside the box means the detected box does not cleanly contain the
    face features — treated as partially obstructed/truncated evidence,
    not as a true occlusion detector."""
    if landmarks is None or len(landmarks) < 5:
        return False
    x, y, w, h = [float(v) for v in box]
    tol_x, tol_y = 0.1 * w, 0.1 * h
    for px, py in landmarks[:5]:
        if not (x - tol_x <= float(px) <= x + w + tol_x and y - tol_y <= float(py) <= y + h + tol_y):
            return False
    return True


def quality_assessment(width, sharpness, frontal, min_width=MIN_FACE_WIDTH, min_sharpness=MIN_SHARPNESS,
                       brightness=None, min_brightness=MIN_BRIGHTNESS, height=None,
                       min_height=MIN_FACE_HEIGHT, score=None, min_score=MIN_DETECTION_SCORE,
                       outside_frame=False, landmarks_inside=True):
    """Single source of truth for quality rejection. Returns a dict with
    ok, a human-readable reason, and a machine-readable reason_code so
    diagnostics, enrollment and evaluation all report the same cause."""
    height_px = int(height) if height is not None else 0
    brightness_val = int(brightness) if brightness is not None else 0
    score_val = float(score) if score is not None else 0.0
    checks = [
        ("partially_outside_frame", outside_frame,
         "face partially outside frame — center face in view"),
        ("too_small", width < min_width,
         f"face too small ({int(width)}px, need {min_width}px) — move closer"),
        ("too_small", height is not None and height < min_height,
         f"face too small ({height_px}px high, need {min_height}px) — move closer"),
        ("low_detector_confidence", score is not None and score < min_score,
         f"face detection confidence too low ({score_val:.2f}, need {min_score:.2f})"),
        ("blurry", sharpness < min_sharpness,
         "face image too blurry — hold still"),
        ("too_dark", brightness is not None and brightness < min_brightness,
         f"face too dark ({brightness_val}, need {int(min_brightness)}) — add light"),
        ("not_frontal", not frontal,
         "face not frontal — look at the camera"),
        ("partially_obstructed", not landmarks_inside,
         "face partially obstructed — all facial features must be visible"),
    ]
    for code, failed, reason in checks:
        if failed:
            return {"ok": False, "reason": reason, "reason_code": code}
    return {"ok": True, "reason": None, "reason_code": "acceptable"}


def quality_gate(width, sharpness, frontal, min_width=MIN_FACE_WIDTH, min_sharpness=MIN_SHARPNESS, brightness=None, min_brightness=MIN_BRIGHTNESS, **extra):
    """Backwards-compatible (ok, reason) wrapper over quality_assessment."""
    result = quality_assessment(width, sharpness, frontal, min_width=min_width,
                                min_sharpness=min_sharpness, brightness=brightness,
                                min_brightness=min_brightness, **extra)
    return result["ok"], result["reason"]


def iou(a, b) -> float:
    ax, ay, aw, ah = [float(v) for v in a[:4]]
    bx, by, bw, bh = [float(v) for v in b[:4]]
    x1, y1 = max(ax, bx), max(ay, by)
    x2, y2 = min(ax + aw, bx + bw), min(ay + ah, by + bh)
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    union = aw * ah + bw * bh - inter
    return inter / union if union > 0 else 0.0


class _KalmanBox:
    """Constant-velocity Kalman filter over (x, y, w, h) so boxes stop jittering."""

    def __init__(self, box):
        import cv2

        self.kf = cv2.KalmanFilter(8, 4)
        self.kf.measurementMatrix = np.eye(4, 8, dtype=np.float32)
        self.kf.transitionMatrix = np.eye(8, dtype=np.float32)
        for i in range(4):
            self.kf.transitionMatrix[i, i + 4] = 1.0
        self.kf.processNoiseCov = np.eye(8, dtype=np.float32) * 0.03
        self.kf.measurementNoiseCov = np.eye(4, dtype=np.float32) * 0.5
        self.kf.errorCovPost = np.eye(8, dtype=np.float32)
        state = np.zeros((8, 1), dtype=np.float32)
        state[:4, 0] = np.asarray(box, dtype=np.float32)
        self.kf.statePost = state  # whole-array assign: slice mutation is discarded
        self.missed = 0

    def correct(self, box):
        # Full KF cycle: predict() fills statePre, correct() fuses the
        # measurement into statePost. Calling correct() without a prior
        # predict() zeroes the state (OpenCV uses statePre as the prior).
        self.missed = 0
        self.kf.predict()
        self.kf.correct(np.asarray(box, dtype=np.float32).reshape(4, 1))
        return self.current()

    def predict(self):
        self.missed += 1
        self.kf.predict()
        return self.current()

    def current(self):
        x, y, w, h = [float(v) for v in self.kf.statePost[:4, 0]]
        return [x, y, max(1.0, w), max(1.0, h)]

    def predicted(self):
        """Next-step box from current state + velocity, without mutating
        the filter (predict() would advance missed-frame bookkeeping).
        Association scores against this so two people crossing keep
        their tracks by motion continuity, not just last position."""
        s = [float(v) for v in self.kf.statePost.flatten()]
        return [s[0] + s[4], s[1] + s[5], max(1.0, s[2] + s[6]), max(1.0, s[3] + s[7])]


class _Track:
    __slots__ = ("box", "last_frame", "confirmed", "candidates", "pending_id", "pending_count", "checks", "since_check", "last_candidate", "last_score", "confirmed_frame", "last_positive_frame", "unknown_streak", "kalman")

    def __init__(self, box, frame):
        self.box = box
        self.kalman = _KalmanBox(box)
        self.last_frame = frame
        self.confirmed = None
        self.candidates = deque(maxlen=5)
        self.pending_id = None
        self.pending_count = 0
        self.checks = 0
        self.since_check = 999
        self.last_candidate = None
        self.last_score = None
        self.confirmed_frame = None
        self.last_positive_frame = None
        self.unknown_streak = 0


class IoUVoteTracker:
    """IoU track assignment + 3-of-5 identity voting with hysteresis.

    A label appears only after the same identity wins 3 of the last 5
    checks of a track. Once confirmed it holds until a different
    identity wins 3 consecutive checks.
    """

    def __init__(self, iou_threshold=0.3, expire_frames=30, recheck_unconfirmed=5, recheck_confirmed=10, unknown_expiry_checks=5):
        self.iou_threshold = iou_threshold
        self.expire_frames = expire_frames
        self.recheck_unconfirmed = recheck_unconfirmed
        self.recheck_confirmed = recheck_confirmed
        self.unknown_expiry_checks = unknown_expiry_checks
        self.tracks: dict[int, _Track] = {}
        self.next_id = 1
        self.frame = 0
        self.embed_cursor = 0  # round-robin start for capped embedding cycles

    def update(self, boxes):
        """Assign each box (x, y, w, h) a track id; flag tracks needing a recognition check."""
        self.frame += 1
        for tid in [tid for tid, t in self.tracks.items() if self.frame - t.last_frame > self.expire_frames]:
            del self.tracks[tid]

        assignments = []
        used = set()
        # Global greedy by IoU against each track's velocity-predicted box:
        # detector order must not let the first box steal a track, and at a
        # crossing the predicted (motion-continued) position disambiguates
        # people whose last smoothed boxes nearly coincide.
        pairs = []
        for idx, box in enumerate(boxes):
            for tid, track in self.tracks.items():
                score = iou(box, track.kalman.predicted())
                if score > self.iou_threshold:
                    pairs.append((score, idx, tid))
        pairs.sort(reverse=True)
        box_track = {}
        for _score, idx, tid in pairs:
            if idx in box_track or tid in used:
                continue
            box_track[idx] = tid
            used.add(tid)
        for idx, box in enumerate(boxes):
            best_id = box_track.get(idx)
            if best_id is None:
                best_id = self.next_id
                self.next_id += 1
                self.tracks[best_id] = _Track(box, self.frame)
                used.add(best_id)
            track = self.tracks[best_id]
            track.box = track.kalman.correct(box)
            track.last_frame = self.frame
            track.since_check += 1
            used.add(best_id)
            limit = self.recheck_confirmed if track.confirmed is not None else self.recheck_unconfirmed
            assignments.append((best_id, track.since_check >= limit))
        self._coasted = []
        used_ids = {tid for tid, _ in assignments}
        for tid, track in self.tracks.items():
            if tid in used_ids:
                continue
            predicted = track.kalman.predict()
            if track.kalman.missed <= 2:
                track.box = predicted
                self._coasted.append((tid, predicted))
        return assignments

    def coasted(self):
        """Tracks shown from Kalman prediction after 1-2 missed detections."""
        return getattr(self, "_coasted", [])

    def record_candidate(self, track_id, user_id, score=None):
        track = self.tracks.get(track_id)
        if track is None:
            return
        track.checks += 1
        track.since_check = 0
        track.last_candidate = user_id
        if user_id is not None:
            track.last_positive_frame = self.frame
            track.unknown_streak = 0
            if score is not None:
                track.last_score = float(score)
        if track.confirmed is None:
            track.candidates.append(user_id)
            if user_id is not None and list(track.candidates).count(user_id) >= 3:
                track.confirmed = user_id
                track.confirmed_frame = self.frame
                track.pending_id = None
                track.pending_count = 0
        elif user_id is None:
            # Unknown interrupts any pending switch and counts toward
            # expiring the confirmed label: repeated Unknown evidence
            # must not keep showing a stale green identity forever.
            track.pending_id = None
            track.pending_count = 0
            track.unknown_streak += 1
            if track.unknown_streak >= self.unknown_expiry_checks:
                track.confirmed = None
                track.confirmed_frame = None
                track.last_score = None
                track.candidates = deque(maxlen=5)
        elif user_id == track.confirmed:
            track.pending_id = None
            track.pending_count = 0
        elif user_id is not None:
            if track.pending_id == user_id:
                track.pending_count += 1
            else:
                track.pending_id = user_id
                track.pending_count = 1
            if track.pending_count >= 3:
                track.confirmed = user_id
                track.confirmed_frame = self.frame
                track.candidates = deque([user_id] * 3, maxlen=5)
                track.pending_id = None
                track.pending_count = 0

    def state(self, track_id):
        track = self.tracks.get(track_id)
        if track is None:
            return "unknown", None
        if track.confirmed is not None:
            return "recognized", track.confirmed
        if track.checks >= 1 and track.last_candidate is None:
            return "unknown", None
        return "checking", None
