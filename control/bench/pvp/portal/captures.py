"""Read-only Worldfeed capture access; callers must authenticate first."""
import json
import os
import re
import stat
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path("/var/lib/rs-pvp-worldfeed/captures")
NAME = re.compile(r"stream-[0-9]{8}T[0-9]{2}Z-[0-9a-f]{12}\.jsonl")
SCAN_BYTES = 4 * 1024 * 1024
PAGE_BYTES = 1024 * 1024
MAX_LINE = 32 * 1024 * 1024


def list_files():
    if not ROOT.is_dir() or ROOT.is_symlink():
        return {"available": False, "files": [], "total_bytes": 0}
    entries = []
    for path in ROOT.iterdir():
        if not NAME.fullmatch(path.name):
            continue
        info = path.stat(follow_symlinks=False)
        if stat.S_ISREG(info.st_mode):
            entries.append({"name": path.name, "bytes": info.st_size,
                            "modified_utc": datetime.fromtimestamp(info.st_mtime, timezone.utc).isoformat()})
    entries.sort(key=lambda item: item["name"])
    return {"available": True, "files": entries,
            "total_bytes": sum(item["bytes"] for item in entries)}


def open_file(name):
    if not NAME.fullmatch(name):
        raise ValueError("Invalid capture filename.")
    fd = os.open(ROOT / name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode):
            raise ValueError("Not a capture file.")
        return os.fdopen(fd, "rb"), info.st_size
    except BaseException:
        os.close(fd)
        raise


def page(name, offset=0, limit=20, kind="all", tick=None):
    if offset < 0 or not 1 <= limit <= 100 or kind not in (
        "all", "tick", "roster", "hello", "marker", "send"
    ) or (tick is not None and tick < 0):
        raise ValueError("Invalid capture query.")
    stream, size = open_file(name)
    with stream:
        offset = min(offset, size)
        # A seek inside a row skips the partial row; cursors returned by this
        # function always point to a complete record boundary.
        if offset:
            stream.seek(offset - 1)
            if stream.read(1) != b"\n":
                stream.readline(min(MAX_LINE + 1, size - offset))
        start = stream.tell()
        rows = []
        returned_bytes = 0
        while stream.tell() < size and len(rows) < limit:
            pos = stream.tell()
            if pos - start >= SCAN_BYTES:
                break
            raw = stream.readline(min(MAX_LINE + 1, size - pos))
            if len(raw) > MAX_LINE:
                raise ValueError("Capture row exceeds supported limit.")
            if not raw.endswith(b"\n"):
                stream.seek(pos)
                break
            try:
                record = json.loads(raw)
                if not isinstance(record, list) or len(record) != 4 or not isinstance(record[3], dict):
                    raise ValueError("Invalid capture record")
                event = record[3]
                record_kind = record[2] if record[2] != "recv" else event.get("t")
                number = event.get("k", event.get("tick"))
            except (ValueError, TypeError, UnicodeError):
                record = [None, None, "invalid", {"raw": raw.decode("utf-8", "replace")}]
                record_kind, number = "invalid", None
            if (kind != "all" and kind != record_kind) or (tick is not None and number != tick):
                continue
            if rows and returned_bytes + len(raw) > PAGE_BYTES:
                stream.seek(pos)
                break
            rows.append({"offset": pos, "record": record})
            returned_bytes += len(raw)
        cursor = stream.tell()
    return {"name": name, "bytes": size, "start": start, "next": cursor,
            "at_end": cursor >= size, "rows": rows}


def dispatch(handler):
    """Return False for unrelated routes. GET only; called after session check."""
    parsed = urlsplit(handler.path)
    if parsed.path == "/captures":
        return handler.send(200, handler.server.capture_page)
    if parsed.path == "/api/captures":
        return handler.send(200, list_files())
    match = re.fullmatch(r"/api/captures/([^/]+)/(page|download)", parsed.path)
    if not match:
        return False
    name, action = match.groups()
    try:
        if action == "download":
            stream, size = open_file(name)
            with stream:
                handler.send_response(200)
                handler.send_header("Content-Type", "application/x-ndjson")
                handler.send_header("Content-Disposition", f'attachment; filename="{name}"')
                handler.send_header("Cache-Control", "no-store")
                handler.send_header("X-Content-Type-Options", "nosniff")
                handler.send_header("Referrer-Policy", "no-referrer")
                handler.send_header("Content-Length", str(size))
                handler.end_headers()
                # Snapshot length: don't chase the growth of the active file.
                remaining = size
                handler.connection.settimeout(10)
                try:
                    while remaining:
                        data = stream.read(min(256 * 1024, remaining))
                        if not data:
                            break
                        handler.wfile.write(data)
                        remaining -= len(data)
                except (OSError, TimeoutError):
                    handler.close_connection = True
            return True
        q = parse_qs(parsed.query, strict_parsing=True, max_num_fields=4)
        if set(q) - {"offset", "limit", "kind", "tick"} or any(len(v) != 1 for v in q.values()):
            raise ValueError("Invalid capture query.")
        return handler.send(200, page(name, int(q.get("offset", ["0"])[0]),
                                      int(q.get("limit", ["20"])[0]),
                                      q.get("kind", ["all"])[0],
                                      int(q["tick"][0]) if "tick" in q else None))
    except (FileNotFoundError, PermissionError):
        return handler.send(404, {"message": "Capture unavailable."})
    except (ValueError, OSError):
        return handler.send(400, {"message": "Invalid or unavailable capture."})
