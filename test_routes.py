"""Run with GRAIN_LAB_PORT=8776 GRAIN_LAB_CAMERA=mac:99 python3 test_routes.py."""
import json
import os
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent


class Routes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        port = int(os.environ.get("GRAIN_LAB_PORT", "8776"))
        if not 8700 <= port <= 8799 or port == 8730:
            raise ValueError("Choose a spare 87xx port other than 8730")
        # Importing server normally starts the camera worker.
        with patch.dict(os.environ, GRAIN_LAB_PORT=str(port), GRAIN_LAB_CAMERA="mac:99"), \
                patch.object(threading.Thread, "start"), patch.object(Path, "mkdir"):
            import server

        httpd = server.Server(("127.0.0.1", port), server.H)
        cls.addClassCleanup(httpd.server_close)
        worker = threading.Thread(target=httpd.serve_forever)
        worker.start()
        cls.addClassCleanup(worker.join)
        cls.addClassCleanup(httpd.shutdown)
        cls.port = port

    def get(self, path, expected=200):
        conn = HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            conn.request("GET", path)  # Preserve literal ../ and encoded slashes.
            response = conn.getresponse()
            self.assertEqual(response.status, expected, path)
            return response.read()
        finally:
            conn.close()

    def test_files(self):
        for path, file in [("/", "web/index.html"), ("/try/", "web/try/index.html"), ("/words/", "web/words/index.html"),
                           ("/team/", "public/index.html"), ("/team/app.css", "public/app.css")]:
            with self.subTest(path=path):
                self.assertEqual(self.get(path), (ROOT / file).read_bytes())

    def test_team_address(self):
        with patch("server.subprocess.run") as ipconfig:
            ipconfig.return_value.stdout = "192.0.2.1\n"
            info = json.loads(self.get("/info"))
        self.assertEqual(info["address"], f"http://192.0.2.1:{self.port}/team/")

    def test_team_model(self):
        with TemporaryDirectory() as tmp, patch("server.MODELS", Path(tmp)):
            self.get("/model/team.onnx", 404)
            self.get("/model/team.json", 404)
            model = Path(tmp) / "team.onnx"
            model.write_bytes(b"synthetic model")
            self.assertEqual(self.get("/model/team.onnx"), model.read_bytes())
            self.get("/model/team.json", 404)
            info = {"pictures": 3, "trained_at": "2026-12-18T12:00:00Z",
                    "classes": ["lentil", "peanut"]}
            model.with_suffix(".json").write_text(json.dumps({**info, "sha256": "test"}))
            self.assertEqual(json.loads(self.get("/model/team.json")), info)

    def test_traversal(self):
        for path in ("/team/../server.py", "/..%2fserver.py"):
            with self.subTest(path=path):
                self.get(path, 404)


if __name__ == "__main__":
    unittest.main()
