#!/usr/bin/env python3
"""Evaluate the production face pipeline on labeled folders.

Layout expected:
  --enroll DIR/<person>/*.jpg   enrollment images (one folder per person)
  --test   DIR/<person>/*.jpg   independent test images from a different
                                session; extra folders whose names are not
                                enrolled are treated as impostors.

Unlike the previous version, nothing is silently skipped: every labeled
image is counted through decode -> detection -> quality -> embedding ->
matching (production cosine threshold AND runner-up margin), and summary
metrics (detection recall, quality acceptance, rank-1, FAR/FPIR, FNIR,
unknown rate, confusion matrix, processing speed) are reported for all
of them. A threshold x margin sweep is printed; it makes no calibration
claim unless run on independent labeled campus images.

Enrollment and test images must come from different sessions: testing on
near-duplicates of enrollment photos leaks identity and inflates scores.

Usage:
  MODELS_DIR=<models> gate-vision/.venv/bin/python scripts/evaluate.py \
      --enroll data/enroll --test data/test [--gallery-mode centroid|max] \
      [--meta tags.csv] [--json-out results.json]

--meta is an optional CSV (file,camera,lighting) keyed by basename; when
present, per-camera and per-lighting breakdowns are printed. Face-size
breakdowns (from measured detection width) are always printed.
"""

import argparse
import csv
import json
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "gate-vision"))

import cv2
import numpy as np

import server
from matcher import cosine, normalize

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}
SWEEP_THRESHOLDS = [0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60]
SWEEP_MARGINS = [0.0, 0.04, 0.08, 0.12]


def detect_signature(data: bytes):
    """Real format from magic bytes: 'jpeg' | 'png' | 'heif' | None."""
    if len(data) >= 3 and data[0] == 0xFF and data[1] == 0xD8 and data[2] == 0xFF:
        return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if len(data) >= 12 and data[4:8] == b"ftyp" and data[8:12] in (
            b"heic", b"heix", b"hevc", b"hevs", b"heim", b"heis", b"mif1", b"mif2", b"avif", b"avis"):
        return "heif"
    return None


def image_files(folder: Path):
    return sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_SUFFIXES)


def process_image(path: Path):
    """Run one labeled image through decode/detect/quality/embed.

    Returns a record dict; failures carry the measured stage + reason
    code instead of being dropped. The largest face is the labeled
    subject (test images are single-person by construction); multi-face
    images are flagged in the record.
    """
    record = {"file": str(path), "label": path.parent.name, "stage": "decoded",
              "reasonCode": None, "faceCount": 0, "width": None, "score": None,
              "top1Id": None, "top1Score": None, "secondScore": None, "embedding": None}
    try:
        data = path.read_bytes()
    except OSError:
        record.update(stage="unreadable", reasonCode="unreadable")
        return record
    signature = detect_signature(data)
    if signature not in ("jpeg", "png"):
        record.update(stage="signature_rejected", reasonCode=f"signature:{signature or 'unknown'}")
        return record
    frame = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        record.update(stage="undecodable", reasonCode="undecodable")
        return record
    try:
        faces = server.detect_faces(frame)
    except Exception:
        record.update(stage="detection_failed", reasonCode="detection_failed")
        return record
    record["faceCount"] = len(faces)
    if not faces:
        record.update(stage="no_detection", reasonCode="no_face_detected")
        return record
    face = max(faces, key=lambda f: f["box"][2] * f["box"][3])
    ok, _reason, quality = server.assess_quality(frame, face)
    record["width"] = quality.get("width")
    record["score"] = quality.get("score")
    if not ok:
        record.update(stage="quality_rejected", reasonCode=quality.get("reasonCode"))
        return record
    try:
        record["embedding"] = server.embed_face(frame, face)
    except Exception:
        record.update(stage="embed_failed", reasonCode="embed_failed")
        return record
    record["stage"] = "embedded"
    return record


def build_gallery(enroll_dir: Path):
    """person -> list of sample embeddings (production quality gates)."""
    gallery = {}
    rejected = Counter()
    for person_dir in sorted(p for p in enroll_dir.iterdir() if p.is_dir()):
        samples = []
        for path in image_files(person_dir):
            record = process_image(path)
            if record["embedding"] is not None:
                samples.append(record["embedding"])
            else:
                rejected[record["reasonCode"]] += 1
        if samples:
            gallery[person_dir.name] = samples
    return gallery, rejected


def score_record(embedding, gallery, mode):
    """(top1_id, top1_score, second_score) mirroring production matching:
    centroid averages samples per person (what enrollment stores); 'max'
    scores against every sample and takes each person's best."""
    per_person = {}
    for person, samples in gallery.items():
        if mode == "max":
            per_person[person] = max(cosine(embedding, s) for s in samples)
        else:
            per_person[person] = cosine(embedding, normalize(np.mean(samples, axis=0)))
    ranked = sorted(per_person.items(), key=lambda item: item[1], reverse=True)
    top1_id, top1_score = ranked[0]
    second = ranked[1][1] if len(ranked) > 1 else None
    return top1_id, float(top1_score), (None if second is None else float(second))


def decide(top1_id, top1_score, second_score, threshold, margin):
    """Production rule: threshold AND runner-up margin, else Unknown."""
    if top1_score is None or top1_score < threshold:
        return None
    if second_score is not None and top1_score - second_score < margin:
        return None
    return top1_id


def face_size_bucket(width):
    if width is None:
        return "no_detection"
    if width < 40:
        return "lt40"
    if width < 60:
        return "40-59"
    if width < 80:
        return "60-79"
    if width < 120:
        return "80-119"
    return "ge120"


def summarize(records, enrolled_ids, threshold, margin):
    """Identification metrics over ALL labeled records (nothing dropped).

    Genuine = label is enrolled; impostor = label is not enrolled.
    FNIR: genuine not correctly identified / all genuine.
    FPIR: impostors identified as anyone / all impostors.
    Wrong-ID rate: genuine identified as a different person / all genuine.
    """
    total = len(records)
    genuine = [r for r in records if r["label"] in enrolled_ids]
    impostors = [r for r in records if r["label"] not in enrolled_ids]

    def outcome(record):
        if record["stage"] != "embedded":
            return "unknown"
        predicted = decide(record["top1Id"], record["top1Score"], record["secondScore"], threshold, margin)
        return predicted if predicted is not None else "unknown"

    correct = sum(1 for r in genuine if outcome(r) == r["label"])
    wrong_id = sum(1 for r in genuine if outcome(r) not in (r["label"], "unknown"))
    unknown_genuine = len(genuine) - correct - wrong_id
    impostor_accepted = sum(1 for r in impostors if outcome(r) != "unknown")
    detected = sum(1 for r in records if r["stage"] not in ("unreadable", "signature_rejected", "undecodable", "no_detection", "detection_failed"))
    embedded = sum(1 for r in records if r["stage"] == "embedded")
    unknown_all = sum(1 for r in records if outcome(r) == "unknown")
    rank1_total = sum(1 for r in records if r["stage"] == "embedded")
    rank1_correct = sum(1 for r in records if r["stage"] == "embedded" and r["top1Id"] == r["label"])

    def rate(num, den):
        return round(num / den, 4) if den else None

    confusion = {}
    for record in records:
        confusion.setdefault(record["label"], Counter())[outcome(record)] += 1

    return {
        "total": total,
        "decoded": sum(1 for r in records if r["stage"] not in ("unreadable", "signature_rejected", "undecodable")),
        "detected": detected,
        "detectionRecall": rate(detected, total),
        "qualityApproved": embedded,
        "qualityAcceptance": rate(embedded, detected),
        "rejectionReasons": dict(Counter(r["reasonCode"] for r in records if r["stage"] != "embedded")),
        "genuine": len(genuine),
        "impostors": len(impostors),
        "correct": correct,
        "wrongId": wrong_id,
        "unknownGenuine": unknown_genuine,
        "fnir": rate(len(genuine) - correct, len(genuine)),
        "wrongIdRate": rate(wrong_id, len(genuine)),
        "fpir": rate(impostor_accepted, len(impostors)),
        "unknownRate": rate(unknown_all, total),
        "rank1Accuracy": rate(rank1_correct, rank1_total),
        "confusion": {label: dict(row) for label, row in sorted(confusion.items())},
    }


def sweep(records, enrolled_ids):
    rows = []
    for threshold in SWEEP_THRESHOLDS:
        for margin in SWEEP_MARGINS:
            metrics = summarize(records, enrolled_ids, threshold, margin)
            rows.append({"threshold": threshold, "margin": margin,
                         "fpir": metrics["fpir"], "fnir": metrics["fnir"],
                         "wrongIdRate": metrics["wrongIdRate"]})
    return rows


def breakdown(records, enrolled_ids, key_fn, threshold, margin):
    groups = defaultdict(list)
    for record in records:
        groups[key_fn(record)].append(record)
    return {name: summarize(rows, enrolled_ids, threshold, margin) for name, rows in sorted(groups.items())}


def load_meta(path: Path):
    meta = {}
    if path is None:
        return meta
    with path.open(newline="") as handle:
        for row in csv.DictReader(handle):
            if row.get("file"):
                meta[row["file"]] = {"camera": row.get("camera", ""), "lighting": row.get("lighting", "")}
    return meta


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--enroll", required=True, type=Path)
    parser.add_argument("--test", required=True, type=Path)
    parser.add_argument("--gallery-mode", choices=["centroid", "max"], default="centroid")
    parser.add_argument("--meta", type=Path, default=None)
    parser.add_argument("--json-out", type=Path, default=None)
    parser.add_argument("--threshold", type=float, default=server.COSINE_THRESHOLD)
    parser.add_argument("--margin", type=float, default=server.MARGIN)
    args = parser.parse_args()

    server.load_models()
    if server.models_error:
        print(f"ERROR: {server.models_error}")
        return 1

    gallery, enroll_rejected = build_gallery(args.enroll)
    if not gallery:
        print(f"ERROR: no usable enrollment faces. Rejected: {dict(enroll_rejected)}")
        return 1
    enrolled_ids = set(gallery)

    started = time.perf_counter()
    records = []
    for person_dir in sorted(p for p in args.test.iterdir() if p.is_dir()):
        for path in image_files(person_dir):
            record = process_image(path)
            if record["embedding"] is not None:
                top1_id, top1_score, second = score_record(record["embedding"], gallery, args.gallery_mode)
                record.update(top1Id=top1_id, top1Score=top1_score, secondScore=second)
            records.append(record)
    elapsed = time.perf_counter() - started
    if not records:
        print("ERROR: no test images found.")
        return 1

    metrics = summarize(records, enrolled_ids, args.threshold, args.margin)
    sweep_rows = sweep(records, enrolled_ids)
    meta = load_meta(args.meta)
    fps = round(len(records) / elapsed, 2) if elapsed > 0 else None

    print(f"gallery persons={len(gallery)} mode={args.gallery_mode} "
          f"enrollment rejected={dict(enroll_rejected)}")
    print(f"production threshold={args.threshold} margin={args.margin} "
          f"processing={fps} images/s (decode+detect+quality+embed+score)")
    for key in ("total", "decoded", "detected", "detectionRecall", "qualityApproved",
                "qualityAcceptance", "genuine", "impostors", "correct", "wrongId",
                "unknownGenuine", "fnir", "wrongIdRate", "fpir", "unknownRate", "rank1Accuracy"):
        print(f"{key}: {metrics[key]}")
    print(f"rejection reasons: {metrics['rejectionReasons']}")

    print("\nconfusion (rows=true label, cols=predicted):")
    columns = sorted(enrolled_ids) + ["unknown"]
    print("label".ljust(24) + "".join(c[:12].ljust(13) for c in columns))
    for label, row in metrics["confusion"].items():
        print(label[:24].ljust(24) + "".join(str(row.get(c, 0)).ljust(13) for c in columns))

    print("\nthreshold x margin sweep (prioritize low FPIR/wrong-ID over coverage):")
    print(f"{'threshold':>10} {'margin':>7} {'FPIR':>8} {'FNIR':>8} {'wrongID':>8}")
    for row in sweep_rows:
        marker = " <- production" if (row["threshold"] == args.threshold and row["margin"] == args.margin) else ""
        print(f"{row['threshold']:>10.2f} {row['margin']:>7.2f} {str(row['fpir']):>8} "
              f"{str(row['fnir']):>8} {str(row['wrongIdRate']):>8}{marker}")

    print("\nby face size (detected width px):")
    for name, group in breakdown(records, enrolled_ids, lambda r: face_size_bucket(r["width"]), args.threshold, args.margin).items():
        print(f"  {name}: total={group['total']} fnir={group['fnir']} fpir={group['fpir']} correct={group['correct']}")

    if meta:
        for field in ("camera", "lighting"):
            print(f"\nby {field}:")
            groups = breakdown(records, enrolled_ids,
                               lambda r, f=field: meta.get(Path(r["file"]).name, {}).get(f) or "untagged",
                               args.threshold, args.margin)
            for name, group in groups.items():
                print(f"  {name}: total={group['total']} fnir={group['fnir']} fpir={group['fpir']} correct={group['correct']}")

    if args.json_out:
        payload = {
            "threshold": args.threshold, "margin": args.margin, "galleryMode": args.gallery_mode,
            "galleryPersons": sorted(enrolled_ids), "imagesPerSecond": fps,
            "metrics": metrics, "sweep": sweep_rows,
            "records": [{k: v for k, v in r.items() if k != "embedding"} for r in records],
        }
        args.json_out.write_text(json.dumps(payload, indent=2))
        print(f"\nwrote {args.json_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
