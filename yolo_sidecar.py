#!/usr/bin/env python3
"""Grain Lab objects: a trained model (YOLO) names things the camera sees.

Local only, memory only. Reads the picture from Grain Lab's own stream on this
Mac (whichever external camera is picked), runs a small YOLO model on the Mac's
GPU, and keeps only the newest answer for the Objects tab. No picture is saved
to disk and nothing goes to the internet.

Run with a Python that has ultralytics, for example:
    ~/github/sports-ai/edge/.venv/bin/python yolo_sidecar.py
"""
import json, os, re, threading, time, urllib.parse, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path

os.environ.setdefault("YOLO_OFFLINE", "1")
import cv2, numpy as np  # noqa: E402
from ultralytics import YOLO  # noqa: E402

HERE = Path(__file__).resolve().parent
MODEL = os.environ.get("GRAIN_LAB_YOLO", str(HERE / "models" / "yolo26n.pt"))
STREAM = os.environ.get("GRAIN_LAB_STREAM", "http://127.0.0.1:8730/stream.mjpg?from=sidecar")
PORT = int(os.environ.get("GRAIN_LAB_YOLO_PORT", "8731"))
DEVICE = os.environ.get("GRAIN_LAB_YOLO_DEVICE", "mps")

latest = {"frame": None, "n": 0}
answer = {"objects": [], "w": 0, "h": 0, "ms": 0, "t": 0, "model": Path(MODEL).stem, "device": DEVICE, "classes": 0}
lock = threading.Lock()
mlock = threading.Lock()  # one model, used by the live loop and by saved pictures
model = None
CAPS = HERE / "captures"
CAP = re.compile(r"^\d{8}-\d{6}(-\d+)?\.jpg$")


ours = {"m": None, "mtime": 0}
OURS = HERE / "models" / "lentils.pt"


def our_model():
    """Our trained lentil model, reloaded when a new training finishes."""
    if not OURS.exists():
        return None
    mt = OURS.stat().st_mtime
    if ours["m"] is None or mt != ours["mtime"]:
        ours["m"], ours["mtime"] = YOLO(str(OURS)), mt
    return ours["m"]


def run_model(img, m=None):
    t = time.time()
    with mlock:
        r = (m or model).predict(img, imgsz=640, conf=0.15, device=DEVICE, verbose=False)[0]
    objs = [{"name": r.names[int(c)], "conf": round(float(p), 2),
             "x": round(x0), "y": round(y0), "w": round(x1 - x0), "h": round(y1 - y0)}
            for (x0, y0, x1, y1), p, c in zip(r.boxes.xyxy.tolist(), r.boxes.conf.tolist(), r.boxes.cls.tolist())]
    return {"objects": objs, "w": img.shape[1], "h": img.shape[0], "ms": round((time.time() - t) * 1000), "t": time.time(),
            "model": "our lentil model" if m else answer["model"], "device": DEVICE, "classes": len(r.names)}


def read_stream():
    """Keep only the newest frame, in memory."""
    while True:
        try:
            with urllib.request.urlopen(STREAM, timeout=10) as r:
                buf = b""
                while True:
                    chunk = r.read(65536)
                    if not chunk:
                        break
                    buf += chunk
                    while True:
                        s = buf.find(b"\xff\xd8"); e = buf.find(b"\xff\xd9", s + 2)
                        if s < 0 or e < 0:
                            break
                        with lock:
                            latest["frame"], latest["n"] = buf[s:e + 2], latest["n"] + 1
                        buf = buf[e + 2:]
                    if len(buf) > 8_000_000:
                        buf = b""
        except OSError:
            time.sleep(2)


def detect():
    global model
    model, seen = YOLO(MODEL), -1
    answer["classes"] = len(model.names)
    while True:
        with lock:
            jpg, n = latest["frame"], latest["n"]
        if jpg is None or n == seen:
            time.sleep(0.03)
            continue
        seen = n
        img = cv2.imdecode(np.frombuffer(jpg, np.uint8), cv2.IMREAD_COLOR)
        if img is not None:
            answer.update(run_model(img))


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        name = (q.get("pic") or [""])[0]
        want_ours = (q.get("model") or [""])[0] == "ours"
        m = None
        if want_ours:
            m = our_model()
            if m is None:
                out = {"error": "no trained model yet"}
        if want_ours and m is None:
            pass
        elif name:  # a saved capture on this Mac
            img = cv2.imread(str(CAPS / name)) if CAP.match(name) and model is not None else None
            out = run_model(img, m) if img is not None else {"error": "picture not found"}
        elif m is not None:  # our model on the newest live frame
            with lock:
                jpg = latest["frame"]
            img = cv2.imdecode(np.frombuffer(jpg, np.uint8), cv2.IMREAD_COLOR) if jpg else None
            out = run_model(img, m) if img is not None else {"error": "no camera picture yet"}
        else:
            out = answer
        body = json.dumps(out).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    threading.Thread(target=read_stream, daemon=True).start()
    threading.Thread(target=detect, daemon=True).start()
    print(f"Grain Lab objects on http://127.0.0.1:{PORT}/objects (model {MODEL}, {DEVICE})")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
