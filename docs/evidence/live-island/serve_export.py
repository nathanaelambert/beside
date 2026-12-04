"""Loopback-only static server with React Navigation's SPA fallback, for QA."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os, sys
from urllib.parse import urlsplit


class SPA(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if not Path(self.translate_path(self.path)).exists() and "." not in path.split("/")[-1]:
            self.path = "/index.html"
        super().do_GET()

    # Do not write invitation paths to logs.
    def log_message(self, *args):
        pass


if __name__ == "__main__":
    root = Path(sys.argv[1]).resolve()
    if not (root / "index.html").is_file():
        sys.exit("Supply a directory containing an exported Expo index.html.")
    ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("BESIDE_QA_WEB_PORT", "8116"))), partial(SPA, directory=str(root))).serve_forever()
