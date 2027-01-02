import http.client
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch
import server as s


class Portal(unittest.TestCase):
    def test_queue(self):
        body = dict(action="add", preset="intent", generations=4)
        self.assertEqual(self.call("queue", body)[0], 401)
        self.csrf = self.login()
        self.assertEqual(self.call("queue", dict(body, preset="invalid"))[0], 409)
        self.assertEqual(self.call("queue", dict(body, generations=0))[0], 409)
        self.assertEqual(self.call("queue", body)[0], 200)
        self.assertEqual(self.call("queue", dict(action="remove", number=2))[0], 200)

    def test_study_export(self):
        self.assertEqual(self.call("research")[0], 401)
        self.login()
        self.assertEqual(self.call("research")[0], 404)
        folder = s.run_directory() / "research/study-001"
        folder.mkdir(parents=True)
        (folder / "review.json").write_text('{"phase":"review"}')
        (folder / "parent.json").write_text('{"private":true}')
        self.assertEqual(self.call("research"), (200, {"phase": "review"}))
        self.assertEqual(self.call("research/001"), (200, {"phase": "review"}))
        self.assertEqual(self.call("research/001/parent.json")[0], 404)

    def test_archive(self):
        path = "breakthrough/19"
        self.assertEqual(self.call(path)[0], 401)
        self.assertEqual(self.call("history")[0], 401)
        self.login()
        self.assertEqual(self.call("breakthrough/../credential")[0], 404)
        self.assertEqual(self.call(path)[0], 409)
        root = s.run_directory() / "autonomous/cycle-000019"

        def save(name, value):
            file = root / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(json.dumps(value))

        model = {"x": 1.0}
        key = s.hashlib.sha256(s.canonical(model).encode()).hexdigest()
        scores = [{}, {}, dict(digest=key)]
        checks = dict.fromkeys(s.GATES, True)
        report = dict(
            cycle=19,
            candidate=key,
            baseline="b",
            rounds=1,
            checks=checks,
            selected=2,
            validation=scores,
            outcome="breakthrough",
            wins={"combat": [2, 3]},
        )
        save("summary.json", report)
        save("breakthrough.json", dict(report=report, model=model))
        save("candidate.json", model)
        save("round-01/result.json", dict(selected=3))
        save("validation/result.json", dict(winner=2, scores=scores))
        save(
            "referee/result.json",
            dict(
                candidate=key,
                baseline="b",
                passed=True,
                checks=checks,
                comparison={
                    "combat": dict(
                        incumbent=dict(success=2), challenger=dict(success=3)
                    )
                },
            ),
        )
        self.assertEqual(self.call("history")[1]["rows"][0]["selections"], [3])
        data = self.call(path)[1]
        self.assertEqual(
            s.hashlib.sha256(data["bundle"].encode()).hexdigest(), data["sha256"]
        )
        self.assertEqual(json.loads(data["bundle"])["model"], model)
        self.assertIsNone(data["archive"])
        folder = self.root / "main/control/bench/pvp/breakthroughs/cycle-000019"
        folder.mkdir(parents=True)
        (folder / "model.json").write_text(json.dumps(model))
        (folder / "original-summary.json").write_text(json.dumps(report))
        fresh = dict(
            checks=dict(checks, duel=False),
            candidate=key,
            baseline="b",
            passed=False,
            comparison={},
            fights=7808,
            seeds=704,
        )
        (folder / "confirmation.json").write_text(json.dumps(fresh))
        second = self.call(path)[1]
        self.assertFalse(second["archive"]["checks"]["duel"])
        self.assertEqual(second["sha256"], data["sha256"])
        (folder / "model.json").write_text("{}")
        self.assertIn("error", self.call(path)[1]["archive"])
        save("candidate.json", {})
        self.assertEqual(self.call(path)[0], 409)
        (root / "candidate.json").unlink()
        (root / "candidate.json").symlink_to(self.credential)
        self.assertEqual(self.call(path)[0], 409)

    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.enterContext(patch.multiple(s, CONFIG=self.root, DATA=self.root))
        self.password = "private test account"
        self.credential = self.root / "credential"
        with (
            patch.object(s.sys.stdin, "isatty", return_value=True),
            patch.object(s.getpass, "getpass", return_value=self.password),
        ):
            s.password_prompt()
        self.assertNotIn(self.password.encode(), self.credential.read_bytes())
        self.assertEqual(self.credential.stat().st_mode & 0o777, 0o600)
        self.server = s.serve("trainer.local", 0)
        self.addCleanup(self.server.server_close)
        thread = threading.Thread(target=self.server.serve_forever, args=(0.05,))
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.server.shutdown)
        self.cookie = self.csrf = ""

    def call(self, path, body=None, origin="https://trainer.local"):
        conn = http.client.HTTPConnection(*self.server.server_address, timeout=5)
        headers = {
            "Host": "trainer.local",
            "Origin": origin,
            "Content-Type": "application/json",
            "X-CSRF": self.csrf,
            "Cookie": self.cookie,
        }
        conn.request(
            "GET" if body is None else "POST",
            "/api/" + path,
            None if body is None else json.dumps(body),
            headers,
        )
        res = conn.getresponse()
        data = json.loads(res.read())
        cookie = res.getheader("Set-Cookie")
        self.last_cookie = cookie
        if cookie:
            for part in ["Secure", "HttpOnly", "SameSite=Strict"]:
                self.assertIn(part, cookie)
            self.cookie = cookie.split(";")[0]
        conn.close()
        return res.status, data

    def login(self):
        self.assertEqual(self.call("login", dict(password=self.password))[0], 200)
        with patch.object(s, "snapshot", return_value={}):
            return self.call("progress")[1]["csrf"]

    def test_reporting_failure_keeps_authenticated_update_available(self):
        with patch.object(
            s, "snapshot", side_effect=s.subprocess.CalledProcessError(1, "progress")
        ):
            self.assertEqual(self.call("progress")[0], 401)
            self.login()
            response = self.call("progress")[1]
            self.assertTrue(response["progress"]["unavailable"])
            self.assertNotIn("fights", response["progress"])
            self.assertEqual(self.call("control", dict(action="update"))[0], 403)
            self.csrf = response["csrf"]
            with patch.object(s, "invoke") as invoke:
                self.assertEqual(self.call("control", dict(action="update"))[0], 202)
                invoke.assert_called_once_with(
                    "systemctl", "--user", "start", "rs-pvp-job@update.service"
                )

    def test_boundary(self):
        pause = dict(action="pause")
        self.assertEqual(self.call("progress")[0], 401)
        self.assertEqual(self.call("control", pause)[0], 401)
        csrf = self.login()
        self.assertEqual(self.call("control", pause)[0], 403)
        self.csrf = csrf
        self.assertEqual(self.call("control", pause, "https://other.invalid")[0], 403)
        with patch.object(s, "invoke") as invoke:
            self.assertEqual(self.call("control", dict(action="prepare"))[0], 400)
            self.assertEqual(self.call("control", dict(action="1; sh"))[0], 400)
            invoke.assert_not_called()
            with patch.object(s, "activity", return_value="training"):
                self.assertEqual(self.call("control", pause)[0], 202)
                invoke.assert_called_once_with(s.CLI, "stop")
        old = self.cookie
        self.assertEqual(self.call("logout", {})[0], 200)
        self.cookie = old
        self.assertEqual(self.call("control", pause)[0], 401)

    def test_persistent_sessions(self):
        self.csrf = self.login()
        db = self.root / "sessions.sqlite"
        self.assertEqual(db.stat().st_mode & 0o777, 0o600)
        self.assertNotIn(self.cookie.split("=", 1)[1].encode(), db.read_bytes())
        self.server.access = s.Access()
        self.last_cookie = None
        with (
            patch.object(
                s.time, "monotonic", return_value=s.time.monotonic() + 500 * 86400
            ),
            patch.object(s, "snapshot", return_value={}),
        ):
            code, data = self.call("progress")
            self.assertEqual(code, 200)
            self.assertEqual(data["csrf"], self.csrf)
            self.assertIn("Max-Age=34560000", self.last_cookie)
        old = self.cookie
        self.assertEqual(self.call("logout", {})[0], 200)
        self.assertIn("Max-Age=0", self.last_cookie)
        self.server.access = s.Access()
        self.cookie = old
        self.assertEqual(self.call("progress")[0], 401)

    def test_rotate_and_limit(self):
        self.csrf = self.login()
        self.credential.write_bytes(os.urandom(80))
        self.assertEqual(self.call("control", dict(action="tune"))[0], 401)
        for _ in range(8):
            self.assertEqual(self.call("login", dict(password="bad"))[0], 401)
        self.assertEqual(self.call("login", dict(password=self.password))[0], 429)

    def test_resources_and_limits(self):
        self.assertEqual(self.call("resources")[0], 401)
        self.csrf = self.login()
        self.assertEqual(self.call("resources"), (200, []))
        with (
            patch.object(s, "capacity", return_value=12),
            patch.object(s, "invoke") as invoke,
        ):
            self.assertEqual(s.control("13")[0], 409)
            invoke.assert_not_called()
            self.assertEqual(s.control("12")[0], 202)
            invoke.assert_called_once_with(
                "systemctl", "--user", "start", "rs-pvp-job@12.service"
            )

    def test_job_lock(self):
        self.enterContext(patch.object(s, "capacity", return_value=12))
        with patch.object(s, "invoke") as invoke:
            with (self.root / "trainer.lock").open("w") as lock:
                s.fcntl.flock(lock, s.fcntl.LOCK_EX)
                self.assertEqual(s.control("tune")[0], 409)
            self.assertEqual(s.control("auto")[0], 409)
            invoke.assert_not_called()
            self.assertEqual(s.control("4")[0], 202)
            invoke.assert_called_once_with(
                "systemctl", "--user", "start", "rs-pvp-job@4.service"
            )

    def test_authenticated_benchmarks(self):
        self.csrf = self.login()
        current = self.root / "current"
        current.mkdir()
        profile = current / "tuning.json"
        baseline = dict(
            config=None, seconds=100, fps=17.28, fights=1728, digest="f" * 64
        )
        profile.write_text(json.dumps(dict(winner=baseline, trials=[baseline])))
        with (
            patch.object(s, "invoke", return_value='{"fights":43008}'),
            patch.object(s.tuning, "journal", return_value=[]),
        ):
            report = self.call("progress")[1]["progress"]
            self.assertEqual(report["benchmarks"]["status"], "complete")
            self.assertEqual(report["benchmarks"]["rows"], [baseline])
            profile.write_text("{")
            report = self.call("progress")[1]["progress"]
            self.assertEqual(report["benchmarks"]["status"], "unavailable")
            self.assertEqual(report["fights"], 43008)

    def test_update_via_authenticated_job(self):
        cmd = {"action": "update"}
        self.assertEqual(self.call("control", cmd)[0], 401)
        token = self.login()
        self.assertEqual(self.call("control", cmd)[0], 403)
        self.csrf = token
        with (
            patch.object(s, "invoke") as invoke,
            patch.object(s, "busy", return_value=True),
        ):
            self.assertEqual(
                self.call("control", cmd, "https://elsewhere.invalid")[0], 403
            )
            self.assertEqual(self.call("control", cmd)[0], 202)
            invoke.assert_called_once_with(
                "systemctl", "--user", "start", "rs-pvp-job@update.service"
            )
            s.publish_update("launcher")
            self.assertEqual(self.call("control", cmd)[0], 409)
            self.assertEqual(self.call("control", {"action": "tune"})[0], 409)
            self.assertEqual(invoke.call_count, 1)

    def test_update_commands_and_error(self):
        with (
            patch.object(s, "invoke", return_value="a" * 40),
            patch.object(s.subprocess, "run") as run,
        ):
            s.update()
            self.assertEqual(
                [c.args[0] for c in run.call_args_list],
                [
                    [s.CLI, "sync"],
                    [s.CLI, "update-launcher"],
                    [s.CLI, "portal", "update"],
                ],
            )
            self.assertEqual(s.update_state()["revision"], "a" * 12)
            self.assertEqual(s.update_state()["stage"], "complete")
            run.reset_mock()
            run.side_effect = [None, s.subprocess.CalledProcessError(1, "fail")]
            with self.assertRaises(s.subprocess.CalledProcessError):
                s.update()
            self.assertEqual(run.call_count, 2)
            self.assertEqual(s.update_state()["failed"], "launcher")

    def test_retired_job_and_legacy_pause(self):
        self.csrf = self.login()
        with patch.object(s, "invoke") as invoke:
            self.assertEqual(self.call("control", dict(action="pursuit"))[0], 400)
            invoke.assert_not_called()
            with patch.object(s, "activity", return_value="wilderness"):
                self.assertEqual(self.call("control", dict(action="pause"))[0], 202)
                invoke.assert_called_once_with(s.CLI, "stop")
            invoke.reset_mock()
            with patch.object(s, "activity", return_value="pursuit"):
                self.assertEqual(self.call("control", dict(action="pause"))[0], 202)
                invoke.assert_called_once_with(s.CLI, "pursuit", "stop")


class Handoff(unittest.TestCase):
    def test_only_after_review(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        with s.study_queue.edit(root) as items:
            items.append(dict(number=29,status="running",preset="longer",
                              generations=128,parentStudy=25))
        s.study_queue.add(root,"evolution",4)
        self.assertFalse(s.handoff_ready(root))
        with s.study_queue.edit(root) as items:
            items[0]["status"]="done"
        report = root/"study-029"/"review.json"
        report.parent.mkdir()
        record = dict(plan=dict(number=29),phase="review",outcome="benchmarked",rounds=[{}]*511)
        report.write_text(json.dumps(record))
        self.assertFalse(s.handoff_ready(root))
        record["rounds"].append({})
        report.write_text(json.dumps(record))
        self.assertTrue(s.handoff_ready(root))
        s.study_queue.remove(root,31)
        self.assertFalse(s.handoff_ready(root))
