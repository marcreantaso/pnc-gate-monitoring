import numpy as np
import pytest

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from matcher import IoUVoteTracker, best_match, cosine, frontal_ok, iou, normalize, quality_gate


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
    # Checks happen on frames 0,5,10,... (recheck_unconfirmed=5).
    boxes = [[[0, 0, 100, 100]]] * 16
    candidates = {0: "u1", 5: "u1", 10: "other", 15: "u1"}
    states = run_frames(tracker, boxes, candidates)
    assert states[0][0][0] == "checking"
    assert states[5][0][0] == "checking"  # only 2 of last 5 so far
    assert states[10][0][0] == "checking"  # mixed votes
    assert states[15][0] == ("recognized", "u1")  # 3 of last 5 wins


def test_unknown_after_first_failed_check():
    tracker = IoUVoteTracker()
    states = run_frames(tracker, [[[0, 0, 100, 100]]] * 3, {0: None})
    assert states[0][0][0] == "unknown"


def test_identity_switch_needs_three_consecutive():
    tracker = IoUVoteTracker()
    boxes = [[[0, 0, 100, 100]]] * 75
    candidates = {0: "u1", 5: "u1", 10: "u1", 20: "u2", 30: "u2", 40: "u1", 50: "u2", 60: "u2", 70: "u2"}
    states = run_frames(tracker, boxes, candidates)
    assert states[10][0] == ("recognized", "u1")
    assert states[30][0] == ("recognized", "u1")  # 2 consecutive u2 not enough
    assert states[40][0] == ("recognized", "u1")  # u1 win resets the streak
    assert states[60][0] == ("recognized", "u1")  # only 2 consecutive again
    assert states[70][0] == ("recognized", "u2")  # 3rd consecutive switches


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
    assert needs[1:5] == [False] * 4  # not every frame
    assert needs[5] is True  # periodic re-check of unconfirmed track


def test_quality_gate_reports_brightness():
    assert quality_gate(120, 100.0, True, brightness=120)[0] is True
    ok, reason = quality_gate(120, 100.0, True, brightness=5)
    assert ok is False and "too dark" in reason


def test_single_enrolled_student_matches_without_margin():
    gallery = {7: vec(1)}
    hit = best_match(vec(1), gallery, threshold=0.45, margin=0.08)
    assert hit["status"] == "matched" and hit["user_id"] == 7
    assert hit["margin"] is None  # no runner-up, only the threshold applies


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
