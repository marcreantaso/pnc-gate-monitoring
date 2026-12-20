import sys
import time
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import server


class FakeCapture:
    instances = []

    def __init__(self, config):
        self.config = config
        self._opened = True
        self.released = False
        FakeCapture.instances.append(self)

    def isOpened(self):
        return self._opened and not self.released

    def read(self):
        if not self.isOpened():
            return False, None
        time.sleep(0.002)
        return True, np.zeros((480, 640, 3), dtype=np.uint8)

    def release(self):
        self.released = True
        self._opened = False


WEBCAM = {"type": "webcam", "url": None, "webcam_index": 0, "rotation": 0, "mirror": False}
STREAM = {"type": "stream", "url": "rtsp://192.168.1.50:554/stream1", "webcam_index": 0, "rotation": 0, "mirror": False}


@pytest.fixture(autouse=True)
def fake_factory(monkeypatch):
    FakeCapture.instances = []
    monkeypatch.setattr(server, "open_capture", lambda config: FakeCapture(config))
    monkeypatch.setattr(server, "RELEASE_DELAY", 0.1)
    yield
    for source in list(server.sources.sources.values()):
        source.stop()


@pytest.fixture
def manager():
    return server.SourceManager()


def wait_until(predicate, timeout=3.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if predicate():
            return True
        time.sleep(0.01)
    return predicate()


def test_register_does_not_open(manager):
    source = manager.register("webcam", WEBCAM)
    time.sleep(0.15)
    assert FakeCapture.instances == []
    assert not source.is_running()


def test_acquire_starts_once_for_two_clients(manager):
    manager.register("webcam", WEBCAM)
    first = manager.acquire("webcam")
    second = manager.acquire("webcam")
    assert first is second
    assert wait_until(lambda: len(FakeCapture.instances) == 1)
    assert manager._clients["webcam"] == 2
    manager.release("webcam")
    time.sleep(0.25)  # past the release delay: still running, one client left
    assert first.is_running()
    assert not FakeCapture.instances[0].released
    manager.release("webcam")
    assert wait_until(lambda: not first.is_running())
    assert FakeCapture.instances[0].released


def test_timer_releases_and_clears_frame(manager):
    source = manager.register("webcam", WEBCAM)
    manager.acquire("webcam")
    assert wait_until(lambda: source.is_open())
    manager.release("webcam")
    assert wait_until(lambda: not source.is_running())
    assert source.get_frame()[0] is None
    assert source.is_open() is False


def test_reacquire_during_delay_cancels_release(manager):
    source = manager.register("webcam", WEBCAM)
    manager.acquire("webcam")
    assert wait_until(lambda: source.is_open())
    manager.release("webcam")
    manager.acquire("webcam")  # before the 0.1s timer fires
    time.sleep(0.3)
    assert source.is_running()
    assert not FakeCapture.instances[0].released
    manager.release("webcam")
    assert wait_until(lambda: not source.is_running())


def test_config_change_stops_old_capture(manager):
    old = manager.register("webcam", WEBCAM)
    manager.acquire("webcam")
    assert wait_until(lambda: old.is_open())
    new = manager.register("webcam", STREAM)
    assert wait_until(lambda: not old.is_running())
    assert FakeCapture.instances[0].released
    assert new is not old
    assert not new.is_running()  # registered only, not opened


def test_stop_all_stops_every_source(manager):
    manager.register("webcam", WEBCAM)
    manager.register("cam2", STREAM)
    a = manager.acquire("webcam")
    b = manager.acquire("cam2")
    assert wait_until(lambda: a.is_open() and b.is_open())
    manager.stop_all()
    assert wait_until(lambda: not a.is_running() and not b.is_running())
    assert all(cap.released for cap in FakeCapture.instances)


def test_start_after_stop_opens_again(manager):
    source = manager.register("webcam", WEBCAM)
    manager.acquire("webcam")
    assert wait_until(lambda: source.is_open())
    manager.release("webcam")
    assert wait_until(lambda: not source.is_running())
    manager.acquire("webcam")
    assert wait_until(lambda: len(FakeCapture.instances) == 2 and source.is_open())
    manager.release("webcam")
    assert wait_until(lambda: not source.is_running())


def test_test_source_uses_live_frame_without_reopening(manager, monkeypatch):
    source = manager.register("webcam", WEBCAM)
    manager.acquire("webcam")
    assert wait_until(lambda: source.is_open())
    before = len(FakeCapture.instances)
    # test_source consults the module-level manager; point it at ours.
    monkeypatch.setattr(server, "sources", manager)
    result = server.test_source(dict(WEBCAM))
    assert result["ok"] is True
    assert result["previewFrame"]
    assert len(FakeCapture.instances) == before
    manager.release("webcam")
