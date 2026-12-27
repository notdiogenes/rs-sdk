"""Disposable RuneScape game, gateway, Lite client, and save lifecycle."""

from contextlib import ExitStack, contextmanager
from hashlib import sha256
import json
import os
from pathlib import Path
import secrets
import shutil
import signal
import socket
import subprocess
import time
from urllib.request import ProxyHandler, build_opener

from suite import require, write

TOOLS = Path(__file__).resolve().parent
HTTP = build_opener(ProxyHandler({}))
TICK_MS = 400


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def stop(process):
    if process.poll() is not None:
        return
    # POSIX fault cases can suspend a worker. Windows has no SIGCONT.
    if hasattr(signal, "SIGCONT"):
        process.send_signal(signal.SIGCONT)
    process.terminate()
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()


def wait_for(callback, processes, timeout, message):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        for process in processes:
            if process.poll() is not None:
                raise RuntimeError(f"{message}: process {process.pid} exited {process.returncode}")
        result = callback()
        if result:
            return result
        time.sleep(0.25)
    raise RuntimeError(message)


def read_json(url):
    try:
        with HTTP.open(url, timeout=2) as response:
            return json.load(response)
    except (OSError, ValueError):
        return None


def local_ports(world):
    if world is not None:
        return tuple(base + world for base in (43600, 8900, 8950, 8990, 7800))
    with ExitStack() as stack:
        sockets = [stack.enter_context(socket.socket()) for _ in range(5)]
        for probe in sockets:
            probe.bind(("127.0.0.1", 0))
        return tuple(probe.getsockname()[1] for probe in sockets)


class LocalGame:
    def __init__(self, candidate, engine, bun, directory, world, account):
        self.candidate = candidate
        self.engine = engine
        self.bun = bun
        self.directory = directory
        self.account = account
        self.profile = "sp" + secrets.token_hex(8)
        self.profile_dir = engine / "server/engine/data/players" / self.profile
        self.save = self.profile_dir / f"{account}.sav"
        self.engine_port, self.web_port, self.management_port, self.hiscores_port, self.gateway_port = local_ports(world)
        self.bot_env = directory / "bot.env"
        self.processes = []
        self.resource_processes = []
        self.scripts = []
        self.lite = None
        self.engine_args = []
        self.engine_env = {}
        self.task_env = {
            "BOT_USERNAME": account,
            "PASSWORD": secrets.token_hex(9),
            "SERVER": f"127.0.0.1:{self.web_port}",
            "GATEWAY_URL": f"ws://127.0.0.1:{self.gateway_port}",
            "SHOW_CHAT": "false",
            "RS_ACTIVITY_AUDIT": "1",
            "RS_LITE_BACKEND": "bun",
            "RS_LITE_BOT_ENV": str(self.bot_env),
            # Optional reuse of CRC-keyed Lite assets across disposable worlds.
            # Profiles, bot credentials and saves stay unique to this fixture.
            "RS_LITE_CACHE_DIR": os.environ.get("RS_BENCH_LITE_CACHE_DIR") or str(directory / "cache"),
        }

    simulation = None

    def simulation_events(self):
        """An engine event can support an adapter's trigger check. Verify its local effect separately."""
        path = self.directory / "simulation.jsonl"
        if not self.simulation or not path.exists():
            return []
        return [json.loads(line) for line in path.read_text().splitlines(keepends=True) if line.endswith("\n")]

    def simulate(self, seed, faults, drop_at):
        self.simulation = dict(seed=seed, faults=faults, dropAt=drop_at, account=self.account,
                               events=str(self.directory / "simulation.jsonl"))
        self.task_env.update(RS_BENCH_ACK=str(self.directory / "controller.ack"), RS_BENCH_TICK_MS=str(TICK_MS),
                             LITE_SOCKET_WAKEUP="true",
                             RS_TOOLKIT_PLANNER_SOCKET="")

    def prepare_engine(self, helper, env, allowed):
        """Attach a project fixture to this world's server, never the controller or gateway."""
        path = Path(helper).resolve()
        require(not self.processes and path in allowed, "Unknown or late engine preload")
        if self.scope:
            require(path in self.scope["preloads"], "Engine preload outside case scope")
        require(isinstance(env, dict) and all(isinstance(k, str) and k.startswith("RS_BENCH_") and
                isinstance(v, str) for k, v in env.items()), "Expected RS_BENCH_ engine parameters")
        self.engine_args = ["--preload", path]
        self.engine_env = dict(env)

    def _spawn(self, command, cwd, env, log):
        with (self.directory / log).open("x") as stream:
            process = subprocess.Popen(command, cwd=cwd, env=dict(os.environ, **env),
                                       stdout=stream, stderr=subprocess.STDOUT)
        self.processes.append(process)
        # Only stable roles go into the trace. Adapter log names can contain account details.
        role = {"engine.log": "engine", "gateway.log": "gateway", "seed.log": "seed",
                "lite.log": "lite", "reload-lite.log": "lite", "reattach-lite.log": "lite",
                "logout.log": "logout"}.get(log, "script")
        self.resource_processes.append((process, role))
        return process

    @contextmanager
    def started(self, config, *, checkpoint=None):
        ports = (self.engine_port, self.web_port, self.management_port, self.hiscores_port, self.gateway_port)
        for port in ports:
            with socket.socket() as probe:
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                probe.bind(("127.0.0.1", port))
        self.bot_env.touch(mode=0o600, exist_ok=False)
        self.bot_env.write_text("".join(f"{key}={value}\n" for key, value in self.task_env.items()))
        self.profile_dir.mkdir(parents=True)
        try:
            if checkpoint is not None:
                require(config is None and self.simulation and not self.scope,
                        "Saved checkpoints are for unscoped simulations only")
                shutil.copyfile(checkpoint, self.save)
            else:
                write(self.directory / "seed-config.json", config)
                seed = self._spawn([self.bun, TOOLS / "seed.ts", self.candidate, self.save,
                                    self.directory / "seed-config.json"], self.candidate, {}, "seed.log")
                require(seed.wait(timeout=30) == 0, "Save generation failed; see seed.log")
            shutil.copyfile(self.save, self.directory / "initial.sav")
            entry = "tools/lockstep/engine.ts" if self.simulation else "src/app.ts"
            engine = self._spawn([self.bun, *self.engine_args, entry], self.engine / "server/engine", {
                **self.engine_env,
                **({"RS_BENCH_SIM": json.dumps(self.simulation), "EASY_STARTUP": "false"} if self.simulation else {}),
                "NODE_PORT": str(self.engine_port), "WEB_PORT": str(self.web_port),
                "WEB_MANAGEMENT_PORT": str(self.management_port), "HISCORES_WEB_PORT": str(self.hiscores_port),
                "NODE_PROFILE": self.profile, "NODE_TICKRATE": str(TICK_MS), "NODE_MEMBERS": "true",
                "NODE_RATELIMIT_DEVICE_LOGIN": "20", "LOGIN_SERVER": "false", "WEB_TRANSPORT_WORKER": "false",
                "BUILD_VERIFY": "false", "BUILD_LIVE_RELOAD": "false",
                "GE_DATABASE": str(self.directory / "market.sqlite"),
            }, "engine.log")
            gateway = self._spawn([self.bun, "run", "gateway.ts"], self.engine / "server/gateway", {
                "AGENT_PORT": str(self.gateway_port), "GATEWAY_HOSTNAME": "127.0.0.1", "LOGIN_SERVER": "false",
            }, "gateway.log")
            self.version = wait_for(lambda: read_json(f"http://127.0.0.1:{self.web_port}/api/version"),
                                    (engine, gateway), 60, "Local engine startup failed")
            yield self.attach("lite.log")
        finally:
            for process in reversed(self.processes):
                stop(process)
            shutil.rmtree(self.profile_dir)

    def state(self, *, fresh_since=None):
        polled_at = time.monotonic()
        response = read_json(f"http://127.0.0.1:{self.gateway_port}/state/{self.account}")
        if not response:
            return None
        if fresh_since is not None and response["stateAge"] >= (polled_at - fresh_since) * 1000:
            return None
        return response.get("state")

    def wait_for_state(self, predicate, *, timeout=30):
        if self.simulation:
            (self.directory / "controller.ack.arm").unlink(missing_ok=True)

        def sample():
            state = self.state()
            return state if state and predicate(state) else None

        return wait_for(sample, (self.lite,), timeout, "Expected game state was not observed")

    def attach(self, log):
        # The gateway retains the previous client's frame while the new Lite session starts.
        started_at = time.monotonic()
        if self.simulation and log == "lite.log":
            (self.directory / "controller.ack.arm").touch()
        extra = ["--preload", TOOLS / "lockstep/lite.mjs"] if self.simulation else []
        self.lite = self._spawn([self.bun, *extra, "server/webclient/src/lite/runner.ts", self.account],
                                self.engine, self.task_env, log)
        first = None

        def advancing():
            nonlocal first
            state = self.state(fresh_since=started_at)
            if not state or not state.get("inGame") or not state.get("player"):
                return None
            if self.simulation and log == "lite.log":
                return state if state["tick"] == 4 else None
            first = state["tick"] if first is None else first
            return state if state["tick"] >= first + 2 else None

        return wait_for(advancing, (self.lite,), 80, "Lite attachment did not produce advancing game ticks")

    scope = None

    def start_script(self, script, args=(), *, preload=(), env=None, log="task.log"):
        """Start a candidate script on the isolated client and retain its output."""
        command = [self.bun, f"--env-file={self.bot_env}"]
        if self.scope and (self.candidate / script).resolve() == self.scope['entry']:
            require((env or {}).get(self.scope['env']) == self.scope['stop'],
                    "Controller boundary differs from the scoped checkpoint")
            require(all(Path(module).resolve() in self.scope['preloads'] for module in preload),
                    "Undeclared controller preload")
            trace = self.directory / f"sdk-{len(self.scripts)}.trace"
            self.scope['traces'].append(trace)
            env = dict(env, RS_BENCH_SDK_TRACE=str(trace))
            command.extend(("--preload", TOOLS / "observe-sdk.mjs"))
        if self.simulation and script != TOOLS / "logout.ts":
            command.extend(("--preload", TOOLS / "lockstep/controller.mjs"))
        for module in preload:
            command.extend(("--preload", module))
        command.extend((script, *args))
        process = self._spawn(command, self.candidate, dict(env or {}, **self.task_env), log)
        self.scripts.append(((self.candidate / script).resolve(), process, log))
        return process

    def supervise_once(self, task):
        """For explicit disconnect fixtures only. Replace Lite, never the controller."""
        while task.poll() is None:
            if self.lite.poll() is not None:
                require("Game session ended (disconnected)" in (self.directory / "lite.log").read_text(),
                        "Unexpected Lite exit")
                if self.simulation:
                    # The replacement starts at tick 1. Let it reach the gateway
                    # before requiring acknowledgements from the same controller.
                    (self.directory / "controller.ack").unlink(missing_ok=True)
                return self.attach("reattach-lite.log")
            time.sleep(0.04)
        return None

    def reload(self):
        if self.simulation:
            (self.directory / "controller.ack.arm").unlink(missing_ok=True)
            (self.directory / "simulation.jsonl.stop").touch()
        # Lite can disconnect before the login worker writes the logout save.
        # The engine rejects a new login while the logout is pending. Wait for
        # advancing ticks from the replacement client before copying the file.
        require(self.start_script(TOOLS / "logout.ts", (self.candidate,), log="logout.log").wait(timeout=30) == 0,
                "Checkpoint logout failed; see logout.log")
        self.lite.wait(timeout=30)
        reloaded = self.attach("reload-lite.log")
        shutil.copyfile(self.save, self.directory / "checkpoint.sav")
        return reloaded
