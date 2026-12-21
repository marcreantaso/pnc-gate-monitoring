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
MIN_SHARPNESS = 30.0
MIN_BRIGHTNESS = 40.0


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


def quality_gate(width, sharpness, frontal, min_width=MIN_FACE_WIDTH, min_sharpness=MIN_SHARPNESS, brightness=None, min_brightness=MIN_BRIGHTNESS):
    if width < min_width:
        return False, f"face too small ({int(width)}px, need {min_width}px) — move closer"
    if sharpness < min_sharpness:
        return False, "face image too blurry — hold still"
    if not frontal:
        return False, "face not frontal — look at the camera"
    if brightness is not None and brightness < min_brightness:
        return False, f"face too dark ({int(brightness)}, need {int(min_brightness)}) — add light"
    return True, None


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


class _Track:
    __slots__ = ("box", "last_frame", "confirmed", "candidates", "pending_id", "pending_count", "checks", "since_check", "last_candidate", "kalman")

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


class IoUVoteTracker:
    """IoU track assignment + 3-of-5 identity voting with hysteresis.

    A label appears only after the same identity wins 3 of the last 5
    checks of a track. Once confirmed it holds until a different
    identity wins 3 consecutive checks.
    """

    def __init__(self, iou_threshold=0.3, expire_frames=30, recheck_unconfirmed=5, recheck_confirmed=10):
        self.iou_threshold = iou_threshold
        self.expire_frames = expire_frames
        self.recheck_unconfirmed = recheck_unconfirmed
        self.recheck_confirmed = recheck_confirmed
        self.tracks: dict[int, _Track] = {}
        self.next_id = 1
        self.frame = 0

    def update(self, boxes):
        """Assign each box (x, y, w, h) a track id; flag tracks needing a recognition check."""
        self.frame += 1
        for tid in [tid for tid, t in self.tracks.items() if self.frame - t.last_frame > self.expire_frames]:
            del self.tracks[tid]

        assignments = []
        used = set()
        for box in boxes:
            best_id, best_iou = None, self.iou_threshold
            for tid, track in self.tracks.items():
                if tid in used:
                    continue
                score = iou(box, track.box)
                if score > best_iou:
                    best_id, best_iou = tid, score
            if best_id is None:
                best_id = self.next_id
                self.next_id += 1
                self.tracks[best_id] = _Track(box, self.frame)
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

    def record_candidate(self, track_id, user_id):
        track = self.tracks.get(track_id)
        if track is None:
            return
        track.checks += 1
        track.since_check = 0
        track.last_candidate = user_id
        if track.confirmed is None:
            track.candidates.append(user_id)
            if user_id is not None and list(track.candidates).count(user_id) >= 3:
                track.confirmed = user_id
                track.pending_id = None
                track.pending_count = 0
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
