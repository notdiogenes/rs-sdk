"""Local packaged Fleet Desk browser benchmark. No hosted credentials required."""

import argparse
import json
import subprocess
import urllib.request
from contextlib import nullcontext
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
# Only this loopback test server supplies a synthetic dashboard session.
SERVER = r"""
import {pvpHandler} from './control/dashboard-pvp.ts';
const handle = pvpHandler(async ()=> 'local', process.env.TEST_ARENA_HISTORY);
const source = await Bun.file('control/public-status-controls.js').text()
const monitor = source.slice(source.indexOf('function arenaMonitor(dialog)'))
const service = Bun.serve({hostname:'127.0.0.1', port:0,fetch(req){
 if(new URL(req.url).pathname==='/') return new Response('<dialog open><div class="monitor-aws"></div></dialog><script>'+monitor+';arenaMonitor(document.querySelector("dialog"))()</script>',{headers:{'Content-Type':'text/html'}});
 return handle(req)
}, idleTimeout:30});
console.log(service.url.origin);
"""


def check(browser, origin, count, switches=0, pursuit_only=False, adaptive_only=False, interceptor_only=False, capture=False, frozen_only=False, timed_only=False, ice_pursuit_only=False, break_contact_only=False):
    url = origin + "/bots/activity?view=pvp&op="

    def op(name):
        with urllib.request.urlopen(url + name, timeout=10) as response:
            return json.load(response)

    desk = browser.new_page(viewport={"width": 1360, "height": 990})
    desk.goto(origin)
    with desk.expect_popup() as win:
        desk.locator("[data-play]").click()
    page = win.value
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: print(e.text[:180]) if e.type == "error" else None)
    page.wait_for_url("**op=play", timeout=90000)
    page.wait_for_function("document.querySelector('#phase')?.innerText==='Ready'", timeout=210000)
    s = op("state")
    print("Launched", s["world"])
    assert s['group'] == s['ladder']['frontier'] == 'stride'
    assert s['deep'] and s['safety'] == 50 and not s['deathmatch']
    assert 'Tribrid v15 · Stride · Frontier' in page.locator('#current').inner_text()
    assert '50% survival' in page.locator('#escape-score').inner_text()
    if capture and break_contact_only:
        assert s['recording'] == 'ready' and not op('matches')['matches']
        page.locator('#fight').click()
        page.wait_for_function("document.querySelector('#capture').textContent==='Recording for training'", timeout=30000)
        for _ in range(145):
            r = op('state')
            if r['phase'] == 'done':
                break
            page.wait_for_timeout(1000)
        print('Round', r['outcome'], r['ticks'], r.get('escapeScore'), r['score'], flush=True)
        assert r['phase'] == 'done' and r['recording'] == 'saved'
        points = r['escapeScore']
        page.wait_for_function("document.querySelector('#capture').textContent==='Fight saved'", timeout=5000)
        label = 'Escape score · You %.2f · Bot %.2f' % (points['human'], points['bot'])
        assert label == page.locator('#escape-score').inner_text()
        if r['outcome'].endswith('escaped'):
            assert r['score'] == dict(wins=0, losses=0, escapes=1, draws=0)
            assert max(points.values()) == 1
        entry, = op('matches')['matches']
        assert entry['opponent'] == 'stride' and entry['generation'] == 15
        assert entry['escapeScore'] == points and entry['outcome'] == r['outcome']
        with urllib.request.urlopen(url+'history') as res:
            assert label in res.read().decode()
        print('Verified', label, 'in history and the session panel')
        assert not errors, errors
        return
    if capture:
        assert s['recording']=='ready' and not op('matches')['matches']
        page.check('#skip')
        opponent = 'blue' if ice_pursuit_only else 'timed' if timed_only else 'frozen-range' if frozen_only else 'interceptor'
        page.select_option('#group',opponent)
        page.select_option('#deep','22')
        page.select_option('#deathmatch','1')
        page.locator('#fight').click()
        page.wait_for_function("document.querySelector('#capture').textContent==='Recording for training'", timeout=30000)
        page.wait_for_timeout(1600)
        page.locator('#reset').click()
        page.wait_for_function("document.querySelector('#phase').innerText==='In combat' && !document.querySelector('#reset').disabled", timeout=30000)
        assert not op('matches')['matches']
        page.wait_for_timeout(900)
        page.locator('#canvas').click(position={'x':648,'y':120},force=True)
        if timed_only or ice_pursuit_only:
            # Timed closes with melee against an unprotected opponent.
            # Open the prayer tab, show Protect from Magic, then switch to Melee.
            for x,y,delay in [(710,185,500),(589,372,1600),(709,372,400)]:
                # The client builds its action menu on the previous render tick.
                canvas = page.locator('#canvas')
                canvas.hover(position={'x':x,'y':y},force=True)
                page.wait_for_timeout(200)
                canvas.click(position={'x':x,'y':y},force=True)
                page.wait_for_timeout(delay)
        page.wait_for_function("document.querySelector('#phase').innerText.includes('KO')", timeout=130000)
        print('Result', op('state')['outcome'], op('state')['recording'],flush=True)
        page.wait_for_function("document.querySelector('#capture').textContent==='Fight saved'",timeout=5000)
        desk.locator('[data-stop]').click()
        desk.wait_for_function("document.querySelector('strong').textContent==='Stopped'", timeout=25000)
        matches = op('matches')['matches']
        assert len(matches)==1
        entry=matches[0]
        print(entry,flush=True)
        assert entry['opponent']==opponent and entry['level']==22 and entry['mode']=='deathmatch'
        assert entry['valid'] and entry['bot']['damage']>0 and entry['human']['inputs']>0
        if frozen_only or timed_only or ice_pursuit_only:
            assert entry['generation']==(13 if ice_pursuit_only else 12 if timed_only else 11)
        with urllib.request.urlopen(url+'export') as res:
            records=[json.loads(line) for line in res]
        assert len(records)==1 and records[0]['summary']==entry
        if frozen_only or timed_only or ice_pursuit_only:
            frames = records[0]['frames']
            assert [v['spare'] for v in frames[0]['views']] == [4675,4675]
            if timed_only or ice_pursuit_only:
                overhead = [f['views'][1].get('overhead') for f in frames]
                print('Protection changes',[(i,v) for i,v in enumerate(overhead) if not i or v!=overhead[i-1]])
                assert (32,8) in zip(overhead,overhead[1:]), overhead
            assert entry['bot']['styles'].get('barrage',{}).get('attacks',0)>0
            casts = [a for a in records[0]['rolls'] if a['side']==1 and a['style']=='barrage']
            assert casts and all(frames[a['tick']+1]['views'][1]['weapon']==4675 for a in casts)
            print('Verified both Ancient staves and',len(casts),'Barrage rolls',flush=True)
        assert len(records[0]['frames'])==entry['ticks']+1 and records[0]['rolls']
        assert all(s[key] not in json.dumps(records) for key in ('name','opponent','world'))
        assert not records[0]['frames'][-1]['inputs'][0]
        with urllib.request.urlopen(url+'history') as res:
            assert entry['id'] in res.read().decode()
        from human_fights import build
        import numpy as np
        with TemporaryDirectory() as temp:
            source, target = Path(temp)/'sample.jsonl', Path(temp)/'human.npz'
            source.write_text(json.dumps(records[0])+'\n')
            build([source, source], target)
            with np.load(target) as training:
                assert training['x'].shape == (entry['ticks']+1,33)
                assert np.all(training['y'][:,[0,4]] == -1)
                assert len(set(training['fight'])) == 1
        assert not errors, errors
        return
    if adaptive_only or interceptor_only or frozen_only or timed_only or ice_pursuit_only or break_contact_only:
        names = s["ladder"]["names"]
        assert s["group"] == "stride" and names["adaptive"] == "Tribrid v09 · Staff Feint"
        page.check("#skip")
        rounds = [("adaptive", 1, 0), ("adaptive", 22, 0), ("adaptive", 22, 1),
                  ("adaptive", 1, 1), ("pursuit", 1, 0), ("adaptive", 22, 1)]
        if interceptor_only:
            assert names["interceptor"] == "Tribrid v10 · Interceptor"
            rounds = [("interceptor", 1, 0), ("interceptor", 22, 0), ("interceptor", 22, 1),
                      ("interceptor", 1, 1), ("adaptive", 22, 0), ("pursuit", 1, 0), ("interceptor", 22, 1)]
        if frozen_only:
            assert names["frozen-range"] == "Tribrid v11 · Frozen Range"
            rounds = [("frozen-range",1,0), ("frozen-range",22,0), ("frozen-range",22,1),
                      ("frozen-range",1,1), ("interceptor",22,1), ("pursuit",1,0), ("frozen-range",22,1)]
        if timed_only:
            assert names['timed'] == 'Tribrid v12 · Barrage Timing'
            rounds = [('timed',1,0), ('timed',22,0), ('timed',22,1), ('timed',1,1),
                      ('frozen-range',22,1), ('interceptor',1,1), ('pursuit',1,0), ('timed',22,1)]
        if ice_pursuit_only or break_contact_only:
            assert names['blue'] == 'Tribrid v13 · Ice Pursuit'
            assert s['ladder']['frontier'] == 'stride'
            options = page.locator('#group option').all_text_contents()
            assert len(options) == len(names) == 17
            assert [o for o in options if 'Frontier' in o] == ['Tribrid v15 · Stride · Frontier']
            assert all(label.startswith(name + ' · ') for name, label in zip(names.values(), options))
            print('Verified roster', options, flush=True)
            rounds = [('blue',1,0), ('blue',22,0), ('blue',22,1), ('blue',1,1),
                      ('timed',22,1), ('timed',1,0), ('frozen-range',1,1), ('interceptor',22,1),
                      ('pursuit',1,0), ('blue',22,0)]
        if break_contact_only:
            rounds = [('stride',22,0), ('stride',1,1), ('break-contact',22,0), ('break-contact',1,1), ('break-contact',22,1),
                      ('blue',22,0), ('timed',1,1), ('break-contact',1,0)]
        for i, (group, depth, dm) in enumerate(rounds):
            page.select_option("#group", group)
            page.select_option("#deep", str(depth))
            page.select_option("#deathmatch", str(dm))
            if group == "interceptor":
                assert page.locator('#deep option[value="0"]').is_disabled()
                assert page.locator('#safety option[value="100"]').is_disabled()
                assert "two southward moves" in page.locator("#specialty").inner_text()
            if group in ("frozen-range","timed","blue","break-contact","stride"):
                assert page.locator('#deep option[value="0"]').is_disabled()
                assert page.locator('#safety option[value="0"]').is_disabled()
                assert ("One policy" if group in ('stride','break-contact') else "Ice Barrage") in page.locator("#specialty").inner_text()
            if group in ("adaptive", "interceptor", "frozen-range", "timed", "blue", "break-contact", "stride"):
                assert page.locator("#safety").input_value() == "50"
                assert "Goondelf" in page.locator("#specialty").inner_text()
                for mode in ("escape", "deathmatch"):
                    assert page.locator("#"+mode+"Power").inner_text() == "—"
            before = op("state")["round"]
            page.locator("#reset" if i else "#fight").click()
            page.wait_for_function("document.querySelector('#phase').innerText==='In combat'", timeout=30000)
            page.wait_for_function("document.querySelector('#pending').textContent===''", timeout=15000)
            r = op("state")
            assert r["round"] != before and r["world"] == s["world"]
            assert (r["group"], r["deep"], bool(r.get("mid")), r["deathmatch"], r["safety"]) == (
                group, True, depth == 22, bool(dm), 50), r
            assert page.locator('#escape-score').is_visible() == (not dm)
            assert names[group] in page.locator("#current").inner_text()
            assert ('Frontier' in page.locator('#current').inner_text()) == (group == s['ladder']['frontier'])
            ancient = group in ("frozen-range","timed","blue","break-contact","stride")
            assert ("Saradomin Strike" in page.locator("#kit").inner_text()) == (group in ("adaptive", "interceptor"))
            assert ("Ancient staff" in page.locator("#kit").inner_text()) == ancient
            assert ("Ice Barrage" in page.locator("#kit").inner_text()) == ancient
            assert ("Ancient Magicks" in page.locator("#gear").inner_text()) == ancient
            assert ("Ice Barrage" in page.locator("#rules").inner_text()) == ancient
            assert ("Entangle" in page.locator("#rules").inner_text()) == (not ancient)
            if i == 0:
                page.locator("#canvas").click(position={"x": 648, "y": 120}, force=True)
            page.wait_for_timeout(2500)
            assert op("state")["ticks"] >= 3
            print(group, depth, dm, r["round"], flush=True)
        desk.locator("[data-stop]").click()
        desk.wait_for_function("document.querySelector('strong').textContent==='Stopped'", timeout=25000)
        assert not errors, errors
        print("Stopped")
        return
    if pursuit_only:
        assert s["group"] == "stride"
        assert s["ladder"]["names"]["pursuit"] == "Tribrid v08 · Pursuit"
        page.check("#skip")
        page.select_option("#group", "pursuit")
        for i, (deep, dm, safety) in enumerate([(1,0,50), (1,1,50), (0,0,50), (1,0,0), (1,0,100), (1,0,50)]):
            page.select_option("#deep", str(deep))
            page.select_option("#deathmatch", str(dm))
            page.select_option("#safety", str(safety))
            active = deep and not dm and safety == 50
            assert ("chases south" in page.locator("#specialty").inner_text()) == bool(active)
            before = op("state")["round"]
            page.locator("#reset" if i else "#fight").click()
            page.wait_for_function("document.querySelector('#phase').innerText==='In combat'", timeout=30000)
            page.wait_for_function("document.querySelector('#pending').textContent===''", timeout=15000)
            r = op("state")
            assert r["round"] != before and r["world"] == s["world"]
            assert (r["group"], r["deep"], r["deathmatch"], r["safety"]) == ("pursuit", bool(deep), bool(dm), safety)
            assert "Entangle" in page.locator("#rules").inner_text()
            assert "Tribrid v08 · Pursuit" in page.locator("#current").inner_text()
            for mode in ("escape", "deathmatch"):
                expected = r["ladder"]["ratings"][mode][str(safety)]["pursuit"]
                assert page.locator("#"+mode+"Power").inner_text() == str(expected)
            if i == 0:
                page.locator("#canvas").click(position={"x": 648, "y": 120}, force=True)
                page.wait_for_timeout(5000)
                assert op("state")["ticks"] >= 3
            print("Pursuit", deep, dm, safety, page.locator("#specialty").inner_text(), flush=True)
        desk.locator("[data-stop]").click()
        desk.wait_for_function("document.querySelector('strong').textContent==='Stopped'", timeout=25000)
        assert not errors, errors
        print("Stopped")
        return
    page.evaluate("""() => {
        window.times = [];
        const reset = document.querySelector('#reset');
        let click;
        reset.addEventListener('click', () => { click = performance.now() }, true);
        new MutationObserver(() => {
            if (click && document.querySelector('#veil.counting:not([hidden])')) {
                const start=click; click=null;
                requestAnimationFrame(()=>window.times.push(Math.round(performance.now()-start)));
            }
        }).observe(document.querySelector('#veil'),{attributes:true,childList:true});
    }""")
    page.select_option('#group', 'tri')
    page.select_option('#deep', '0')
    page.locator("#fight").click()

    def combat():
        page.wait_for_function("document.querySelector('#phase').textContent==='In combat'", timeout=20000)
        assert op("state")["world"] == s["world"]

    def escape():
        for _ in range(9):
            if op("state")["phase"] == "done":
                break
            page.locator("#canvas").click(position={"x": 648, "y": 120}, force=True)
            page.wait_for_timeout(1550)
        r = op("state")
        print("Result", r["outcome"], r["score"])
        assert r["phase"] == "done" and r["outcome"] == "You escaped"
        page.wait_for_function("document.querySelector('#phase').innerText!=='In combat'")

    combat()
    for i in range(count):
        escape()
        page.locator("#reset").click()
        page.wait_for_function("n=>window.times.length===n", arg=i + 1, timeout=8000)
        print("Rematch", page.evaluate("times"))
        combat()
    timings = page.evaluate("times")
    print("Click to countdown (ms)", {"n": len(timings), "median": median(timings), "maximum": max(timings)})
    page.check("#auto")
    page.check("#skip")
    escape()
    combat()
    assert op("state")["score"]["escapes"] == count + 1
    print("Auto", op("state")["score"])
    page.uncheck("#auto")
    page.uncheck("#skip")
    page.select_option("#group", "frontier")
    page.select_option("#deep", "1")
    page.select_option("#deathmatch", "1")
    assert op("state")["group"] == "tri"
    page.locator("#reset").click()
    page.wait_for_selector("#veil.counting")
    combat()
    print("Quick restart", page.evaluate("times"))
    assert op("state")["group"] == "frontier" and op("state")["deep"]
    page.wait_for_function("document.querySelector('#phase').innerText.includes('KO')", timeout=150000)
    assert op("state")["score"]["losses"] == 1
    print("KO", op("state")["score"])
    page.locator("#reset").click()
    page.wait_for_selector("#veil.counting")
    combat()
    print("Post KO", page.evaluate("times"))
    page.wait_for_timeout(3200)
    assert op("state")["phase"] == "fighting"
    if switches:
        page.check("#skip")
        groups = ["bis", "mixed", "tri", "field", "feint", "frontier", "rush", "depth", "reaper", "pursuit"]
        previous = op("state")
        for i in range(switches):
            group = groups[i % len(groups)]
            variant = i // len(groups)
            safety, deep, deathmatch = (variant % 3) * 50, (variant // 3) % 2, (variant // 6) % 2
            page.select_option("#group", group)
            page.select_option("#safety", str(safety))
            page.select_option("#deep", str(deep))
            page.select_option("#deathmatch", str(deathmatch))
            old_label = page.locator("#current").inner_text()
            page.locator("#reset").click()
            page.wait_for_function(
                """label => document.querySelector('#current').innerText !== label &&
                    document.querySelector('#phase').innerText === 'In combat'""",
                arg=old_label,
                timeout=15000,
            )
            current = op("state")
            assert current["world"] == s["world"] and current["score"] == previous["score"]
            assert current["round"] != previous["round"]
            assert (current["group"], current["safety"], current["deep"], current["deathmatch"]) == (
                group,
                safety,
                bool(deep),
                bool(deathmatch),
            )
            for mode in ("escape", "deathmatch"):
                expected = current["ladder"]["ratings"][mode][str(safety)][group]
                assert page.locator("#"+mode+"Power").inner_text() == str(expected)
            if group == "bis":
                assert "Both fighters use the original BIS melee kit" in page.locator("#gear").inner_text()
            if group in ("rush", "depth", "reaper", "pursuit"):
                assert page.locator("#specialty").is_visible()
                assert "Entangle" in page.locator("#rules").inner_text()
                if group == "pursuit":
                    active = deep and not deathmatch and safety == 50
                    assert ("chases south" in page.locator("#specialty").inner_text()) == bool(active)
                if group == "rush":
                    assert ("tick 3" in page.locator("#specialty").inner_text()) == (deep and not deathmatch)
            previous = current
            if (i + 1) % len(groups) == 0:
                print("Settings switches", i + 1, current["world"])
    page.on("dialog", lambda d: d.accept())
    page.locator("#restart").click()
    page.wait_for_function("typeof window.times==='undefined'", timeout=65000)
    assert op("state")["world"] != s["world"]
    assert not any(op("state")["score"].values())
    print("Recovery", op("state")["score"])
    desk.locator("[data-stop]").click()
    desk.wait_for_function("document.querySelector('strong').textContent==='Stopped'", timeout=25000)
    assert not errors, errors
    print("Stopped")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium")
    parser.add_argument("--break-contact-only", action="store_true", help="Check v15 and legacy fighters across both Arena modes")
    parser.add_argument("--ice-pursuit-only", action="store_true", help="Check v13 Ice Pursuit rematches or add --capture for a KO")
    parser.add_argument("--timed-only", action="store_true", help="Check v12 rematches or add --capture for a KO")
    parser.add_argument("--frozen-only", action="store_true", help="Check v11 rematches or add --capture for Ice Barrage rolls")
    parser.add_argument("--interceptor-only", action="store_true", help="Exercise v10 with v9 and v8 rematches")
    parser.add_argument("--adaptive-only", action="store_true", help="Check Adaptive and switching to Pursuit")
    parser.add_argument("--pursuit-only", action="store_true", help="Check Pursuit selection, combat and fallbacks")
    parser.add_argument("--count", type=int, default=6)
    parser.add_argument(
        "--switches", type=int, default=0, help="120 exercises all rated settings. Use --adaptive-only for v9"
    )
    parser.add_argument("--memory-log", type=Path, help="Linux smaps samples in JSONL (requires psutil)")
    parser.add_argument('--capture',action='store_true')
    args = parser.parse_args()
    if args.count < 1 or args.switches < 0:
        parser.error("At least one rematch and a nonnegative switch count required")
    import os
    with TemporaryDirectory() as folder, subprocess.Popen(["bun", "-e", SERVER], cwd=ROOT, text=True, stdout=subprocess.PIPE,
            env=dict(os.environ,TEST_ARENA_HISTORY=folder) if args.capture else None) as server:
        origin = server.stdout.readline().strip()
        try:
            if not origin.startswith("http://127.0.0.1:"):
                raise RuntimeError("Local server failed")
            sampling = nullcontext()
            if args.memory_log:
                from fleet_memory import sample

                sampling = sample(server.pid, args.memory_log)
            with sampling, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=args.chromium)
                check(browser, origin, args.count, args.switches, args.pursuit_only, args.adaptive_only, args.interceptor_only, args.capture, args.frozen_only, args.timed_only, args.ice_pursuit_only, args.break_contact_only)
        finally:
            try:
                if origin:
                    request = urllib.request.Request(
                        origin + "/bots/activity?view=pvp&op=stop",
                        method="POST",
                        headers={"Origin": origin, "X-Fleet-Action": "pvp"},
                    )
                    urllib.request.urlopen(request, timeout=5).close()
            finally:
                server.terminate()
