"""Gallery fetch contract: success (incl. empty) vs failure (keep previous)."""

import sys
from pathlib import Path

import numpy as np
import pytest
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import gallery
import server


class FakeResponse:
    def __init__(self, payload=None, exc=None):
        self._payload = payload
        self._exc = exc

    def raise_for_status(self):
        if self._exc:
            raise self._exc

    def json(self):
        if isinstance(self._payload, Exception):
            raise self._payload
        return self._payload


def row(uid, embedding=None):
    return {"user_id": uid, "display_id": f"ID{uid}", "full_name": "Test Person",
            "program": "BSCS", "department": "CCS",
            "embedding": list(np.ones(128)) if embedding is None else embedding}


def fake_get(response=None, exc=None):
    def _get(*args, **kwargs):
        if exc:
            raise exc
        return response
    return _get


def test_successful_populated_gallery(monkeypatch):
    monkeypatch.setattr(gallery.requests, "get", fake_get(FakeResponse({"data": [row(1), row(2)]})))
    fetched = gallery.fetch_gallery(secret="s")
    assert set(fetched) == {"1", "2"}
    assert fetched["1"]["department"] == "CCS"
    assert abs(float(np.linalg.norm(fetched["1"]["embedding"])) - 1.0) < 1e-9


def test_successful_empty_gallery_is_empty_dict_not_none(monkeypatch):
    monkeypatch.setattr(gallery.requests, "get", fake_get(FakeResponse({"data": []})))
    assert gallery.fetch_gallery(secret="s") == {}


def test_network_failure_returns_none(monkeypatch):
    monkeypatch.setattr(gallery.requests, "get", fake_get(exc=requests.ConnectionError("down")))
    assert gallery.fetch_gallery(secret="s") is None


def test_malformed_payloads_return_none(monkeypatch):
    monkeypatch.setattr(gallery.requests, "get", fake_get(FakeResponse({"nope": 1})))
    assert gallery.fetch_gallery(secret="s") is None
    monkeypatch.setattr(gallery.requests, "get", fake_get(FakeResponse(ValueError("bad json"))))
    assert gallery.fetch_gallery(secret="s") is None
    monkeypatch.setattr(gallery.requests, "get", fake_get(FakeResponse({"data": "notalist"})))
    assert gallery.fetch_gallery(secret="s") is None


def test_invalid_embeddings_skipped_and_all_invalid_is_failure(monkeypatch):
    bad = [row(1, [1.0, 2.0]),                          # wrong dimension
           row(2, [float("nan")] * 128),                # non-finite
           row(3, [0.0] * 128),                         # zero norm
           row(4, ["x"] * 128)]                         # non-numeric
    monkeypatch.setattr(gallery.requests, "get", fake_get(FakeResponse({"data": bad + [row(5)]})))
    fetched = gallery.fetch_gallery(secret="s")
    assert set(fetched) == {"5"}

    monkeypatch.setattr(gallery.requests, "get", fake_get(FakeResponse({"data": bad})))
    assert gallery.fetch_gallery(secret="s") is None  # all corrupt: keep previous


def test_refresh_clears_on_empty_and_keeps_on_failure(monkeypatch):
    sentinel = {"9": {"embedding": np.ones(128)}}
    monkeypatch.setattr(server, "gallery", dict(sentinel))

    monkeypatch.setattr(server, "fetch_gallery", lambda: None)
    server.refresh_gallery()
    assert server.gallery == sentinel

    monkeypatch.setattr(server, "fetch_gallery", lambda: {})
    server.refresh_gallery()
    assert server.gallery == {}
