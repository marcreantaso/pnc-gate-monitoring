"""Evaluator metrics logic: scoring, production decision rule, counting.

No model files needed: process_image is exercised with the detector /
quality / embedding functions stubbed, and summarize/sweep run on
hand-built records covering every outcome (correct, wrong-ID, unknown,
quality rejection, missed detection, impostor accepted/unknown).
"""

import importlib.util
from pathlib import Path

import numpy as np
import pytest

import server
from matcher import normalize

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("evaluate_under_test", ROOT / "scripts" / "evaluate.py")
evaluate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(evaluate)


def vec(seed):
    rng = np.random.default_rng(seed)
    return normalize(rng.normal(size=128))


def record(label, stage="embedded", top1=None, top1_score=None, second=None, reason=None, width=120):
    return {"file": f"{label}.jpg", "label": label, "stage": stage, "reasonCode": reason,
            "faceCount": 1, "width": width, "score": 0.9,
            "top1Id": top1, "top1Score": top1_score, "secondScore": second, "embedding": None}


def mixed_records():
    return [
        record("alice", top1="alice", top1_score=0.9, second=0.6),          # correct
        record("alice", top1="bob", top1_score=0.9, second=0.6),            # wrong ID
        record("bob", top1="bob", top1_score=0.5, second=0.47),             # margin fails -> unknown
        record("bob", stage="quality_rejected", reason="too_small", width=40),  # rejected, counted
        record("alice", stage="no_detection", reason="no_face_detected", width=None),
        record("mallory", top1="alice", top1_score=0.9, second=0.6),        # impostor accepted
        record("mallory", top1="bob", top1_score=0.4, second=0.3),          # impostor unknown
    ]


def test_decide_applies_threshold_and_margin():
    assert evaluate.decide("alice", 0.9, 0.6, 0.45, 0.08) == "alice"
    assert evaluate.decide("alice", 0.44, 0.1, 0.45, 0.08) is None       # below threshold
    assert evaluate.decide("alice", 0.9, 0.85, 0.45, 0.08) is None       # margin fails
    assert evaluate.decide("alice", 0.9, None, 0.45, 0.08) == "alice"    # single enrolled


def test_summarize_counts_every_record():
    metrics = evaluate.summarize(mixed_records(), {"alice", "bob"}, 0.45, 0.08)
    assert metrics["total"] == 7
    assert metrics["detected"] == 6  # all but the no_detection record
    assert metrics["detectionRecall"] == pytest.approx(6 / 7, abs=1e-3)
    assert metrics["genuine"] == 5 and metrics["impostors"] == 2
    assert metrics["correct"] == 1 and metrics["wrongId"] == 1
    assert metrics["unknownGenuine"] == 3
    assert metrics["fnir"] == pytest.approx(4 / 5, abs=1e-3)
    assert metrics["wrongIdRate"] == pytest.approx(1 / 5, abs=1e-3)
    assert metrics["fpir"] == pytest.approx(1 / 2, abs=1e-3)
    assert metrics["qualityApproved"] == 5  # the five embedded-stage records
    assert metrics["rejectionReasons"] == {"too_small": 1, "no_face_detected": 1}
    assert metrics["confusion"]["alice"] == {"alice": 1, "bob": 1, "unknown": 1}
    assert metrics["confusion"]["mallory"] == {"alice": 1, "unknown": 1}


def test_sweep_uses_production_rule():
    rows = evaluate.sweep(mixed_records(), {"alice", "bob"})
    production = [r for r in rows if r["threshold"] == 0.45 and r["margin"] == 0.08][0]
    assert production["fpir"] == pytest.approx(0.5, abs=1e-3)
    loose = [r for r in rows if r["threshold"] == 0.45 and r["margin"] == 0.0][0]
    # Dropping the margin accepts the ambiguous record, so FNIR cannot rise.
    assert loose["fnir"] <= production["fnir"]


def test_score_record_centroid_and_max_modes():
    gallery = {"alice": [vec(1), vec(2)], "bob": [vec(3)]}
    top1, score, second = evaluate.score_record(vec(2), gallery, "centroid")
    assert top1 in ("alice", "bob") and score is not None and second is not None
    top1_max, score_max, _ = evaluate.score_record(vec(2), gallery, "max")
    assert top1_max == "alice"
    assert score_max == pytest.approx(1.0, abs=0.01)


def test_process_image_flows_through_production_stages(tmp_path, monkeypatch):
    import cv2

    face = {"box": [10, 10, 100, 100], "score": 0.9, "landmarks": [[1, 1]] * 5}
    monkeypatch.setattr(server, "detect_faces", lambda _f: [face])
    monkeypatch.setattr(server, "assess_quality",
                        lambda _f, _face: (True, None, {"width": 120, "score": 0.9, "reasonCode": "acceptable"}))
    monkeypatch.setattr(server, "embed_face", lambda _f, _face: vec(5))

    person = tmp_path / "alice"
    person.mkdir()
    frame = np.full((150, 150, 3), 128, dtype=np.uint8)
    cv2.imwrite(str(person / "ok.jpg"), frame)
    record = evaluate.process_image(person / "ok.jpg")
    assert record["stage"] == "embedded" and record["width"] == 120
    assert record["embedding"] is not None

    # HEIF-disguised bytes are signature-rejected, never decoded.
    (person / "bad.jpg").write_bytes(b"\0\0\0\x18ftypheic" + b"x" * 32)
    record = evaluate.process_image(person / "bad.jpg")
    assert record["stage"] == "signature_rejected"
    assert record["reasonCode"].startswith("signature:")

    monkeypatch.setattr(server, "detect_faces", lambda _f: [])
    record = evaluate.process_image(person / "ok.jpg")
    assert record["stage"] == "no_detection" and record["reasonCode"] == "no_face_detected"


def test_face_size_buckets():
    assert evaluate.face_size_bucket(None) == "no_detection"
    assert evaluate.face_size_bucket(23) == "lt40"
    assert evaluate.face_size_bucket(47) == "40-59"
    assert evaluate.face_size_bucket(70) == "60-79"
    assert evaluate.face_size_bucket(100) == "80-119"
    assert evaluate.face_size_bucket(250) == "ge120"
