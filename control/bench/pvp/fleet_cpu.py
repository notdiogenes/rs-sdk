"""Measure a packaged Fleet Arena through the real Chromium client on Linux."""
import argparse
import json
import os
import subprocess
import time
import urllib.request

import psutil
from playwright.sync_api import sync_playwright

from fleet_smoke import ROOT, SERVER
from fleet_memory import memory


def counters(root):
    result = {}
    for process in [root, *root.children(recursive=True)]:
        if process == root:
            role = 'web'
        elif any(arg.endswith('engine/manual.js') for arg in process.cmdline()):
            role = 'engine'
        elif any(arg.endswith('arena.py') for arg in process.cmdline()):
            role = 'launcher'
        else:
            raise RuntimeError(f'Unexpected Arena child {process.name()}')
        if role in result:
            raise RuntimeError(f'Unexpected extra {role} process')
        t = process.cpu_times()
        result[role] = (process.pid, process.create_time(), t.user + t.system)
    return result


def interval(root, phase, seconds, baseline=0):
    before = counters(root)
    start = time.monotonic()
    time.sleep(seconds)
    after = counters(root)
    elapsed = time.monotonic() - start
    expected = {'web'} if phase == 'stopped' else {'web', 'launcher', 'engine'}
    if set(before) != expected or before.keys() != after.keys() or any(
            after[k][:2] != before[k][:2] for k in expected):
        raise RuntimeError(f'Process change during {phase}')
    # One busy core is half of a two-vCPU instance.
    cpu = {k: (after[k][2] - before[k][2]) * 50 / elapsed for k in before}
    total = sum(cpu.values())
    print(json.dumps(dict(phase=phase, seconds=round(elapsed, 3),
                          percent={k: round(v, 3) for k, v in cpu.items()},
                          total=round(total, 3), additional=0 if phase == 'stopped' else round(total - baseline, 3))), flush=True)
    anon = {k: round(memory(psutil.Process(v[0]))['Pss_Anon'] / 1024, 1) for k, v in after.items()}
    print(json.dumps(dict(phase=phase, anonymous_mib=anon)), flush=True)
    return total, elapsed


def check(browser, origin, root, idle_seconds, fights):
    url = origin + '/bots/activity?view=pvp&op='

    def state():
        with urllib.request.urlopen(url + 'state', timeout=10) as response:
            return json.load(response)

    desk = browser.new_page(viewport={'width': 1360, 'height': 990})
    desk.goto(origin)
    desk.wait_for_function("document.querySelector('strong').innerText==='Stopped'")
    time.sleep(8)
    baseline, _ = interval(root, 'stopped', 24)
    with desk.expect_popup() as popup:
        desk.locator('[data-play]').click()
    page = popup.value
    page.wait_for_url('**op=play', timeout=90000)
    page.wait_for_function("document.querySelector('#phase')?.innerText==='Ready'", timeout=210000)
    world = state()['world']
    interval(root, 'settling', 10, baseline)
    idle, _ = interval(root, 'ready', idle_seconds, baseline)
    s = state()
    assert s['phase'] == 'ready' and s['world'] == world and s['ticks'] == 0

    # KO times vary. Only include windows entirely inside a single fight.
    # Use normal quick restarts, keeping the same guest, loadout and world.
    combat = []
    for index in range(fights + 2):
        page.locator("#reset" if index else "#fight").click()
        page.wait_for_selector("#veil.counting", timeout=10000)
        page.wait_for_function("document.querySelector('#phase').innerText==='In combat'", timeout=25000)
        start = state()
        assert start['phase'] == 'fighting' and start['world'] == world
        cpu, elapsed = interval(root, f'fight-{index + 1}', 10, baseline)
        end = state()
        assert end['world'] == world and end['round'] == start['round']
        ticks = end['ticks'] - start['ticks']
        valid = end['phase'] == 'fighting'
        print(json.dumps(dict(fight=index + 1, ticks=ticks, valid=valid)), flush=True)
        if valid:
            assert abs(ticks - elapsed / .4) <= 2, "Expected 400 ms ticks"
            combat.append((cpu, elapsed))
            if len(combat) == fights:
                break
        else:
            assert end['phase'] == 'done'
            page.wait_for_function("document.querySelector('#phase').innerText!=='In combat'")
    if len(combat) != fights:
        raise RuntimeError("Insufficient complete combat windows")
    fighting = sum(cpu * elapsed for cpu, elapsed in combat) / sum(t for _, t in combat)
    print(json.dumps(dict(phase='combat', total=round(fighting, 3),
                          additional=round(fighting - baseline, 3))), flush=True)
    page.close()
    deadline = time.monotonic() + 40
    while state()["phase"] != "done":
        if time.monotonic() > deadline:
            raise RuntimeError("World did not park on disconnect")
        time.sleep(.5)
    parked = state()
    assert parked['world'] == world
    closed, _ = interval(root, 'closed', idle_seconds, baseline)
    after = state()
    assert after['phase'] == 'done' and after['world'] == world and after['ticks'] == parked['ticks']
    print(json.dumps(dict(ready=idle - baseline <= 1, combat=fighting - baseline < 10,
                          closed=closed - baseline <= 1)), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium')
    parser.add_argument('--pin', action='store_true', help='Dedicate two logical CPUs to the server and run Chromium on the others')
    parser.add_argument('--idle-seconds', type=int, default=60, help='Seconds per Ready and closed window')
    parser.add_argument('--fights', type=int, default=3, help='Number of complete ten-second combat windows')
    args = parser.parse_args()
    if args.fights < 1:
        parser.error('At least one fight is required')
    if args.idle_seconds < 16:
        parser.error('Idle samples should outlast the client receive timeout')
    cpus = sorted(os.sched_getaffinity(0))
    if args.pin:
        if len(cpus) < 3:
            parser.error('--pin requires at least three available CPUs')
        os.sched_setaffinity(0, cpus[:2])
    with subprocess.Popen(['bun', '-e', SERVER], cwd=ROOT, text=True, stdout=subprocess.PIPE) as server:
        if args.pin:
            os.sched_setaffinity(0, cpus[2:])
        origin = server.stdout.readline().strip()
        if not origin.startswith('http://127.0.0.1:'):
            server.terminate()
            raise RuntimeError("Local server failed")
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=args.chromium)
                check(browser, origin, psutil.Process(server.pid), args.idle_seconds, args.fights)
        finally:
            try:
                request = urllib.request.Request(
                    origin + '/bots/activity?view=pvp&op=stop',
                    method='POST', headers={'Origin': origin, 'X-Fleet-Action': 'pvp'})
                urllib.request.urlopen(request, timeout=5).close()
                deadline = time.monotonic() + 10
                while psutil.Process(server.pid).children():
                    if time.monotonic() > deadline:
                        raise RuntimeError("Arena launcher did not stop")
                    time.sleep(.1)
            finally:
                server.terminate()
