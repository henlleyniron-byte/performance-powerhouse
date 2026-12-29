"""Serve the verified V71 export in memory for Playwright on loopback only."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from mimetypes import guess_type
from pathlib import Path
from runpy import run_path
from urllib.parse import urlsplit


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True)
    port = parser.parse_args().port
    exporter = Path(__file__).resolve().parents[2] / "scripts/export-site-v71.py"
    files = run_path(str(exporter))["assemble"]()
    assets = {"/" + name.as_posix(): data for name, data in files.items()}

    class PublicAsset(BaseHTTPRequestHandler):
        def do_GET(self):
            path = urlsplit(self.path).path
            if path.endswith("/"):
                path += "index.html"
            if path not in assets:
                self.send_error(404)
                return
            data = assets[path]
            self.send_response(200)
            self.send_header("Content-Type", guess_type(path)[0] or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

    with ThreadingHTTPServer(("127.0.0.1", port), PublicAsset) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
