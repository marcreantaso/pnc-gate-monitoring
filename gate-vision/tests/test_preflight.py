import socket
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from server import mask_stream_url, preflight_stream


class FakeRtspServer:
    """TCP server that answers each RTSP request with the next scripted reply."""

    def __init__(self, responses):
        self.responses = list(responses) if responses is not None else None
        self.requests = []
        self.sock = socket.socket()
        self.sock.bind(("127.0.0.1", 0))
        self.sock.listen(1)
        self.port = self.sock.getsockname()[1]
        self.thread = threading.Thread(target=self._serve, daemon=True)
        self.thread.start()

    def _serve(self):
        try:
            conn, _ = self.sock.accept()
        except OSError:
            return
        try:
            if self.responses is None:
                time.sleep(2)  # accept but never answer -> client timeout
                return
            while self.responses:
                data = conn.recv(2048)
                if not data:
                    break
                self.requests.append(data.decode(errors="replace"))
                conn.sendall(self.responses.pop(0))
        except OSError:
            pass
        finally:
            conn.close()

    def url(self, user="admin", password="secret"):
        return f"rtsp://{user}:{password}@127.0.0.1:{self.port}/stream1"

    def close(self):
        self.sock.close()


def test_200_is_reachable():
    server = FakeRtspServer([b"RTSP/1.0 200 OK\r\nCSeq: 1\r\n\r\n"])
    try:
        assert preflight_stream(server.url()) is None
    finally:
        server.close()


def test_401_rejects_credentials():
    server = FakeRtspServer([b'RTSP/1.0 401 Unauthorized\r\nCSeq: 1\r\nWWW-Authenticate: Basic realm="cam"\r\n\r\n'] * 2)
    try:
        assert preflight_stream(server.url()) == "Camera rejected the username or password"
    finally:
        server.close()


def test_404_reports_path():
    server = FakeRtspServer([b"RTSP/1.0 404 Not Found\r\nCSeq: 1\r\n\r\n"])
    try:
        reason = preflight_stream(server.url())
        assert reason.startswith("Stream path not found")
        assert "/stream2" in reason
    finally:
        server.close()


def test_other_codes_returned_as_text():
    server = FakeRtspServer([b"RTSP/1.0 453 Not Enough Bandwidth\r\nCSeq: 1\r\n\r\n"])
    try:
        assert preflight_stream(server.url()) == "RTSP server answered: RTSP/1.0 453 Not Enough Bandwidth"
    finally:
        server.close()


def test_closed_port_is_refused():
    probe = socket.socket()
    probe.bind(("127.0.0.1", 0))
    port = probe.getsockname()[1]
    probe.close()  # nothing listens on this port now
    reason = preflight_stream(f"rtsp://127.0.0.1:{port}/stream1")
    assert reason == f"Connection refused on port {port} (RTSP may be disabled)"


def test_timeout_when_server_never_answers():
    server = FakeRtspServer(None)
    try:
        reason = preflight_stream(server.url(), timeout=0.2)
        assert reason.endswith("(timed out or no route)")
    finally:
        server.close()


def test_digest_challenge_then_200_means_credentials_accepted():
    server = FakeRtspServer([
        b'RTSP/1.0 401 Unauthorized\r\nCSeq: 1\r\nWWW-Authenticate: Digest realm="cam", nonce="abc123"\r\n\r\n',
        b"RTSP/1.0 200 OK\r\nCSeq: 2\r\n\r\n",
    ])
    try:
        assert preflight_stream(server.url()) is None
        assert "Authorization: Digest" in server.requests[1]
    finally:
        server.close()


def test_password_never_appears_in_reasons_or_masked_url():
    server = FakeRtspServer([b'RTSP/1.0 401 Unauthorized\r\nCSeq: 1\r\nWWW-Authenticate: Basic realm="cam"\r\n\r\n'] * 2)
    url = server.url(password="SuperSecret123")
    try:
        reason = preflight_stream(url)
    finally:
        server.close()
    assert "SuperSecret123" not in reason
    masked = mask_stream_url(url)
    assert "SuperSecret123" not in masked
    assert masked == f"rtsp://admin:***@127.0.0.1:{server.port}/stream1"


def test_frameless_live_source_reports_preflight_reason(monkeypatch):
    import server

    class StubSource:
        def is_running(self):
            return True

        def get_frame(self):
            return None, 0.0

        def fps(self):
            return 0.0

    monkeypatch.setattr(server, "_live_source_for", lambda config: StubSource())
    monkeypatch.setattr(server, "preflight_stream", lambda url, timeout=3.0: "Cannot reach 192.168.1.112:554 (timed out or no route)")
    result = server.test_source({"type": "stream", "url": "rtsp://u:p@192.168.1.112:554/stream1", "rotation": 0, "mirror": False})
    assert result["ok"] is False
    assert result["reason"] == "Cannot reach 192.168.1.112:554 (timed out or no route)"
