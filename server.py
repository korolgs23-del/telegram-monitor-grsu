import json
import webbrowser
from statistics import median
from time import perf_counter
import sqlite3
from functools import lru_cache
from linguistics import Linguistics
from storage import archive
from http.server import BaseHTTPRequestHandler, HTTPServer
from model import ROOT, Sentiment

@lru_cache(maxsize=1)
def analyzer():
    return Linguistics()


class Dashboard(BaseHTTPRequestHandler):
    def send_data(self, status, content, mime):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        if self.path == "/health":
            if self.headers.get("Host") != self.server.origin.removeprefix("http://"):
                return self.send_error(403)
            import os
            from pathlib import Path
            import sqlite3
            from contextlib import closing
            from storage import DATABASE
            status = {"model": getattr(self.server, "model", None) is not None,
                      "session": bool(os.getenv("LOCALAPPDATA")) and
                      (Path(os.getenv("LOCALAPPDATA", "")) / "TelegramCourseMonitor" / "collector.session").is_file(),
                      "sqlite": "empty"}
            if DATABASE.exists():
                try:
                    with closing(sqlite3.connect(DATABASE.as_uri()+"?mode=ro", uri=True, timeout=1)) as db:
                        status["sqlite"] = db.execute("SELECT COUNT(*) FROM posts").fetchone()[0]
                except sqlite3.Error:
                    status["sqlite"] = "error"
            return self.send_data(200, json.dumps(status).encode(), "application/json")
        if self.path == "/version":
            from storage import DATABASE
            stamp = DATABASE.stat().st_mtime_ns if DATABASE.exists() else 0
            return self.send_data(200, str(stamp).encode(), "text/plain")
        if self.path == "/archive":
            if self.headers.get("Host") != self.server.origin.removeprefix("http://"):
                return self.send_error(403)
            return self.handle_archive([])
        if self.path != "/":
            return self.send_error(404)
        self.send_data(200, (ROOT / "monitor.html").read_bytes(), "text/html; charset=utf-8")

    def handle_archive(self, batch):
        try:
            records = archive(batch)
            cache = self.server.__dict__.setdefault("features", {})
            missing = list(dict.fromkeys(row["text"][:320] for row in records if row["text"][:320] not in cache))
            if missing:
                cache.update(zip(missing, analyzer().analyze(missing), strict=True))
            for row in records:
                row.update(cache[row["text"][:320]])
            payload = json.dumps(records, ensure_ascii=False).encode()
        except (ValueError, TypeError):
            return self.send_error(400)
        except sqlite3.Error:
            return self.send_error(503)
        self.send_data(200, payload, "application/json")

    def do_POST(self):
        if self.path not in ("/predict", "/scores", "/archive", "/benchmark", "/embed") or self.headers.get("Origin") != self.server.origin:
            return self.send_error(403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if self.path == "/archive":
                if not 0 < length <= 64 * 1024 * 1024:
                    return self.send_error(413)
                batch = json.loads(self.rfile.read(length))
                if not isinstance(batch, list):
                    return self.send_error(400)
                return self.handle_archive(batch)
            if self.path == "/embed":
                if not 0 < length <= 1200000:
                    return self.send_error(413)
                texts = json.loads(self.rfile.read(length))
                if not isinstance(texts, list) or not 1 <= len(texts) <= 400 or not all(
                        isinstance(text, str) and len(text) <= 320 for text in texts):
                    return self.send_error(400)
                if not (ROOT/"model/sentence.onnx").exists():
                    return self.send_error(503, "Run python download_encoder.py")
                if not hasattr(self.server, "encoder"):
                    from semantic import Encoder
                    self.server.encoder = Encoder()
                data = self.server.encoder.encode(texts)
                return self.send_data(200, json.dumps(data).encode(), "application/json")
            if not 0 < length <= 400000:
                return self.send_error(413)
            texts = json.loads(self.rfile.read(length))
            if not isinstance(texts, list) or len(texts) > 128 or not all(isinstance(s, str) for s in texts):
                return self.send_error(400)
            if self.path == "/benchmark":
                if len(texts) != 100:
                    return self.send_error(400)
                self.server.model.predict(texts, detailed=True)
                durations = []
                for _ in range(5):
                    start = perf_counter()
                    self.server.model.predict(texts, detailed=True)
                    durations.append((perf_counter() - start) * 1000)
                data = json.dumps({"milliseconds": median(durations)}).encode()
                return self.send_data(200, data, "application/json")
            labels = self.server.model.predict(texts, detailed=self.path == "/scores")
        except (ValueError, UnicodeError):
            return self.send_error(400)
        self.send_data(200, json.dumps(labels).encode(), "application/json")

if __name__ == "__main__":
    try:
        local_server = HTTPServer(("127.0.0.1", 18765), Dashboard)
    except OSError:
        local_server = HTTPServer(("127.0.0.1", 0), Dashboard)
    with local_server as server:
        server.model = Sentiment()
        server.origin = f"http://127.0.0.1:{server.server_port}"
        print(server.origin, flush=True)
        webbrowser.open(server.origin)
        server.serve_forever()

