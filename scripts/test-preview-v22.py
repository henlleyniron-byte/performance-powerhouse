"""Exercise the real local preview without a browser or third-party packages."""

from http.client import HTTPConnection
from pathlib import Path
import subprocess
import sys
import unittest
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "hosted-source" / "public"


class PreviewTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = subprocess.Popen(
            [sys.executable, str(ROOT / "scripts/preview-v22.py"), "--port", "0"],
            stdout=subprocess.PIPE, text=True,
        )
        cls.addClassCleanup(cls.stop)
        greeting = cls.server.stdout.readline().strip()
        if not greeting.startswith("Open http://127.0.0.1:"):
            raise RuntimeError("Preview did not report a loopback URL")
        cls.url = urlsplit(greeting.split()[1])

    @classmethod
    def stop(cls):
        cls.server.terminate()
        cls.server.wait(timeout=10)
        cls.server.stdout.close()

    def setUp(self):
        self.client = HTTPConnection(self.url.hostname, self.url.port, timeout=10)
        self.addCleanup(self.client.close)

    def request(self, path, status, method="GET", headers=None):
        self.client.request(method, path, headers=headers or {})
        response = self.client.getresponse()
        body = response.read()
        self.assertEqual(response.status, status, path)
        return response, body

    def test_page_and_modules_share_a_connection(self):
        self.client.connect()
        connection = self.client.sock
        for path in (self.url.path, "/index.html", "/powerhouse/recall-ui.mjs", "/powerhouse/recall.css"):
            response, body = self.request(path, 200)
            self.assertEqual(body, (PUBLIC / path.lstrip("/")).read_bytes())
            self.assertFalse(response.will_close, path)
            self.assertIs(self.client.sock, connection, path)

    def test_empty_and_error_responses_end_before_the_next_request(self):
        self.client.connect()
        connection = self.client.sock
        head, body = self.request("/index.html", 200, "HEAD")
        self.assertEqual(body, b"")
        self.assertEqual(int(head.getheader("Content-Length")), (PUBLIC / "index.html").stat().st_size)
        _, body = self.request("/index.html", 304, headers={"If-Modified-Since": head.getheader("Last-Modified")})
        self.assertEqual(body, b"")
        redirect, body = self.request("/biology-academy", 301)
        self.assertEqual(redirect.getheader("Location"), "/biology-academy/")
        self.assertEqual(body, b"")
        _, page = self.request("/biology-academy/", 200)
        self.assertEqual(page, (PUBLIC / "biology-academy/index.html").read_bytes())
        self.assertIs(self.client.sock, connection)
        # Python's error response may close the connection. The next request must still work.
        self.request("/api/powerhouse", 404)
        _, page = self.request(self.url.path, 200)
        self.assertEqual(page, (PUBLIC / "community-share.html").read_bytes())

    def test_explicit_close_is_honoured(self):
        self.request(self.url.path, 200, headers={"Connection": "close"})
        # A server can close the socket without echoing the client's Connection header.
        if self.client.sock is not None:
            self.assertEqual(self.client.sock.recv(1), b"")


if __name__ == "__main__":
    unittest.main()
