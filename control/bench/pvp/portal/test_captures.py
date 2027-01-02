"""Capture portal tests using the real HTTP handler and temporary captures."""
import hashlib
import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import captures
import server

NAME = "stream-20270102T02Z-abcdef123456.jsonl"
OTHER = "stream-20270102T03Z-abcdef123456.jsonl"
HOST = "training.example.test"


def row(tick, direction="recv", kind="tick"):
    return json.dumps(["2027-01-02T02:00:00Z", 0, direction,
                       {"t": kind, "k": tick, "ch": "<script>bad()</script>"}],
                      separators=(",", ":")).encode() + b"\n"


class CaptureTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "captures"
        self.root.mkdir()
        self.raw = row(1) + row(2, "marker", "visibility") + row(3)
        (self.root / NAME).write_bytes(self.raw)
        (self.root / OTHER).symlink_to(self.root / NAME)
        (self.root / "private.txt").write_text("secret")
        self.config = Path(self.tmp.name) / "config"
        self.config.mkdir()
        (self.config / "credential").write_bytes(b"test credential")
        self.root_patch = patch.object(captures, "ROOT", self.root)
        self.config_patch = patch.object(server, "CONFIG", self.config)
        self.root_patch.start()
        self.config_patch.start()

    def tearDown(self):
        self.config_patch.stop()
        self.root_patch.stop()
        self.tmp.cleanup()

    def test_list_and_seek_filter(self):
        listing = captures.list_files()
        self.assertEqual(listing["total_bytes"], len(self.raw))
        self.assertEqual([f["name"] for f in listing["files"]], [NAME])
        p = captures.page(NAME, limit=1)
        self.assertEqual(p["rows"][0]["record"][3]["k"], 1)
        p2 = captures.page(NAME, offset=p["next"], limit=1)
        self.assertEqual(p2["rows"][0]["record"][3]["k"], 2)
        self.assertEqual(captures.page(NAME, offset=1)["rows"][0]["record"][3]["k"], 2)
        self.assertEqual([r["record"][3]["k"] for r in captures.page(NAME, kind="tick")["rows"]], [1, 3])
        self.assertEqual(captures.page(NAME, tick=3)["rows"][0]["record"][3]["k"], 3)
        self.assertRaises(ValueError, captures.open_file, "../private.txt")
        self.assertRaises(OSError, captures.open_file, OTHER)

    def test_live_partial_line(self):
        with (self.root / NAME).open("ab") as f:
            f.write(b'["incomplete')
        p = captures.page(NAME)
        self.assertEqual(len(p["rows"]), 3)
        self.assertEqual(p["next"], len(self.raw))
        self.assertFalse(p["at_end"])

    def test_http_authorization_and_read_only_routes(self):
        httpd = server.serve(HOST, port=0)
        token = "test-session"
        version = hashlib.sha256((self.config / "credential").read_bytes()).digest()
        with server.sessions() as db, db:
            db.execute("INSERT INTO sessions VALUES (?, ?)", (server.digest(token), version))
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()

        def req(path, auth=False, method="GET", host=HOST):
            conn = http.client.HTTPConnection("127.0.0.1", httpd.server_port, timeout=5)
            headers = {"Host": host}
            if auth:
                headers["Cookie"] = server.COOKIE + "=" + token
            conn.request(method, path, headers=headers)
            res = conn.getresponse()
            result = res.status, res.read(), dict(res.getheaders())
            conn.close()
            return result

        try:
            for path in ("/captures", "/api/captures", f"/api/captures/{NAME}/page",
                         f"/api/captures/{NAME}/download"):
                self.assertEqual(req(path)[0], 401)
                self.assertEqual(req(path, True, host="bad.example")[0], 400)
            status, html, headers = req("/captures", True)
            self.assertEqual(status, 200)
            self.assertIn(b"Goondelf captures", html)
            self.assertIn("nonce-", headers["Content-Security-Policy"])
            self.assertEqual(req("/api/captures", True)[0], 200)
            status, body, _ = req(f"/api/captures/{NAME}/page?limit=1&kind=tick", True)
            self.assertEqual(status, 200)
            self.assertEqual(len(json.loads(body)["rows"]), 1)
            status, body, headers = req(f"/api/captures/{NAME}/download", True)
            self.assertEqual((status, body), (200, self.raw))
            self.assertIn("attachment", headers["Content-Disposition"])
            self.assertNotEqual(req(f"/api/captures/{OTHER}/download", True)[0], 200)
            self.assertNotEqual(req("/api/captures/../private.txt/download", True)[0], 200)
            self.assertNotEqual(req("/api/captures/%2e%2e%2fprivate.txt/download", True)[0], 200)
            self.assertEqual(req(f"/api/captures/{NAME}/page?limit=100000", True)[0], 400)
            self.assertNotEqual(req(f"/api/captures/{NAME}/download", True, method="POST")[0], 200)
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join()


if __name__ == "__main__":
    unittest.main()
