"""Gallery loader: fetches enrolled SFace embeddings from Laravel's
internal endpoint (service secret header). Embeddings live in Laravel
(encrypted at rest); this service only holds them in memory.
"""

import os

import numpy as np
import requests

from matcher import normalize

GALLERY_URL = os.environ.get("GALLERY_URL", "http://localhost:8000/api/internal/face-gallery")
SECRET = os.environ.get("VISION_INTERNAL_SECRET", "")


def fetch_gallery(url=GALLERY_URL, secret=SECRET):
    """Returns {user_id(str): {"embedding": np.ndarray, "display_id": .., "full_name": .., "program": .., "department": ..}}"""
    if not secret:
        print("gallery: VISION_INTERNAL_SECRET not set — gallery empty")
        return {}
    try:
        response = requests.get(url, headers={"X-Vision-Secret": secret, "Accept": "application/json"}, timeout=10)
        response.raise_for_status()
    except requests.RequestException as exc:
        print(f"gallery: fetch failed ({exc}) — keeping previous/empty gallery")
        return {}

    gallery = {}
    for row in response.json().get("data", []):
        embedding = row.get("embedding")
        if not isinstance(embedding, list) or not embedding:
            continue
        gallery[str(row["user_id"])] = {
            "embedding": normalize(embedding),
            "display_id": row.get("display_id"),
            "full_name": row.get("full_name"),
            "program": row.get("program"),
            "department": row.get("department"),
        }
    print(f"gallery: loaded {len(gallery)} enrolled identities")
    return gallery
