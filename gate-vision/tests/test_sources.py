import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import server
from server import transform_frame, validate_stream_url


def test_validate_stream_url_accepts_private_lan():
    assert validate_stream_url("rtsp://user:pass@192.168.1.50:554/stream1")[0] is True
    assert validate_stream_url("http://10.0.0.5:8080/stream")[0] is True
    assert validate_stream_url("rtsp://172.16.0.9/stream2")[0] is True
    assert validate_stream_url("http://127.0.0.1:8765/stream")[0] is True
    assert validate_stream_url("rtsp://iphone.local/stream1")[0] is True
    assert validate_stream_url("rtsp://myphone/stream1")[0] is True


def test_validate_stream_url_rejects_public_and_other_schemes():
    assert validate_stream_url("rtsp://8.8.8.8:554/stream1")[0] is False
    assert validate_stream_url("http://93.184.216.34/stream")[0] is False
    assert validate_stream_url("ftp://192.168.1.50/stream")[0] is False
    assert validate_stream_url("https://192.168.1.50/stream")[0] is False
    assert validate_stream_url("")[0] is False
    assert validate_stream_url(None)[0] is False


def test_transform_frame_rotation_and_mirror():
    frame = np.arange(2 * 4 * 3, dtype=np.uint8).reshape(2, 4, 3)
    assert transform_frame(frame, 0, False).shape == (2, 4, 3)
    assert transform_frame(frame, 90, False).shape == (4, 2, 3)
    assert transform_frame(frame, 270, False).shape == (4, 2, 3)
    assert transform_frame(frame, 180, False).shape == (2, 4, 3)
    mirrored = transform_frame(frame, 0, True)
    assert mirrored[0, 0].tolist() == frame[0, -1].tolist()


class FakeCapture:
    def __init__(self, opened=True, frames=0):
        self._opened = opened
        self._left = frames

    def isOpened(self):
        return self._opened

    def read(self):
        if self._left <= 0:
            return False, None
        self._left -= 1
        return True, np.zeros((480, 640, 3), dtype=np.uint8)

    def release(self):
        pass


def test_source_success_returns_resolution_and_preview(monkeypatch):
    monkeypatch.setattr(server, "open_capture", lambda config: FakeCapture(True, frames=3))
    result = server.test_source({"type": "webcam", "webcam_index": 0, "rotation": 90, "mirror": False})
    assert result["ok"] is True
    assert (result["width"], result["height"]) == (480, 640)  # rotated
    assert result["previewFrame"]


def test_source_unreachable_gives_readable_reason(monkeypatch):
    monkeypatch.setattr(server, "preflight_stream", lambda url, timeout=3.0: None)
    monkeypatch.setattr(server, "open_capture", lambda config: FakeCapture(False))
    result = server.test_source({"type": "stream", "url": "rtsp://192.168.1.50:554/stream1", "rotation": 0, "mirror": False})
    assert result["ok"] is False
    assert "Codec hint" in result["reason"]


def test_source_preflight_reason_short_circuits_before_opening(monkeypatch):
    opened = []
    monkeypatch.setattr(server, "preflight_stream", lambda url, timeout=3.0: "Camera rejected the username or password")
    monkeypatch.setattr(server, "open_capture", lambda config: opened.append(config) or FakeCapture(True, 1))
    result = server.test_source({"type": "stream", "url": "rtsp://192.168.1.50:554/stream1", "rotation": 0, "mirror": False})
    assert result["ok"] is False
    assert result["reason"] == "Camera rejected the username or password"
    assert opened == []


def test_source_public_url_rejected_without_opening(monkeypatch):
    called = []
    monkeypatch.setattr(server, "open_capture", lambda config: called.append(config) or FakeCapture(True, 1))
    result = server.test_source({"type": "stream", "url": "rtsp://8.8.8.8/stream", "rotation": 0, "mirror": False})
    assert result["ok"] is False
    assert "private LAN" in result["reason"]
    assert called == []
