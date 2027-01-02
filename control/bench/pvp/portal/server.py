"""Local-only control plane for the training account. HTTPS terminates at Nginx."""

from collections import deque
from contextlib import closing
import sqlite3
import re
import shutil
import fcntl
import getpass
import hashlib
from http.cookies import SimpleCookie, CookieError
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time

# With python -I the installed script directory is not on sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import tuning
import resources
import captures

sys.path.insert(
    0,
    str(
        Path.home() / ".local/bin"
        if __name__ == "__main__"
        else Path(__file__).resolve().parent.parent
    ),
)
from wilderness_capacity import bounds, capacity
import study_queue

HOME = Path.home()
DATA = HOME / ".local/share/rs-pvp"
CONFIG = HOME / ".config/rs-pvp-portal"
CLI = HOME / ".local/bin/rs-pvp"
COOKIE = "__Host-rspvp"
COOKIE_LIFETIME = 400 * 24 * 60 * 60
JOBS = {
    "tune": ["tune"],
    "auto": ["run", "--auto"],
    "rotate": ["rotate"],
    "research": ["research"],
    **{str(n): ["run", "--workers", str(n)] for n in range(1, 65)},
}


def derive(password, salt):
    return hashlib.scrypt(
        password.encode(), salt=salt, n=2**17, r=8, p=1, maxmem=256 * 1024**2
    )


def password_prompt():
    if not sys.stdin.isatty():
        raise SystemExit("Use an interactive terminal to set the portal password.")
    password = getpass.getpass("New training portal password (15–128 characters): ")
    if not 15 <= len(password) <= 128 or password != getpass.getpass(
        "Confirm password: "
    ):
        raise SystemExit("Passwords must match and contain 15–128 characters.")
    salt = secrets.token_bytes(16)
    with tempfile.NamedTemporaryFile(dir=CONFIG, delete=False) as f:
        f.write(salt + derive(password, salt))
    os.replace(f.name, CONFIG / "credential")


def digest(token):
    return hashlib.sha256(token.encode()).digest()


def sessions():
    return closing(sqlite3.connect(CONFIG / "sessions.sqlite"))


class Access:
    def __init__(self):
        path = CONFIG / "sessions.sqlite"
        path.touch(mode=0o600, exist_ok=True)
        with sessions() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS sessions (id BLOB PRIMARY KEY, version BLOB NOT NULL)"
            )
        self.failures = deque()

    def login(self, password, previous):
        now = time.monotonic()
        while self.failures and now - self.failures[0] >= 60:
            self.failures.popleft()
        if len(self.failures) >= 8:
            return 429, None
        saved = (CONFIG / "credential").read_bytes()
        if (
            len(saved) != 80
            or not isinstance(password, str)
            or not 15 <= len(password) <= 128
            or not secrets.compare_digest(saved[16:], derive(password, saved[:16]))
        ):
            self.failures.append(now)
            return 401, None
        token = secrets.token_urlsafe(32)
        version = hashlib.sha256(saved).digest()
        with sessions() as db, db:
            db.execute(
                "DELETE FROM sessions WHERE id = ? OR version != ?",
                (digest(previous), version),
            )
            db.execute("INSERT INTO sessions VALUES (?, ?)", (digest(token), version))
        return 200, token

    def csrf(self, token):
        if not token:
            return None
        version = hashlib.sha256((CONFIG / "credential").read_bytes()).digest()
        with sessions() as db:
            row = db.execute(
                "SELECT 1 FROM sessions WHERE id = ? AND version = ?",
                (digest(token), version),
            ).fetchone()
        if row:
            return hashlib.sha256(b"csrf:" + token.encode()).hexdigest()
        return None

    def logout(self, token):
        with sessions() as db, db:
            db.execute("DELETE FROM sessions WHERE id = ?", (digest(token),))


def busy():
    try:
        with (DATA / "trainer.lock").open("rb") as lock:
            fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
    except FileNotFoundError:
        return False
    except BlockingIOError:
        return True
    return False


def invoke(*args):
    return subprocess.run(
        args, check=True, capture_output=True, timeout=20, text=True
    ).stdout


def activity():
    if not busy():
        return "idle"
    for proc in Path("/proc").glob("[0-9]*"):
        try:
            if proc.stat().st_uid != os.getuid():
                continue
            args = (proc / "cmdline").read_bytes().split(b"\0")
        except OSError:
            continue
        if any(x.endswith((b"/research.py", b"/elastic.py")) for x in args):
            return "research"
        if (
            any(x.endswith((b"/wilderness.py", b"/run_wilderness.py")) for x in args)
            and b"run" in args
        ):
            return "wilderness"
        if any(x.endswith(b"rs-pvp-pursuit.py") for x in args) and b"run" in args:
            return "pursuit"
        if (
            any(x.endswith((b"rs-pvp-speed.py", b"/run_wilderness.py")) for x in args)
            and b"tune" in args
        ):
            return "tuning"
        if (
            any(
                x.endswith(
                    (b"autonomous.py", b"rs-pvp-speed.py", b"rs-pvp-near-misses.py")
                )
                for x in args
            )
            and b"run" in args
        ):
            return "training"
    return "busy"


UPDATE_STEPS = {
    "sync": ("sync",),
    "launcher": ("update-launcher",),
    "portal": ("portal", "update"),
}


def update_state():
    try:
        state = json.loads((DATA / "portal-update.json").read_bytes())
    except FileNotFoundError:
        return {}
    if (
        state["stage"] in ("queued", *UPDATE_STEPS)
        and time.time() - state["time"] > 600
    ):
        state["stage"] = "interrupted"
    return state


def publish_update(stage, **info):
    with tempfile.NamedTemporaryFile(dir=DATA, delete=False, mode="w") as f:
        json.dump(dict(stage=stage, time=time.time(), **info), f)
    os.replace(f.name, DATA / "portal-update.json")


def update():
    # A separate user job survives the portal's own restart. Neither the
    # command names nor the checkout are selectable by the HTTP caller.
    with (DATA / "portal-update.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        revision = ""
        for step, args in UPDATE_STEPS.items():
            publish_update(step, revision=revision)
            try:
                subprocess.run(
                    [CLI, *args],
                    check=True,
                    timeout=180,
                    stdin=subprocess.DEVNULL,
                    env=dict(os.environ, GIT_TERMINAL_PROMPT="0"),
                )
                if step == "sync":
                    revision = invoke(
                        "git", "-C", DATA / "main", "rev-parse", "HEAD"
                    ).strip()[:12]
            except (OSError, subprocess.SubprocessError):
                publish_update("failed", failed=step, revision=revision)
                raise
        publish_update("complete", revision=revision)


def handoff_ready(root):
    tasks = study_queue.read(root)
    pending = [j for j in tasks if j["status"] != "done"]
    if not pending or pending[0]["preset"] != "protection":
        return False
    first = pending[0]["number"]
    if [(j["number"], j["preset"], j["status"]) for j in pending[:3]] != [
            (first+i, key, "waiting") for i, key in enumerate(study_queue.EVOLUTION)]:
        return False
    previous = next((j for j in tasks if j["number"] == first-1), {})
    if previous.get("preset") != "longer" or previous["status"] != "done":
        return False
    review = json.loads((root/f"study-{first-1:03d}"/"review.json").read_bytes())
    return (review["phase"] == "review" and review["outcome"] == "benchmarked"
            and review["plan"]["number"] == first-1
            and len(review["rounds"]) == 4*previous["generations"])


def handoff():
    # Separate systemd job. Do not depend on an open tab or the portal process.
    root = (run_directory() / "research").resolve(strict=True)
    deadline = time.monotonic()+9*3600
    while time.monotonic() < deadline:
        jobs = study_queue.read(root)
        if not any(j["preset"]=="protection" and j["status"]=="waiting" for j in jobs):
            return
        if root != (run_directory() / "research").resolve(strict=True):
            return
        if not busy() and update_state().get("stage") not in ("queued", *UPDATE_STEPS):
            if handoff_ready(root):
                os.environ["RS_PVP_HANDOFF"] = "protection"
                os.execv(CLI, [str(CLI), "research"])
            return
        time.sleep(10)


def snapshot():
    current = (DATA / "current").resolve(strict=True)
    info = json.loads(invoke(CLI, "progress", "--json"))
    profile = current / "tuning.json"
    info.update(
        activity=activity(),
        release=current.name[:12],
        free_gib=round(shutil.disk_usage(current).free / 2**30, 1),
        tuning=None,
        max_workers=capacity() if not busy() else min(64, bounds()["cpus"]),
        resources=resources.summary(DATA),
        update=update_state(),
        watchdog=watchdog_state(),
        queue=study_queue.read(run_directory() / "research"),
        presets=study_queue.PRESETS,
        handoff=any(j["preset"]=="protection" and j["status"]=="waiting"
                    for j in study_queue.read(run_directory() / "research"))
                and subprocess.run(["systemctl","--user","is-active","--quiet",
                                    "rs-pvp-job@handoff.service"], timeout=5).returncode == 0,
    )
    try:
        info["practice"] = json.loads(
            (run_directory() / "wilderness/practice.json").read_text()
        )
    except (OSError, ValueError):
        pass
    try:
        report = json.loads(profile.read_bytes()) if profile.exists() else {}
        if not isinstance(report, dict):
            raise ValueError("Invalid tuning report")
        winner = report.get("winner")
        if winner and (
            not isinstance(winner, dict)
            or (
                winner.get("config") is not None and not tuning.config(winner["config"])
            )
            or not isinstance(winner.get("fps", 0), (int, float))
        ):
            raise ValueError("Invalid winning configuration")
        info["tuning"] = winner
        info["benchmarks"] = tuning.diagnostics(
            current,
            info["activity"] == "tuning",
            report,
            (DATA / "current").lstat().st_mtime,
        )
    except (OSError, ValueError, TypeError, IndexError, KeyError, OverflowError):
        info["benchmarks"] = {"status": "unavailable"}
    return info


def run_directory():
    return DATA / "current/src/control/bench/pvp/runs"


GATES = {
    "allCombat",
    "duel",
    "noVenueLoss",
    "noKitLoss",
    "headToHead",
    "noExtraTimeouts",
}


def canonical(value):
    return json.dumps(value, allow_nan=False, sort_keys=True, separators=(",", ":"))


def evidence(folder, name, optional=False):
    # Callers only supply fixed filenames and integer cycle/round numbers.
    path = folder / name
    if path.is_symlink() or path.parent.is_symlink() or folder.is_symlink():
        raise ValueError("Unexpected link")
    if optional and not path.exists():
        return None
    if not path.is_file() or path.stat().st_size > 4_000_000:
        raise ValueError("Missing or oversized evidence")
    return json.loads(path.read_bytes())


def repository_evidence(number, key):
    folder = DATA / "main/control/bench/pvp/breakthroughs" / f"cycle-{number:06d}"
    try:
        if not folder.exists():
            return None
        original = evidence(folder, "original-summary.json")
        result = evidence(folder, "confirmation.json")
        model = evidence(folder, "model.json")
        checks = result["checks"]
        if (
            hashlib.sha256(canonical(model).encode()).hexdigest() != key
            or original["cycle"] != number
            or original["candidate"] != key
            or result["candidate"] != key
            or result["baseline"] != original["baseline"]
            or set(checks) != GATES
            or any(type(v) is not bool for v in checks.values())
            or result["passed"] != all(checks.values())
        ):
            raise ValueError()
        return dict(
            checks=checks,
            comparison=result["comparison"],
            fights=result["fights"],
            seeds=result["seeds"],
        )
    except (KeyError, OSError, ValueError, TypeError):
        return dict(error="Archive could not be verified")


def archive(number=None):
    root = run_directory() / "autonomous"
    if root.is_symlink() or root.parent.is_symlink():
        raise ValueError("Unexpected link")
    if number is None:
        rows = []
        for folder in sorted(root.glob("cycle-" + "[0-9]" * 6), reverse=True):
            n = int(folder.name[-6:])
            try:
                report = evidence(folder, "summary.json", True)
                if report is None:
                    continue
                if report["cycle"] != n or not 1 <= report["rounds"] <= 64:
                    raise ValueError()
                pop = evidence(folder, "population.json", True) or {}
                rows.append(
                    dict(
                        cycle=n,
                        outcome=report["outcome"],
                        chosen=report["selected"],
                        protocol=(evidence(folder, "search.json", True) or {}).get(
                            "version", 1
                        ),
                        validation=[
                            {
                                k: s[k]
                                for k in (
                                    "wins",
                                    "games",
                                    "byVenue",
                                    "byKit",
                                    "paired",
                                    "timeouts",
                                )
                                if k in s
                            }
                            for s in report["validation"]
                        ],
                        candidate=report.get("candidate"),
                        checks=report.get("checks", {}),
                        wins=report.get("wins", {}),
                        parents=[p["cycle"] for p in pop.get("parents", [])],
                        lineup=(evidence(folder, "lineup.json", True) or {}).get(
                            "version"
                        ),
                        selections=[
                            evidence(folder, f"round-{i:02d}/result.json")["selected"]
                            for i in range(1, report["rounds"] + 1)
                        ],
                    )
                )
            except (KeyError, TypeError, ValueError, OSError):
                rows.append(dict(cycle=n, outcome="incomplete"))
        return dict(rows=rows)

    folder = root / f"cycle-{number:06d}"
    saved = evidence(folder, "breakthrough.json")
    report = evidence(folder, "summary.json")
    model = saved["model"]
    key = hashlib.sha256(canonical(model).encode()).hexdigest()
    ref = evidence(folder, "referee/result.json")
    val = evidence(folder, "validation/result.json")
    if (
        saved["report"] != report
        or report["outcome"] != "breakthrough"
        or report["cycle"] != number
        or report["candidate"] != key
        or model != evidence(folder, "candidate.json")
        or ref["candidate"] != key
        or report["baseline"] != ref["baseline"]
        or ref["passed"] is not True
        or report["checks"] != ref["checks"]
        or set(ref["checks"]) != GATES
        or not all(x is True for x in ref["checks"].values())
        or val["scores"] != report["validation"]
        or val["winner"] != report["selected"]
        or type(val["winner"]) is not int
        or not 2 <= val["winner"] < len(val["scores"])
        or val["scores"][val["winner"]]["digest"] != key
        or report["wins"]
        != {
            k: [r["incumbent"]["success"], r["challenger"]["success"]]
            for k, r in ref["comparison"].items()
        }
    ):
        raise ValueError("Inconsistent breakthrough")
    bundle = dict(
        schema=1,
        release=(DATA / "current").resolve(strict=True).name,
        report=report,
        model=model,
        referee=ref,
        validation=val,
        plans={
            p: evidence(folder, p + ".json", True)
            for p in ("lineup", "population", "referee-plan", "search")
        },
    )
    raw = canonical(bundle)
    return dict(
        sha256=hashlib.sha256(raw.encode()).hexdigest(),
        bundle=raw,
        archive=repository_evidence(number, key),
    )


def watchdog_state():
    path = DATA / "watchdog.json"
    return json.loads(path.read_bytes()) if path.exists() else {}


def record_watch(**info):
    prior = watchdog_state()
    events = prior.get("events", [])
    if info.get("result") != prior.get("result"):
        events = [
            *events,
            dict(
                time=int(info.get("checked") or time.time()), result=info.get("result")
            ),
        ][-12:]
    info["events"] = events
    with tempfile.NamedTemporaryFile(dir=DATA, delete=False, mode="w") as f:
        json.dump(info, f)
    os.replace(f.name, DATA / "watchdog.json")


def watchdog():
    # Serialize with the portal's pause/start actions. The launcher also
    # holds the existing trainer lock across both jobs and their handoffs.
    with (DATA / "watchdog.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        state = watchdog_state()
        if not state.get("enabled"):
            return
        last_check = state.get("checked", 0)
        state["checked"] = time.time()
        root = run_directory()
        if state["release"] != str((DATA / "current").resolve(strict=True)):
            state.update(enabled=False, result="Release changed")
        elif (root / "rotation.stop").exists():
            state.update(enabled=False, result="Paused")
        elif update_state().get("stage") in ("queued", *UPDATE_STEPS):
            state.update(result="Updating")
        elif busy():
            info = json.loads(invoke(CLI, "progress", "--json"))
            total = info["fights"] + (info.get("pursuit") or {}).get("fights", 0)
            wild = info.get("wilderness") or {}
            total += wild.get("fights", 0)
            # Require two observations of the same run across all ledgers.
            # A long evaluation or one empty throughput window is normal.
            fingerprint = [
                total,
                info["status"].get("updated"),
                wild.get("status", {}).get("updated"),
                (info.get("pursuit") or {}).get("status", {}).get("updated"),
            ]
            same = state.get("sample") == fingerprint
            state.update(sample=fingerprint, saved=total, result="Active")
            if same and state["checked"] - last_check >= 1790:
                state.update(result="No new batches")
                unit = "rs-pvp-job@rotate.service"
                started = invoke(
                    "systemctl",
                    "--user",
                    "show",
                    unit,
                    "--property=ActiveEnterTimestampMonotonic",
                    "--value",
                ).strip()
                uptime = float(Path("/proc/uptime").read_text().split()[0])
                if (
                    started.isdigit()
                    and int(started) > 0
                    and uptime - int(started) / 1e6 >= 1800
                    and invoke("systemctl", "--user", "is-active", unit).strip()
                    == "active"
                    and not (root / "rotation.stop").exists()
                ):
                    invoke("systemctl", "--user", "--no-block", "restart", unit)
                    state.pop("sample", None)
                    state.update(
                        result="Stalled training restart requested",
                        attempts=state.get("attempts", 0) + 1,
                    )
        else:
            try:
                invoke("systemctl", "--user", "start", "rs-pvp-job@rotate.service")
            except (OSError, subprocess.SubprocessError):
                record_watch(**dict(state, result="Recovery failed"))
                raise
            state.pop("sample", None)
            state.update(
                result="Resume requested", attempts=state.get("attempts", 0) + 1
            )
        record_watch(**state)


def control(action):
    with (DATA / "watchdog.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        return locked_control(action)


def locked_control(action):
    if action == "pause":
        job = activity()
        if watchdog_state().get("enabled"):
            record_watch(enabled=False, result="Paused")
            invoke(CLI, "stop")
            return 202, "Training pause requested. Recovery disabled."
        if job == "pursuit":
            invoke(CLI, "pursuit", "stop")
            return 202, "Pursuit pause requested. Active blocks will finish."
        if job not in ("training", "wilderness", "research"):
            return 409, "No active trainer to pause."
        invoke(CLI, "stop")
        return 202, "Pause requested. Active blocks will finish."
    if update_state().get("stage") in ("queued", *UPDATE_STEPS):
        return 409, "An update is already running."
    if action == "update":
        publish_update("queued")
        try:
            invoke("systemctl", "--user", "start", "rs-pvp-job@update.service")
        except (OSError, subprocess.SubprocessError):
            publish_update("failed", failed="job submission")
            raise
        return 202, "Update submitted. The portal will reconnect automatically."
    if action not in JOBS:
        return 400, "Unknown control."
    if busy():
        return 409, "Training, tuning or a build is already active."
    if action.isdecimal() and int(action) > capacity():
        return 409, "Insufficient CPU or memory for this worker count."
    if (
        action in ("auto", "rotate", "research")
        and not (DATA / "current/tuning.json").is_file()
    ):
        return 409, "Tune this release first."
    if action == "rotate":
        release = str((DATA / "current").resolve(strict=True))
        invoke("systemctl", "--user", "enable", "--now", "rs-pvp-watch.timer")
        record_watch(enabled=True, release=release, started=time.time(), result="Armed")
    elif watchdog_state().get("enabled"):
        record_watch(enabled=False, result="Mode changed")
    invoke("systemctl", "--user", "start", f"rs-pvp-job@{action}.service")
    return 202, "Job submitted."


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, code, data, cookie=None):
        page = isinstance(data, bytes)
        body = data if page else json.dumps(data).encode()
        self.send_response(code)
        self.send_header(
            "Content-Type",
            ("text/html" if page else "application/json") + "; charset=utf-8",
        )
        if code == 200 and self.path == "/api/resources":
            self.send_header(
                "Content-Disposition",
                'attachment; filename="wilderness-resources.json"',
            )
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'nonce-"
            + self.server.nonce
            + "'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        )
        if cookie is not None:
            self.send_header(
                "Set-Cookie",
                f"{COOKIE}={cookie}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={COOKIE_LIFETIME if cookie else 0}",
            )
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.dispatch(False)

    def do_POST(self):
        self.dispatch(True)

    def dispatch(self, post):
        try:
            if self.headers.get("Host") != self.server.host:
                return self.send(400, {})
            if not post and self.path == "/":
                return self.send(200, self.server.page)
            access = self.server.access
            cookies = SimpleCookie(self.headers.get("Cookie", ""))
            token = cookies[COOKIE].value if COOKIE in cookies else ""
            body = {}
            if post:
                if (
                    self.headers.get("Origin") != "https://" + self.server.host
                    or self.headers.get("Content-Type") != "application/json"
                ):
                    return self.send(403, {})
                n = int(self.headers.get("Content-Length", "0"))
                if not 0 < n <= 2048:
                    return self.send(413, {})
                body = json.loads(self.rfile.read(n))
                if not isinstance(body, dict):
                    return self.send(400, {})
                if self.path == "/api/login":
                    code, cookie = access.login(body.get("password"), token)
                    return self.send(code, {}, cookie)
            csrf = access.csrf(token)
            if not csrf:
                return self.send(401, {})
            if not post and (self.path == "/captures" or self.path == "/api/captures" or self.path.startswith("/api/captures/")):
                if captures.dispatch(self) is False:
                    return self.send(404, {})
                return
            if not post and self.path == "/api/resources":
                return self.send(200, resources.history(DATA))
            study = re.fullmatch(r"/api/research/([0-9]{3})", self.path)
            if not post and study:
                path = (
                    run_directory() / "research" / ("study-" + study[1]) / "review.json"
                )
                if not path.is_file():
                    return self.send(404, {})
                return self.send(200, json.loads(path.read_bytes()))
            if not post and self.path == "/api/research":
                reports = sorted(
                    (run_directory() / "research").glob("study-???/review.json")
                )
                if not reports:
                    return self.send(404, {})
                return self.send(200, json.loads(reports[-1].read_bytes()))
            if not post and self.path == "/api/history":
                return self.send(200, archive())
            match = re.fullmatch(r"/api/breakthrough/([0-9]{1,6})", self.path)
            if not post and match:
                try:
                    return self.send(200, archive(int(match[1])))
                except (ValueError, KeyError, TypeError, IndexError, OSError):
                    return self.send(
                        409,
                        dict(message="Missing or inconsistent breakthrough evidence."),
                    )
            if not post and self.path == "/api/progress":
                try:
                    progress = snapshot()
                except (subprocess.SubprocessError, OSError, ValueError, KeyError):
                    # Authenticated operators must still be able to install a
                    # reporting fix. Do not fabricate a job state or fight count.
                    progress = dict(unavailable=True, update=update_state())
                return self.send(200, dict(csrf=csrf, progress=progress), token)
            if post:
                if not secrets.compare_digest(
                    self.headers.get("X-CSRF", "").encode(), csrf.encode()
                ):
                    return self.send(403, {})
                if self.path == "/api/queue":
                    root = run_directory() / "research"
                    try:
                        if body.get("action") == "add":
                            number = study_queue.add(
                                root, body.get("preset"), body.get("generations")
                            )
                            msg = f"Added study {number}."
                            if body.get("preset") == "evolution":
                                try:
                                    invoke("systemctl","--user","start","rs-pvp-job@handoff.service")
                                except (OSError, subprocess.SubprocessError):
                                    study_queue.remove(root, number)
                                    raise ValueError("Could not schedule the automatic start")
                                msg = f"Added studies {number}–{number+2} after the extension."
                        elif (
                            body.get("action") == "remove"
                            and type(body.get("number")) is int
                        ):
                            study_queue.remove(root, body["number"])
                            msg = "Removed waiting study."
                        else:
                            return self.send(400, {})
                    except ValueError as exc:
                        return self.send(409, dict(message=str(exc)))
                    return self.send(200, dict(message=msg), token)
                if self.path == "/api/logout":
                    access.logout(token)
                    return self.send(200, {}, "")
                if self.path == "/api/control" and isinstance(body.get("action"), str):
                    code, message = control(body["action"])
                    return self.send(code, dict(message=message), token)
            self.send(404, {})
        except (ValueError, CookieError):
            self.send(400, {})
        except (OSError, subprocess.SubprocessError, KeyError, sqlite3.Error):
            self.send(503, dict(message="Operation failed. Check the trainer service."))


def serve(host, port=8765):
    server = HTTPServer(("127.0.0.1", port), Handler)
    server.access = Access()
    server.host = host
    server.nonce = secrets.token_urlsafe(24)
    server.page = (
        Path(__file__)
        .with_name("index.html")
        .read_bytes()
        .replace(b"NONCE", server.nonce.encode())
    )
    server.capture_page = (
        Path(__file__).with_name("captures.html").read_bytes()
        .replace(b"NONCE", server.nonce.encode())
    )
    return server


if __name__ == "__main__":
    os.umask(0o077)
    if sys.argv[1:] == ["password"]:
        password_prompt()
    elif sys.argv[1:] == ["job", "update"]:
        update()
    elif sys.argv[1:] == ["job", "handoff"]:
        handoff()
    elif sys.argv[1:] == ["job", "watch"]:
        watchdog()
    elif sys.argv[1] == "job":
        os.execv(CLI, [str(CLI), *JOBS[sys.argv[2]]])
    else:
        resources.start(DATA, run_directory())
        serve((CONFIG / "hostname").read_text().strip()).serve_forever()

