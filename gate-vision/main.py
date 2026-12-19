"""PnCGA vision entry point.

YOLO_ENABLED=false (default): runs the OpenCV-only face service
(server.py). Nothing imports ultralytics and no YOLO model is loaded;
no camera_events rows are produced.

YOLO_ENABLED=true: runs the legacy YOLO/ByteTrack line-crossing worker
(yolo_worker.py) instead.
"""

import os


def _enabled(value: str) -> bool:
    return value.strip().lower() in ("1", "true", "yes", "on")


if __name__ == "__main__":
    if _enabled(os.environ.get("YOLO_ENABLED", "false")):
        import yolo_worker

        yolo_worker.main()
    else:
        import server

        server.main()
