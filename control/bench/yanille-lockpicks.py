"""Disposable lockstep test. Run from the repo root with an unused output directory."""
import json, runpy, secrets, shutil, sys
from pathlib import Path

bench = runpy.run_path(str(Path(__file__).with_name('dt-lockstep.py')))
root = bench['ROOT']
out = Path(sys.argv[1]).resolve()
out.mkdir(mode=0o700, parents=True)
game = bench['LocalGame'](root, root, shutil.which('bun'), out, None, 'sp'+secrets.token_hex(5)[:9])
game.simulate(236, [], None)
fixture = bench['fixture'](2612, 3093, bench['items'](*([385]*25)), bench['items'](946, (1523,7)), dict(Agility=99))
with game.started(fixture) as initial:
    skills = {s['name']: s['baseLevel'] for s in initial['skills']}
    assert all(skills[k]==v for k,v in fixture['skills'].items())
    task = game.start_script('bots/yanille-lockpicks.ts', ['--count=3'])
    if task.wait():
        raise RuntimeError('Collection failed. See task.log')
    events = [json.loads(line) for line in (out / 'task.log').read_text().splitlines()
              if line.startswith('{"event":')]
    pickups = [e['tick'] for e in events if e['event'] == 'pickup']
    totals = [e['after'] for e in events if e['event'] == 'deposit']
    assert len(pickups) == 3 and totals == [9, 10]
    saved = game.reload()
    assert sorted(i['id'] for i in saved['inventory']) == [385] * 25 + [946]
    check = game.start_script('control/bench/yanille-lockpicks-check.ts', log='verify.log')
    if check.wait():
        raise RuntimeError('Reload verification failed. See verify.log')
    result = dict(status='PASS', gate='simulation', seed=236, skills=fixture['skills'],
                  pickupTicks=pickups, bankTotals=totals, reloadedBank=10, events=events)
    (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print('PASS', pickups, totals, 'saved 10')
