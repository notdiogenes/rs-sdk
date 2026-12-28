"""Replay the Managed collector in a disposable local lockstep world."""
import json, runpy, secrets, shutil, sys
from pathlib import Path

bench = runpy.run_path(str(Path(__file__).with_name('dt-lockstep.py')))
root = bench['ROOT']
out = Path(sys.argv[1]).resolve()
out.mkdir(mode=0o700, parents=True)
target = int(sys.argv[2]) if len(sys.argv) > 2 else 66
assert target >= 38
game = bench['LocalGame'](root, root, shutil.which('bun'), out, None, 'sp'+secrets.token_hex(5)[:9])
game.simulate(236, [], None)
start = (2603, 3078) if target == 38 else (2615, 9571)
fixture = bench['fixture'](*start, bench['items'](946, *([1523]*8), 385, 385),
                           bench['items']((1523,30)), dict(Agility=99))
with game.started(fixture):
    task = game.start_script('control/tasks/yanille-lockpicks.ts', env={
        'RS_ACTIVITY_BANK_TARGET': str(target), 'RS_ACTIVITY': 'yanille-lockpicks',
        'RS_PLANNED': '1', 'RS_ACTIVITY_AUDIT': '1',
    })
    if task.wait():
        raise RuntimeError('Managed collection failed. See task.log')
    audit = [json.loads(line.split('] ', 1)[1]) for line in (out / 'task.log').read_text().splitlines()
             if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
    pickups = [e['tick'] for e in audit if e['name'] == 'yanille-pickup']
    totals = [e['after'] for e in audit if e['name'] == 'yanille-deposit']
    assert [e['bank'] for e in audit if e['name'] == 'yanille-baseline'] == [38]
    assert len(pickups) == target - 38
    expected_totals = [*range(65, target, 27), target] if target > 38 else []
    assert totals == expected_totals
    proof = [e for e in audit if e['name'] == 'mining-bank-target-confirmed']
    assert len(proof) == 1 and all(proof[0][k] == v for k, v in
                                   dict(banked=target, target=target, item=1523).items())
    saved = game.reload()
    assert sorted(i['id'] for i in saved['inventory']) == ([946] if target > 38 else [])
    check = game.start_script('control/bench/yanille-lockpicks-check.ts',
                              env={'RS_BENCH_LOCKPICK_EXPECTED': str(target)}, log='verify.log')
    if check.wait():
        raise RuntimeError('Reload verification failed. See verify.log')
    result = dict(status='PASS', gate='simulation', seed=236, startingBank=30, startingCarried=8,
                  pickupTicks=pickups, bankTotals=totals, proof=proof[0], reloadedBank=target)
    (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print('PASS', len(pickups), 'new', totals, 'saved', target)
