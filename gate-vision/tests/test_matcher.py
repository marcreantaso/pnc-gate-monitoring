import numpy as np
import pytest

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from matcher import IoUVoteTracker, best_match, cosine, frontal_ok, landmarks_inside_box, iou, normalize, pose_metrics, quality_assessment, quality_gate


def vec(seed):
    rng = np.random.default_rng(seed)
    return normalize(rng.normal(size=128))


def test_cosine_identical_and_orthogonal():
    a = vec(1)
    assert cosine(a, a) == pytest.approx(1.0)
    assert cosine(a, vec(2)) == pytest.approx(0.0, abs=0.25)
    assert cosine(a, -a) == pytest.approx(-1.0)


def test_best_match_threshold_and_margin():
    gallery = {"u1": vec(1), "u2": vec(2)}
    hit = best_match(vec(1), gallery, threshold=0.45, margin=0.08)
    assert hit["status"] == "matched" and hit["user_id"] == "u1"

    # Below threshold -> Unknown, never a guess.
    miss = best_match(vec(99), gallery, threshold=0.45, margin=0.08)
    assert miss["status"] == "unknown"

    # Two near-identical gallery entries -> margin fails -> Unknown.
    near = {"u1": vec(1), "u2": normalize(vec(1) + vec(7) * 0.01)}
    ambiguous = best_match(vec(1), near, threshold=0.45, margin=0.08)
    assert ambiguous["status"] == "unknown"

    assert best_match(vec(1), {}, 0.45, 0.08)["status"] == "unknown"


def test_quality_gate():
    assert quality_gate(120, 100.0, True)[0] is True
    assert quality_gate(40, 100.0, True)[1].startswith("face too small")
    assert quality_gate(120, 1.0, True)[1].startswith("face image too blurry")
    assert quality_gate(120, 100.0, False)[1].startswith("face not frontal")


def test_quality_assessment_reason_codes():
    ok = dict(width=120, height=120, sharpness=100.0, frontal=True, brightness=120, score=0.9)
    assert quality_assessment(**ok) == {"ok": True, "reason": None, "reason_code": "acceptable"}
    cases = [
        ({"outside_frame": True}, "partially_outside_frame"),
        ({"width": 40}, "too_small"),
        ({"height": 40}, "too_small"),
        ({"score": 0.3}, "low_detector_confidence"),
        ({"sharpness": 1.0}, "blurry"),
        ({"brightness": 5}, "too_dark"),
        ({"frontal": False}, "not_frontal"),
        ({"landmarks_inside": False}, "partially_obstructed"),
    ]
    for override, code in cases:
        result = quality_assessment(**{**ok, **override})
        assert result["ok"] is False and result["reason_code"] == code, override
        assert result["reason"]  # human-readable reason always present on rejection


def test_quality_gate_wrapper_keeps_old_signature():
    # Old callers unpack a 2-tuple and match on the message text.
    assert quality_gate(120, 100.0, True, height=120, score=0.9)[0] is True
    assert "too small" in quality_gate(120, 100.0, True, height=40)[1]
    assert "confidence" in quality_gate(120, 100.0, True, score=0.3)[1]
    assert "outside frame" in quality_gate(120, 100.0, True, outside_frame=True)[1]


def test_pose_metrics_and_landmarks_inside():
    level = [[30, 40], [70, 42], [50, 60], [35, 85], [65, 85]]
    metrics = pose_metrics(level, 100)
    assert metrics["yaw"] == pytest.approx(0.0, abs=0.03)
    assert metrics["eyeDistanceRatio"] == pytest.approx(0.4)
    profile = [[30, 40], [70, 42], [68, 60], [35, 85], [65, 85]]
    assert abs(pose_metrics(profile, 100)["yaw"]) > 0.3
    assert pose_metrics(None, 100)["yaw"] is None
    assert landmarks_inside_box(level, [20, 30, 60, 70]) is True
    assert landmarks_inside_box([[500, 500]] + level[1:], [20, 30, 60, 70]) is False


def test_assess_quality_on_synthetic_frame():
    import server  # noqa: PLC0415 - heavy import kept out of module import time

    rng = np.random.default_rng(7)
    frame = rng.integers(80, 180, size=(200, 200, 3), dtype=np.uint8)
    face = {"box": [50, 50, 100, 100], "score": 0.9,
            "landmarks": [[80, 80], [120, 82], [100, 100], [85, 125], [115, 125]]}
    ok, reason, quality = server.assess_quality(frame, face)
    assert ok is True and reason is None and quality["reasonCode"] == "acceptable"
    assert quality["yaw"] == pytest.approx(0.0, abs=0.03)

    edge = {**face, "box": [-10, 50, 100, 100]}
    ok, _reason, quality = server.assess_quality(frame, edge)
    assert ok is False and quality["reasonCode"] == "partially_outside_frame"
    assert quality["outsideFrame"] is True


def test_embed_jpeg_rejects_zero_or_multiple_faces(monkeypatch):
    import cv2
    import server  # noqa: PLC0415

    rng = np.random.default_rng(11)
    frame = rng.integers(80, 180, size=(120, 120, 3), dtype=np.uint8)
    ok_enc, buf = cv2.imencode(".jpg", frame)
    assert ok_enc
    face = {"box": [10, 10, 100, 100], "score": 0.9,
            "landmarks": [[40, 40], [80, 42], [60, 60], [45, 85], [75, 85]]}

    monkeypatch.setattr(server, "detect_faces", lambda _frame: [])
    ok, embedding, quality, reason = server.embed_jpeg(buf.tobytes())
    assert ok is False and embedding is None and quality["reasonCode"] == "no_face_detected"

    monkeypatch.setattr(server, "detect_faces", lambda _frame: [face, face])
    ok, embedding, quality, reason = server.embed_jpeg(buf.tobytes())
    assert ok is False and embedding is None
    assert quality == {"reasonCode": "multiple_faces_detected", "faceCount": 2}
    assert "Multiple faces" in reason


def test_frontal_ok():
    level = [[30, 40], [70, 42], [50, 60], [35, 85], [65, 85]]
    tilted = [[30, 40], [70, 20], [50, 60], [35, 85], [65, 85]]
    assert frontal_ok(level, 100) is True
    assert frontal_ok(tilted, 100) is False


def test_iou():
    assert iou([0, 0, 10, 10], [0, 0, 10, 10]) == pytest.approx(1.0)
    assert iou([0, 0, 10, 10], [100, 100, 10, 10]) == 0.0
    assert iou([0, 0, 10, 10], [5, 0, 10, 10]) == pytest.approx(1 / 3)


def run_frames(tracker, boxes_per_frame, candidates):
    """Simulate the server loop: candidates maps frame idx -> candidate id or None."""
    states = []
    for idx, boxes in enumerate(boxes_per_frame):
        assignments = tracker.update(boxes)
        for track_id, need_check in assignments:
            if need_check and idx in candidates:
                tracker.record_candidate(track_id, candidates[idx])
        states.append([tracker.state(tid) for tid, _ in assignments])
    return states


def test_tracker_assigns_stable_ids_by_iou():
    tracker = IoUVoteTracker()
    first = tracker.update([[0, 0, 100, 100], [300, 0, 100, 100]])
    second = tracker.update([[5, 0, 100, 100], [305, 0, 100, 100]])
    assert [t for t, _ in first] == [t for t, _ in second]
    assert first[0][0] != first[1][0]


def test_three_of_five_voting_before_label_shown():
    tracker = IoUVoteTracker()
    # Checks happen on frames 0,3,6,... (recheck_unconfirmed=3).
    boxes = [[[0, 0, 100, 100]]] * 10
    candidates = {0: "u1", 3: "u1", 6: "other", 9: "u1"}
    states = run_frames(tracker, boxes, candidates)
    assert states[0][0][0] == "checking"
    assert states[3][0][0] == "checking"  # only 2 of last 5 so far
    assert states[6][0][0] == "checking"  # mixed votes
    assert states[9][0] == ("recognized", "u1")  # 3 of last 5 wins


def test_unknown_after_first_failed_check():
    tracker = IoUVoteTracker()
    states = run_frames(tracker, [[[0, 0, 100, 100]]] * 3, {0: None})
    assert states[0][0][0] == "unknown"


def test_identity_switch_needs_three_consecutive():
    tracker = IoUVoteTracker()
    # Unconfirmed checks at 0,3,6 confirm u1; confirmed rechecks every
    # 10 frames after that: 16,26,36,46,56,66.
    boxes = [[[0, 0, 100, 100]]] * 70
    candidates = {0: "u1", 3: "u1", 6: "u1", 16: "u2", 26: "u2", 36: "u1", 46: "u2", 56: "u2", 66: "u2"}
    states = run_frames(tracker, boxes, candidates)
    assert states[6][0] == ("recognized", "u1")
    assert states[26][0] == ("recognized", "u1")  # 2 consecutive u2 not enough
    assert states[36][0] == ("recognized", "u1")  # u1 win resets the streak
    assert states[56][0] == ("recognized", "u1")  # only 2 consecutive again
    assert states[66][0] == ("recognized", "u2")  # 3rd consecutive switches


def test_only_new_or_stale_tracks_need_checks():
    tracker = IoUVoteTracker()
    boxes = [[0, 0, 100, 100]] * 12
    needs = []
    for idx, frame_boxes in enumerate(boxes):
        assignments = tracker.update([frame_boxes])
        needs.append(assignments[0][1])
        if assignments[0][1]:
            tracker.record_candidate(assignments[0][0], "u1")
    assert needs[0] is True
    assert needs[1:3] == [False] * 2  # not every frame
    assert needs[3] is True  # periodic re-check of unconfirmed track


def test_quality_gate_reports_brightness():
    assert quality_gate(120, 100.0, True, brightness=120)[0] is True
    ok, reason = quality_gate(120, 100.0, True, brightness=5)
    assert ok is False and "too dark" in reason


def test_single_enrolled_student_matches_without_margin():
    gallery = {7: vec(1)}
    hit = best_match(vec(1), gallery, threshold=0.45, margin=0.08)
    assert hit["status"] == "matched" and hit["user_id"] == 7
    assert hit["margin"] is None  # no runner-up, only the threshold applies


def test_crossing_people_keep_identity_by_velocity():
    """Regression: at a head-on crossing the tracks used to swap following
    the wrong person and show the wrong name for ~20 frames until re-voting
    corrected it. Association must follow motion (Kalman prediction)."""
    tracker = IoUVoteTracker()
    ax, bx = 0, 400
    wrong = []
    for _frame in range(60):
        boxes = [[ax, 100, 100, 100], [bx, 100, 100, 100]]
        assignments = tracker.update(boxes)
        for (tid, need), box in zip(assignments, boxes):
            person = "A" if box[0] == ax else "B"
            state, uid = tracker.state(tid)
            if state == "recognized" and uid != person:
                wrong.append((tid, uid, person))
            if need:
                tracker.record_candidate(tid, person)
        ax += 12
        bx -= 12
    assert wrong == []
    rightmost_tid = max(tracker.tracks, key=lambda tid: tracker.tracks[tid].box[0])
    assert tracker.state(rightmost_tid) == ("recognized", "A")


def test_occlusion_coast_keeps_identity_on_return():
    tracker = IoUVoteTracker()
    tracker.update([[100, 100, 100, 100]])
    tid = next(iter(tracker.tracks))
    for _ in range(3):
        tracker.update([[100, 100, 100, 100]])
        tracker.record_candidate(tid, "alice")
    assert tracker.state(tid) == ("recognized", "alice")
    tracker.update([])  # occluded: coasted, label still shown on prediction
    tracker.update([])
    assert tracker.state(tid) == ("recognized", "alice")
    tracker.update([[105, 100, 100, 100]])  # same person returns
    assert tracker.state(tid) == ("recognized", "alice")


def test_expired_track_label_not_inherited():
    tracker = IoUVoteTracker()
    tracker.update([[100, 100, 100, 100]])
    tid = next(iter(tracker.tracks))
    for _ in range(3):
        tracker.record_candidate(tid, "alice")
    assert tracker.state(tid) == ("recognized", "alice")
    for _ in range(35):  # track expires after 30 missed frames
        tracker.update([])
    assignments = tracker.update([[100, 100, 100, 100]])  # different person, same spot
    new_tid = assignments[0][0]
    assert new_tid != tid
    assert tracker.state(new_tid) != ("recognized", "alice")


def test_kalman_coasts_through_two_missed_detections():
    tracker = IoUVoteTracker()
    tracker.update([[100, 100, 80, 80]])
    tid = next(iter(tracker.tracks))
    first = tracker.update([])
    assert first == []
    assert [t for t, _ in tracker.coasted()] == [tid]
    tracker.update([])
    assert [t for t, _ in tracker.coasted()] == [tid]  # second miss still coasted
    tracker.update([])
    assert tracker.coasted() == []  # third miss: track is no longer shown


def test_recognition_settings_defaults_and_overrides():
    import server  # noqa: PLC0415

    defaults = server.recognition_settings({})
    assert defaults["detect_width"] == server.DETECT_WIDTH
    assert defaults["min_face_width"] == server.MIN_FACE_WIDTH
    assert defaults["roi"] is None

    custom = server.recognition_settings({
        "detect_width": 1920, "min_face_width": 100,
        "recognition_config": {"roi": {"x": 0.1, "y": 0.1, "w": 0.8, "h": 0.8},
                               "min_sharpness": 45, "min_brightness": 55},
    })
    assert custom["detect_width"] == 1920 and custom["min_face_width"] == 100
    assert custom["roi"]["w"] == 0.8 and custom["min_sharpness"] == 45


def test_assess_quality_honors_per_camera_min_width():
    import server  # noqa: PLC0415

    rng = np.random.default_rng(7)
    frame = rng.integers(80, 180, size=(200, 200, 3), dtype=np.uint8)
    face = {"box": [50, 50, 100, 100], "score": 0.9,
            "landmarks": [[80, 80], [120, 82], [100, 100], [85, 125], [115, 125]]}
    ok, _reason, quality = server.assess_quality(frame, face, {"min_face_width": 150})
    assert ok is False and quality["reasonCode"] == "too_small"
    ok, _reason, _quality = server.assess_quality(frame, face, {"min_face_width": 80})
    assert ok is True


def _confirmed_tracker(who="alice", checks=3):
    tracker = IoUVoteTracker()
    tracker.update([[0, 0, 100, 100]])
    tid = next(iter(tracker.tracks))
    for _ in range(checks):
        tracker.record_candidate(tid, who)
    assert tracker.state(tid) == ("recognized", who)
    return tracker, tid


def test_unknown_interrupts_pending_identity_switch():
    tracker, tid = _confirmed_tracker()
    tracker.record_candidate(tid, "bob")
    tracker.record_candidate(tid, None)  # interrupts Bob's sequence
    tracker.record_candidate(tid, "bob")
    tracker.record_candidate(tid, "bob")
    # Only 2 consecutive Bob matches since the Unknown: still Alice.
    assert tracker.state(tid) == ("recognized", "alice")
    tracker.record_candidate(tid, "bob")
    assert tracker.state(tid) == ("recognized", "bob")


def test_repeated_unknown_expires_confirmed_identity():
    tracker, tid = _confirmed_tracker()
    for _ in range(4):  # below the expiry threshold: brief grace
        tracker.record_candidate(tid, None)
    assert tracker.state(tid) == ("recognized", "alice")
    tracker.record_candidate(tid, None)  # 5th consecutive Unknown expires it
    assert tracker.state(tid) != ("recognized", "alice")
    # A new person on this track starts from zero, never inheriting Alice.
    tracker.record_candidate(tid, "bob")
    assert tracker.state(tid) != ("recognized", "alice")


def test_positive_candidate_resets_unknown_streak():
    tracker, tid = _confirmed_tracker()
    for _ in range(4):
        tracker.record_candidate(tid, None)
    tracker.record_candidate(tid, "alice")  # positive evidence resets the streak
    for _ in range(4):
        tracker.record_candidate(tid, None)
    assert tracker.state(tid) == ("recognized", "alice")
