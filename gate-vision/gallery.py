"""Gallery loader: fetches enrolled SFace embeddings from Laravel's
internal endpoint (service secret header). Embeddings live in Laravel
(encrypted at rest); this service only holds them in memory.

Return contract (distinguishes the outcomes callers must handle):
  dict (possibly empty) -> successful fetch; an empty dict means the
                           gallery is genuinely empty and must clear.
  None                  -> fetch failed or the response was invalid;
                           the previous valid gallery must be kept.
"""

import math
import os

import numpy as np
import requests

from matcher import normalize

GALLERY_URL = os.environ.get("GALLERY_URL", "http://localhost:8000/api/internal/face-gallery")
SECRET = os.environ.get("VISION_INTERNAL_SECRET", "")
EMBEDDING_DIM = 128  # SFace descriptor size


def _valid_embedding(value):
    if not isinstance(value, list) or len(value) != EMBEDDING_DIM:
        return None
    if any(not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v) for v in value):
        return None
    vector = np.asarray(value, dtype=np.float64)
    if float(np.linalg.norm(vector)) <= 1e-9:
        return None
    return normalize(vector)


def fetch_gallery(url=GALLERY_URL, secret=SECRET):
    """Returns {user_id(str): {...}} on success, None on failure/invalid."""
    if not secret:
        print("gallery: VISION_INTERNAL_SECRET not set — keeping previous gallery")
        return None
    try:
        response = requests.get(url, headers={"X-Vision-Secret": secret, "Accept": "application/json"}, timeout=10)
        response.raise_for_status()
        payload = response.json()
    except (requests.RequestException, ValueError) as exc:
        print(f"gallery: fetch failed ({exc}) — keeping previous gallery")
        return None

    data = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(data, list):
        print("gallery: invalid response (data is not a list) — keeping previous gallery")
        return None

    gallery = {}
    invalid = 0
    for row in data:
        if not isinstance(row, dict) or "user_id" not in row:
            invalid += 1
            continue
        embedding = _valid_embedding(row.get("embedding"))
        if embedding is None:
            invalid += 1
            continue
        gallery[str(row["user_id"])] = {
            "embedding": embedding,
            "display_id": row.get("display_id"),
            "full_name": row.get("full_name"),
            "program": row.get("program"),
            "department": row.get("department"),
        }

    if data and invalid == len(data):
        # Every row was corrupt: treat as a failed fetch, keep previous.
        print(f"gallery: all {len(data)} row(s) invalid — keeping previous gallery")
        return None

    suffix = f" ({invalid} invalid row(s) skipped)" if invalid else ""
    print(f"gallery: loaded {len(gallery)} enrolled identities{suffix}")
    return gallery
