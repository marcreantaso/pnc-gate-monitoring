#!/usr/bin/env python3
"""Evaluate SFace matching thresholds on labeled folders.

Layout expected:
  --enroll DIR/<person>/*.jpg   enrollment images (gallery built per person)
  --test   DIR/<person>/*.jpg   test images (same persons + optionally
                                extra folders = unenrolled impostors)

Prints FAR/FRR at several cosine thresholds and recommends one.
No accuracy claim is made unless this table is produced from real data.

Usage:
  gate-vision/.venv/bin/python scripts/evaluate.py --enroll data/enroll --test data/test
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "gate-vision"))

import cv2
import numpy as np

import server
from matcher import cosine, normalize

THRESHOLDS = [0.25, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60]


def embed_person_images(folder: Path):
    embeddings = []
    for path in sorted(folder.glob("*.jpg")) + sorted(folder.glob("*.png")):
        frame = cv2.imread(str(path))
        if frame is None:
            continue
        faces = server.detect_faces(frame)
        if not faces:
            continue
        face = max(faces, key=lambda f: f["box"][2] * f["box"][3])
        ok, _reason, _quality = server.assess_quality(frame, face)
        if not ok:
            continue
        embeddings.append(server.embed_face(frame, face))
    return embeddings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--enroll", required=True, type=Path)
    parser.add_argument("--test", required=True, type=Path)
    args = parser.parse_args()

    server.load_models()
    if server.models_error:
        print(f"ERROR: {server.models_error}")
        return 1

    gallery = {}
    for person_dir in sorted(p for p in args.enroll.iterdir() if p.is_dir()):
        embs = embed_person_images(person_dir)
        if embs:
            gallery[person_dir.name] = normalize(np.mean(embs, axis=0))
    if not gallery:
        print("ERROR: no usable enrollment faces found. Nothing can be claimed.")
        return 1

    genuine, impostor = [], []
    for person_dir in sorted(p for p in args.test.iterdir() if p.is_dir()):
        for emb in embed_person_images(person_dir):
            for person, enrolled in gallery.items():
                score = cosine(emb, enrolled)
                (genuine if person == person_dir.name else impostor).append(score)

    print(f"gallery persons={len(gallery)} genuine={len(genuine)} impostor={len(impostor)}")
    if not genuine or not impostor:
        print("ERROR: need both genuine and impostor comparisons. Nothing can be claimed.")
        return 1

    print(f"{'threshold':>10} {'FAR':>8} {'FRR':>8} {'balanced_err':>13}")
    best = None
    for thr in THRESHOLDS:
        far = sum(1 for s in impostor if s >= thr) / len(impostor)
        frr = sum(1 for s in genuine if s < thr) / len(genuine)
        err = (far + frr) / 2
        print(f"{thr:>10.2f} {far:>8.4f} {frr:>8.4f} {err:>13.4f}")
        if best is None or err < best[1]:
            best = (thr, err)
    print(f"recommended threshold: {best[0]:.2f} (balanced error {best[1]:.4f})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
