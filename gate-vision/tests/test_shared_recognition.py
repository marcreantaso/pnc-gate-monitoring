import sys
import time
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import server

WEBCAM = {"type": "webcam", "url": None, "webcam_index": 0, "rotation": 0, "mirror": False}


@pytest.fixture
def calls(monkeypatch):
    counter = {"n": 0}

    def fake_process(frame, can_see, tracker, diagnostics=False, settings=None):
        counter["n"] += 1
        return [{"box": [0, 0, 10, 10], "trackId": 1, "state": "checking", "identity": None}]

    monkeypatch.setattr(server, "process_frame", fake_process)
    return counter


def frame():
    return np.zeros((480, 640, 3), dtype=np.uint8)


def test_no_clients_means_no_processing(calls):
    source = server.SourceCapture("webcam", WEBCAM)
    source.latest_detect_frame = source.latest_frame = frame()
    source.maybe_process()
    assert calls["n"] == 0


def test_one_process_per_interval_for_two_clients(calls, monkeypatch):
    monkeypatch.setattr(server, "PROCESS_INTERVAL", 60.0)
    source = server.SourceCapture("webcam", WEBCAM)
    source.want_faces(True)
    source.want_faces(True)  # two viewers

    source.latest_detect_frame = source.latest_frame = frame()
    source.maybe_process()
    source.maybe_process()  # same interval: served from the cache

    assert calls["n"] == 1
    assert source.faces_wanted == 2
    assert source.get_detections()


def test_processing_resumes_after_interval(calls, monkeypatch):
    monkeypatch.setattr(server, "PROCESS_INTERVAL", 0.01)
    source = server.SourceCapture("webcam", WEBCAM)
    source.want_faces(True)
    source.latest_detect_frame = source.latest_frame = frame()
    source.maybe_process()
    time.sleep(0.05)
    source.latest_detect_frame = source.latest_frame = frame()
    source.maybe_process()
    assert calls["n"] == 2


def test_release_stops_interest(calls):
    source = server.SourceCapture("webcam", WEBCAM)
    source.want_faces(True)
    source.want_faces(False)
    source.latest_detect_frame = source.latest_frame = frame()
    source.maybe_process()
    assert calls["n"] == 0
    assert source.faces_wanted == 0


def test_two_sources_do_not_share_tracking_or_identity(monkeypatch):
    """Two cameras showing different people at identical box coordinates
    must confirm their own identities independently (Priority 6)."""
    rng = np.random.default_rng(3)
    vecs = {"alice": rng.normal(size=128), "bob": rng.normal(size=128)}
    for key in vecs:
        vecs[key] = vecs[key] / np.linalg.norm(vecs[key])
    face = {"box": [50, 50, 100, 100], "score": 0.9, "landmarks": [[80, 80]] * 5}

    monkeypatch.setattr(server, "detect_faces", lambda frame, detect_width=None: [face])
    monkeypatch.setattr(server, "assess_quality",
                        lambda f, fc, settings=None: (True, None, {"width": 100, "height": 100, "reasonCode": "acceptable"}))
    monkeypatch.setattr(server, "embed_face", lambda f, fc: vecs["alice"] if f[0, 0, 0] == 10 else vecs["bob"])
    monkeypatch.setattr(server, "gallery_embeddings", lambda: dict(vecs))
    monkeypatch.setattr(server, "gallery_info",
                        lambda uid: {"display_id": uid.upper(), "full_name": uid.capitalize(), "program": "BSCS"})

    source_a = server.SourceCapture("camera-a", WEBCAM)
    source_b = server.SourceCapture("camera-b", WEBCAM)
    assert source_a.tracker is not source_b.tracker

    frame_a = np.full((200, 200, 3), 10, dtype=np.uint8)
    frame_b = np.full((200, 200, 3), 20, dtype=np.uint8)
    detections_a = detections_b = []
    for _ in range(11):  # checks on frames 0/5/10 of each tracker's own clock
        detections_a = server.process_frame(frame_a, True, source_a.tracker)
        detections_b = server.process_frame(frame_b, True, source_b.tracker)

    assert detections_a[0]["state"] == "recognized"
    assert detections_a[0]["identity"]["name"] == "Alice"
    assert detections_b[0]["state"] == "recognized"
    assert detections_b[0]["identity"]["name"] == "Bob"


def test_client_view_strips_names_and_diagnostics():
    detections = [{
        "box": [1, 2, 3, 4], "trackId": 1, "state": "recognized",
        "identity": {"displayId": "2302510", "name": "Marc", "program": "BSCS"},
        "match": {"score": 0.9, "margin": 0.5, "second": 0.4},
    }]

    boxes_only = server.client_view(detections, can_see_identities=False, diagnostics=False)
    assert boxes_only[0]["state"] == "unknown"
    assert boxes_only[0]["identity"] is None
    assert "match" not in boxes_only[0]

    admin = server.client_view(detections, can_see_identities=True, diagnostics=True)
    assert admin[0]["identity"]["name"] == "Marc"
    assert admin[0]["match"]["score"] == 0.9


def test_roi_excludes_faces_outside_region(monkeypatch):
    face = {"box": [40, 40, 100, 100], "score": 0.9, "landmarks": [[80, 80]] * 5}
    monkeypatch.setattr(server, "detect_faces", lambda frame, detect_width=None: [face])
    monkeypatch.setattr(server, "assess_quality",
                        lambda f, fc, settings=None: (True, None, {"width": 100, "height": 100}))
    monkeypatch.setattr(server, "embed_face", lambda f, fc: np.ones(128) / np.sqrt(128))
    monkeypatch.setattr(server, "gallery_embeddings", lambda: {})
    frame = np.zeros((200, 200, 3), dtype=np.uint8)

    # Face centre at (90, 90) = (0.45, 0.45): outside an ROI starting at 0.6.
    excluded = server.process_frame(frame, True, server.IoUVoteTracker(),
                                    settings={"roi": {"x": 0.6, "y": 0.0, "w": 0.4, "h": 1.0}})
    assert excluded == []

    included = server.process_frame(frame, True, server.IoUVoteTracker(),
                                    settings={"roi": {"x": 0.0, "y": 0.0, "w": 0.6, "h": 1.0}})
    assert len(included) == 1


def _stub_faces(monkeypatch, boxes, embed):
    faces = [{"box": list(b), "score": 0.9, "landmarks": [[80, 80]] * 5} for b in boxes]
    monkeypatch.setattr(server, "detect_faces", lambda frame, detect_width=None: faces)
    monkeypatch.setattr(server, "assess_quality",
                        lambda f, fc, settings=None: (True, None, {"width": fc["box"][2], "height": fc["box"][3]}))
    monkeypatch.setattr(server, "embed_face", embed)


def test_embed_cap_round_robin_across_cycles(monkeypatch):
    boxes = [[i * 150, 10, 100, 100] for i in range(6)]
    embedded = []
    _stub_faces(monkeypatch, boxes, lambda f, fc: embedded.append(fc["box"][0]) or np.ones(128))
    monkeypatch.setattr(server, "gallery_embeddings", lambda: {})
    frame = np.zeros((300, 1000, 3), dtype=np.uint8)
    tracker = server.IoUVoteTracker()

    server.process_frame(frame, True, tracker)
    assert len(embedded) == 3  # capped in the first crowded cycle

    # Unselected tracks keep needing a check, so the next cycle rotates to
    # them instead of re-embedding the same three.
    server.process_frame(frame, True, tracker)
    assert len(embedded) == 6
    assert sorted(embedded) == [b[0] for b in boxes]


def test_same_identity_on_two_tracks_only_one_labelled(monkeypatch):
    rng = np.random.default_rng(9)
    alice = rng.normal(size=128)
    alice = alice / np.linalg.norm(alice)
    _stub_faces(monkeypatch, [[10, 10, 100, 100], [300, 10, 100, 100]], lambda f, fc: alice)
    monkeypatch.setattr(server, "gallery_embeddings", lambda: {"alice": alice})
    monkeypatch.setattr(server, "gallery_info",
                        lambda uid: {"display_id": "A1", "full_name": "Alice", "program": "BSCS", "department": "CCS"})
    frame = np.zeros((300, 500, 3), dtype=np.uint8)
    tracker = server.IoUVoteTracker()

    detections = []
    for _ in range(11):
        detections = server.process_frame(frame, True, tracker)

    recognized = [d for d in detections if d["state"] == "recognized"]
    suppressed = [d for d in detections if d["state"] == "checking"]
    assert len(recognized) == 1 and recognized[0]["identity"]["name"] == "Alice"
    assert recognized[0]["identity"]["department"] == "CCS"
    assert len(suppressed) == 1 and suppressed[0]["identity"] is None


def test_quality_rejection_does_not_consume_embedding_slot(monkeypatch):
    boxes = [[0, 10, 100, 100], [150, 10, 100, 100], [300, 10, 100, 100], [450, 10, 100, 100]]
    faces = [{"box": b, "score": 0.9, "landmarks": [[80, 80]] * 5} for b in boxes]
    embedded = []
    monkeypatch.setattr(server, "detect_faces", lambda frame, detect_width=None: faces)

    def assess(frame, face, settings=None):
        if face["box"][0] == 0:  # first face is blurry
            return False, "blurry", {"width": 100, "height": 100, "reasonCode": "blurry"}
        return True, None, {"width": 100, "height": 100, "reasonCode": "acceptable"}

    monkeypatch.setattr(server, "assess_quality", assess)
    monkeypatch.setattr(server, "embed_face", lambda f, fc: embedded.append(fc["box"][0]) or np.ones(128))
    monkeypatch.setattr(server, "gallery_embeddings", lambda: {})
    frame = np.zeros((300, 600, 3), dtype=np.uint8)
    tracker = server.IoUVoteTracker()

    server.process_frame(frame, True, tracker)
    # The blurry face records a rejection but spends no slot: all three
    # good faces are embedded in this same cycle.
    assert sorted(embedded) == [150, 300, 450]
    assert tracker.metrics["embeddings"] == 3
    assert tracker.metrics["quality_rejected"] == 1


def test_dedupe_keeper_prefers_history_on_score_tie():
    from types import SimpleNamespace

    tracker = SimpleNamespace(tracks={
        1: SimpleNamespace(last_score=0.9, checks=3),
        2: SimpleNamespace(last_score=0.9, checks=9),
    })
    identity = {"displayId": "A1", "name": "Alice", "program": "BSCS", "department": "CCS"}
    detections = [
        {"box": [0, 0, 100, 100], "trackId": 1, "state": "recognized", "identity": dict(identity)},
        {"box": [5, 5, 100, 100], "trackId": 2, "state": "recognized", "identity": dict(identity)},
    ]
    server._dedupe_same_identity(detections, tracker)
    assert detections[0]["state"] == "checking" and detections[0]["identity"] is None
    assert detections[1]["state"] == "recognized"


def test_dedupe_keeper_prefers_higher_score_over_history():
    from types import SimpleNamespace

    tracker = SimpleNamespace(tracks={
        1: SimpleNamespace(last_score=0.95, checks=3),
        2: SimpleNamespace(last_score=0.80, checks=9),
    })
    identity = {"displayId": "A1", "name": "Alice", "program": None, "department": None}
    detections = [
        {"box": [0, 0, 100, 100], "trackId": 1, "state": "recognized", "identity": dict(identity)},
        {"box": [300, 0, 100, 100], "trackId": 2, "state": "recognized", "identity": dict(identity)},
    ]
    server._dedupe_same_identity(detections, tracker)
    assert detections[0]["state"] == "recognized"
    assert detections[1]["state"] == "checking"


def test_quality_failures_do_not_delay_or_consume_votes(monkeypatch):
    """Latency regression: blurry/profile frames before the first good
    frame must not occupy 3-of-5 vote slots. Once quality passes, three
    embedded wins (recheck every 3 cycles) confirm the identity."""
    rng = np.random.default_rng(4)
    alice = rng.normal(size=128)
    alice = alice / np.linalg.norm(alice)
    face = {"box": [10, 10, 100, 100], "score": 0.9, "landmarks": [[80, 80]] * 5}
    calls = {"assess": 0, "embed": 0}
    monkeypatch.setattr(server, "detect_faces", lambda frame, detect_width=None: [face])

    def assess(frame, fc, settings=None):
        calls["assess"] += 1
        if calls["assess"] <= 4:  # first 4 cycles: not frontal/blurry
            return False, "face not frontal", {"width": 100, "height": 100, "reasonCode": "not_frontal"}
        return True, None, {"width": 100, "height": 100, "reasonCode": "acceptable"}

    monkeypatch.setattr(server, "assess_quality", assess)

    def embed(frame, fc):
        calls["embed"] += 1
        return alice

    monkeypatch.setattr(server, "embed_face", embed)
    monkeypatch.setattr(server, "gallery_embeddings", lambda: {"alice": alice})
    monkeypatch.setattr(server, "gallery_info",
                        lambda uid: {"display_id": "A1", "full_name": "Alice", "program": "BSCS", "department": "CCS"})
    frame = np.zeros((300, 300, 3), dtype=np.uint8)
    tracker = server.IoUVoteTracker()

    detections = []
    for cycle in range(4 + 7):  # 4 quality-fail cycles, then checks at +0,+3,+6
        detections = server.process_frame(frame, True, tracker)
        if cycle < 10:
            assert detections[0]["state"] != "recognized", cycle
    assert detections[0]["state"] == "recognized"
    assert detections[0]["identity"]["name"] == "Alice"
    assert calls["embed"] == 3  # only the 3 winning checks embedded
    assert tracker.metrics["quality_rejected"] == 4


def test_wants_frames_defaults_on_and_honours_zero():
    assert server.wants_frames({}) is True
    assert server.wants_frames({"frames": ["1"]}) is True
    assert server.wants_frames({"frames": ["0"]}) is False
