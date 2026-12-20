#!/usr/bin/env python3
"""Grain Lab: share one camera with every browser on the home Wi-Fi.

Local only. Pulls the Wyze camera once with ffmpeg, serves it as MJPEG,
serves the kids' page, and saves each kid's layer code in ./layers.
Nothing is sent to the internet. The camera login stays in
~/.config/fll-seed/wyze.env and is never sent to browsers.
"""
import select, socket
import json, os, re, socket, subprocess, threading, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODELS = HERE / "models"
LAYERS = HERE / "layers"
LAYERS.mkdir(exist_ok=True)
CAPS = HERE / "captures"  # pictures saved only when someone presses Capture; on this Mac only
CAPS.mkdir(exist_ok=True)
TRAIN = None  # the training process, if one is running
CAP = re.compile(r"^\d{8}-\d{6}(-\d+)?\.jpg$")
SHEET = HERE / "data" / "worksheet.json"
SHEET.parent.mkdir(exist_ok=True)
PORT = int(os.environ.get("GRAIN_LAB_PORT", "8730"))
KINDS = HERE / "data" / "classes.json"  # label kinds; a kind's number is its place in the list, so only add to the end
KIND = re.compile(r"^[A-Za-z][A-Za-z ]{0,19}$")


def kinds():
    return json.loads(KINDS.read_text()) if KINDS.exists() else ["Lentil", "Peanut", "Bad lentil"]


def save_capture(jpg):
    """Save a picture in captures/ named by the time, like 20261217-153000.jpg."""
    name, i = time.strftime("%Y%m%d-%H%M%S"), 1
    f = CAPS / f"{name}.jpg"
    while f.exists():
        i += 1; f = CAPS / f"{name}-{i}.jpg"
    f.write_bytes(jpg)
    return f.name
ENV = Path.home() / ".config/fll-seed/wyze.env"


def wyze_url():
    env = dict(l.split("=", 1) for l in ENV.read_text().split() if "=" in l) if ENV.exists() else {}
    return env.get("WYZE_RTSP_URL")


def find_wyze(url):
    """The Wyze got a new address (new Wi-Fi)? Look for its video port on this network."""
    me = subprocess.run(["ipconfig", "getifaddr", "en0"], capture_output=True, text=True).stdout.strip() \
        or subprocess.run(["ipconfig", "getifaddr", "en1"], capture_output=True, text=True).stdout.strip()
    if not me:
        return url
    net = me.rsplit(".", 1)[0]

    def open_(ip):
        with socket.socket() as s:
            s.settimeout(0.6)
            return ip if s.connect_ex((ip, 8554)) == 0 else None
    with ThreadPoolExecutor(64) as ex:
        hits = [ip for ip in ex.map(open_, (f"{net}.{i}" for i in range(1, 255))) if ip]
    return re.sub(r"@[\d.]+:", f"@{hits[0]}:", url) if hits else url


BUILT_IN = re.compile(r"Capture screen|FaceTime|Desk View|iPhone|iPad|Built-in|MacBook|iMac|Studio Display", re.I)


def mac_cameras():
    """External cameras plugged into this Mac (USB webcams). Built-in and phone cameras are left out."""
    try:
        out = subprocess.run(["ffmpeg", "-hide_banner", "-f", "avfoundation", "-list_devices", "true", "-i", ""],
                             capture_output=True, text=True, timeout=8).stderr
    except subprocess.TimeoutExpired:
        return []
    video = out.split("video devices:")[-1].split("audio devices:")[0]
    return [{"id": f"mac:{i}", "name": n.strip()} for i, n in re.findall(r"\[(\d+)\] (.+)", video)
            if not BUILT_IN.search(n)]


def cameras():
    cams = mac_cameras()
    if wyze_url():
        cams.insert(0, {"id": "wyze", "name": "Wyze camera (Wi-Fi)"})
    return cams


def camera_source(name, url):
    """ffmpeg input args for the chosen camera."""
    if name.startswith("mac:"):
        # uyvy422 is a single-plane packed format supported natively by AVFoundation;
        # multi-planar nv12 triggers buffer-size/stride mismatches (pink doubled frames) on macOS USB cameras.
        return ["-f", "avfoundation", "-framerate", "30", "-video_size", "1280x720", "-pixel_format", "uyvy422", "-i", name[4:]]
    return ["-rtsp_transport", "tcp", "-timeout", "5000000", "-i", url]


class Camera:
    def __init__(self):
        self.frame, self.n, self.cond = None, 0, threading.Condition()
        self.url = wyze_url()
        self.source = os.environ.get("GRAIN_LAB_CAMERA") or ("wyze" if self.url else next((c["id"] for c in mac_cameras()), "wyze"))
        self.p = None
        # The camera runs only while a page is watching it (plus HOLD seconds), so it stops when pages close.
        self.viewers, self.hold_until, self.lock = 0, 0.0, threading.Lock()
        threading.Thread(target=self.run, daemon=True).start()

    HOLD = 10

    def wanted(self):
        return self.viewers > 0 or time.time() < self.hold_until

    def watch(self, d):
        with self.lock:
            self.viewers += d
            if d < 0:
                self.hold_until = time.time() + self.HOLD

    def poke(self):
        self.hold_until = max(self.hold_until, time.time() + self.HOLD)

    def switch(self, name):
        self.source = name
        if self.p:
            self.p.kill()

    def run(self):
        while True:
            if not self.wanted():
                time.sleep(0.5)  # nobody is watching: camera off
                continue
            src, started, got = self.source, time.time(), 0
            cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", *camera_source(src, self.url),
                   "-vf", "scale=1280:-2,format=yuvj420p", "-r", "10", "-q:v", "5", "-f", "mjpeg", "pipe:1"]
            p = self.p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stdin=subprocess.DEVNULL)
            buf = b""
            while src == self.source and self.wanted():
                chunk = p.stdout.read(65536)
                if not chunk:
                    break
                buf += chunk
                while True:
                    s = buf.find(b"\xff\xd8"); e = buf.find(b"\xff\xd9", s + 2)
                    if s < 0 or e < 0:
                        break
                    with self.cond:
                        self.frame, self.n = buf[s:e + 2], self.n + 1
                        self.cond.notify_all()
                    got += 1
                    buf = buf[e + 2:]
                if len(buf) > 8_000_000:
                    buf = b""
            p.kill()
            p.wait()
            if src != self.source or not self.wanted():
                continue  # someone picked the other camera, or nobody is watching
            if src == "wyze" and not got and self.url:
                self.url = find_wyze(self.url)  # no picture at all: maybe it moved
            time.sleep(3)  # camera dropped: try again

    def wait(self, last):
        with self.cond:
            self.cond.wait_for(lambda: self.n != last, timeout=5)
            return self.frame, self.n


class Server(ThreadingHTTPServer):
    # The stock queue holds only 5 waiting connections; a page loads ~10 files at once and
    # several laptops connect together, so extra connections were reset.
    request_queue_size = 128
    daemon_threads = True


CAM = Camera()
NAME = re.compile(r"^[a-z0-9-]{1,24}$")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
         ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".onnx": "application/octet-stream", ".wasm": "application/wasm"}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json"):
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/model/team.onnx", "/model/team.json"):
            model = MODELS / "team.onnx"
            meta = MODELS / "team.json"
            if model.is_symlink() or not model.is_file():
                return self.send(404, b"not found", "text/plain")
            if path == "/model/team.onnx":
                return self.send(200, model.read_bytes(), "application/octet-stream")
            if meta.is_symlink() or not meta.is_file():
                return self.send(404, b"not found", "text/plain")
            info = json.loads(meta.read_text())
            return self.send(200, {k: info[k] for k in ("pictures", "trained_at", "classes")})
        if path == "/stream.mjpg":
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=f")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            n = -1
            # The YOLO side program reads the stream too, but it does not keep the camera on.
            viewer = "from=sidecar" not in self.path
            if viewer:
                CAM.watch(+1)
            try:
                while True:
                    jpg, m = CAM.wait(n)
                    if select.select([self.connection], [], [], 0)[0] and not self.connection.recv(1, socket.MSG_PEEK):
                        return  # the page closed, even if no picture came
                    if jpg and m != n:
                        n = m
                        self.wfile.write(b"--f\r\nContent-Type: image/jpeg\r\nContent-Length: %d\r\n\r\n" % len(jpg) + jpg + b"\r\n")
            except (BrokenPipeError, ConnectionResetError):
                return
            finally:
                if viewer:
                    CAM.watch(-1)
        if path == "/frame.jpg":  # newest single picture, for browsers that can't read pixels from the stream (Safari)
            CAM.poke()
            return self.send(200, CAM.frame, "image/jpeg") if CAM.frame else self.send(503, {"error": "no picture yet"})
        if path == "/info":
            ip = subprocess.run(["ipconfig", "getifaddr", "en0"], capture_output=True, text=True).stdout.strip() \
                or subprocess.run(["ipconfig", "getifaddr", "en1"], capture_output=True, text=True).stdout.strip()
            return self.send(200, {"address": f"http://{ip}:{PORT}/team/" if ip else None})
        if path == "/objects":  # the YOLO side program (yolo_sidecar.py), same Mac, memory only
            try:
                pic = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("pic", [""])[0]
                q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                ours = q.get("model", [""])[0] == "ours"
                url = "http://127.0.0.1:8731/objects?" + urllib.parse.urlencode({**({"pic": pic} if CAP.match(pic) else {}), **({"model": "ours"} if ours else {})})
                with urllib.request.urlopen(url, timeout=8 if (pic or ours) else 1) as r:
                    return self.send(200, r.read())
            except OSError:
                return self.send(200, {"off": True})
        m = re.match(r"^/labels/([^/]+)$", path)
        if m:  # YOLO labels for a capture: "class cx cy w h" per line, 0..1
            f = CAPS / (m.group(1)[:-4] + ".txt")
            if not CAP.match(m.group(1)):
                return self.send(404, {"error": "not found"})
            return self.send(200, f.read_text() if f.exists() else "", "text/plain; charset=utf-8")
        if path == "/labels":  # how many pictures have labels
            return self.send(200, {"pictures": len(list(CAPS.glob("*.txt"))),
                                   "boxes": sum(len(f.read_text().split("\n")) - 1 for f in CAPS.glob("*.txt"))})
        if path == "/train":
            f = HERE / "data" / "train.json"
            st = json.loads(f.read_text()) if f.exists() else {"state": "none"}
            st["model"] = (HERE / "models" / "lentils.pt").exists()
            return self.send(200, st)
        if path == "/captures":
            return self.send(200, [f.name for f in sorted(CAPS.glob("*.jpg"), reverse=True)])
        m = re.match(r"^/captures/([^/]+)$", path)
        if m:
            f = CAPS / m.group(1)
            if not CAP.match(m.group(1)) or not f.exists():
                return self.send(404, {"error": "not found"})
            return self.send(200, f.read_bytes(), "image/jpeg")
        if path == "/worksheet":
            return self.send(200, SHEET.read_bytes() if SHEET.exists() else b"{}")
        if path == "/classes":
            return self.send(200, kinds())
        if path == "/cameras":
            return self.send(200, {"current": CAM.source, "cameras": cameras()})
        if path == "/layers":
            items = sorted(LAYERS.glob("*.js"), key=lambda f: -f.stat().st_mtime)
            return self.send(200, [{"name": f.stem, "saved": int(f.stat().st_mtime)} for f in items])
        m = re.match(r"^/layers/([^/]+)$", path)
        if m:
            f = LAYERS / f"{m.group(1)}.js"
            if not NAME.match(m.group(1)) or not f.exists():
                return self.send(404, {"error": "not found"})
            return self.send(200, f.read_bytes(), "text/plain; charset=utf-8")
        # One place: the Grain Lab site (web/) at /, this Mac's camera lab (public/) at /team/.
        if path in ("/team", "/team/"):
            path = "/team/index.html"
        root, rel = (HERE / "public", path[len("/team/"):]) if path.startswith("/team/") else (HERE / "web", path.lstrip("/"))
        f = (root / rel).resolve()
        if f.is_dir():
            f = f / "index.html"
        if not f.is_relative_to(root.resolve()) or not f.is_file():
            return self.send(404, b"not found", "text/plain")
        return self.send(200, f.read_bytes(), TYPES.get(f.suffix, "application/octet-stream"))

    def do_POST(self):
        if self.path == "/train":  # train our lentil model from the labelled captures (train.py), one at a time
            global TRAIN
            if TRAIN and TRAIN.poll() is None:
                return self.send(409, {"error": "already training"})
            py = os.environ.get("GRAIN_LAB_YOLO_PYTHON", str(HERE / ".venv" / "bin" / "python"))
            (HERE / "data").mkdir(exist_ok=True)
            (HERE / "data" / "train.json").write_text(json.dumps({"state": "starting"}))
            TRAIN = subprocess.Popen([py, str(HERE / "train.py")], cwd=HERE, stdout=open(HERE / "data" / "train.log", "w"), stderr=subprocess.STDOUT)
            return self.send(200, {"started": True})
        if self.path == "/capture":
            jpg = CAM.frame
            if not jpg:
                return self.send(503, {"error": "no camera picture yet"})
            return self.send(200, {"saved": save_capture(jpg)})
        if self.path == "/upload":  # a photo from a laptop or phone; the browser already made it a JPEG
            n = int(self.headers.get("Content-Length", 0))
            if not 0 < n <= 5_000_000:
                return self.send(400, {"error": "photo too big (5 MB at most)"})
            jpg = self.rfile.read(n)
            if not (jpg.startswith(b"\xff\xd8\xff") and b"\xff\xd9" in jpg[-64:]):
                return self.send(400, {"error": "not a JPEG picture"})
            return self.send(200, {"saved": save_capture(jpg)})
        if self.path == "/classes":  # add a label kind at the end
            n = int(self.headers.get("Content-Length", 0))
            name = " ".join(self.rfile.read(min(n, 200)).decode(errors="replace").split())
            have = kinds()
            if not KIND.match(name):
                return self.send(400, {"error": "use 1 to 20 letters and spaces"})
            if name.lower() in (k.lower() for k in have):
                return self.send(400, {"error": "that kind is already there"})
            if len(have) >= 8:
                return self.send(400, {"error": "8 kinds at most"})
            KINDS.write_text(json.dumps(have + [name]))
            return self.send(200, have + [name])
        return self.send(404, {"error": "not found"})

    def do_DELETE(self):
        m = re.match(r"^/captures/([^/]+)$", self.path)
        if not m or not CAP.match(m.group(1)):
            return self.send(404, {"error": "not found"})
        (CAPS / m.group(1)).unlink(missing_ok=True)
        (CAPS / (m.group(1)[:-4] + ".txt")).unlink(missing_ok=True)  # its labels go too
        return self.send(200, {"deleted": m.group(1)})

    def do_PUT(self):
        if self.path == "/camera":
            want = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode().strip()
            if want not in [c["id"] for c in cameras()]:
                return self.send(400, {"error": "no such camera"})
            CAM.switch(want)
            return self.send(200, {"current": want})
        if self.path == "/worksheet":
            n = int(self.headers.get("Content-Length", 0))
            try:
                data = json.loads(self.rfile.read(n)) if n <= 200_000 else None
            except ValueError:
                data = None
            if not isinstance(data, dict):
                return self.send(400, {"error": "bad worksheet"})
            SHEET.write_text(json.dumps(data, indent=1))
            return self.send(200, {"saved": True})
        m = re.match(r"^/labels/([^/]+)$", self.path)
        if m:
            n = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(n).decode() if n <= 200_000 else ""
            line = re.compile(r"^(\d) (0|1|0\.\d+) (0|1|0\.\d+) (0|1|0\.\d+) (0|1|0\.\d+)$")
            rows = [r for r in body.split("\n") if r.strip()]
            nk = len(kinds())
            ok = all((x := line.match(r)) and int(x.group(1)) < nk for r in rows)
            if not CAP.match(m.group(1)) or not (CAPS / m.group(1)).exists() or not ok:
                return self.send(400, {"error": "bad labels"})
            (CAPS / (m.group(1)[:-4] + ".txt")).write_text("".join(r + "\n" for r in rows))
            return self.send(200, {"saved": len(rows)})
        m = re.match(r"^/layers/([^/]+)$", self.path)
        n = int(self.headers.get("Content-Length", 0))
        if not m or not NAME.match(m.group(1)) or n > 50_000:
            return self.send(400, {"error": "use a short lowercase name, letters, numbers and dashes"})
        (LAYERS / f"{m.group(1)}.js").write_bytes(self.rfile.read(n))
        return self.send(200, {"saved": m.group(1)})


if __name__ == "__main__":
    print(f"Grain Lab on http://0.0.0.0:{PORT}/  (home Wi-Fi only)")
    Server(("0.0.0.0", PORT), H).serve_forever()
