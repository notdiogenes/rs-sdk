"""Run the Managed Barrows controller against a disposable local world and re-read the bank after reload."""
import argparse
import json
from pathlib import Path
import runpy
import secrets
import shutil

bench = runpy.run_path(str(Path(__file__).with_name('dt-lockstep.py')))
root, items = bench['ROOT'], bench['items']
parser = argparse.ArgumentParser()
parser.add_argument('output', type=Path)
parser.add_argument('--runs', type=int, default=2)
parser.add_argument('--seed', type=int, default=None)
parser.add_argument('--missing-spade', action='store_true')
parser.add_argument('--minimum-skills', action='store_true')
parser.add_argument('--partial-potions', action='store_true')
parser.add_argument('--realtime', action='store_true')
args = parser.parse_args()
assert 1 <= args.runs <= 20
out = args.output.resolve()
out.mkdir(mode=0o700, parents=True)
game = bench['LocalGame'](root, root, shutil.which('bun'), out, None, 'sp'+secrets.token_hex(5)[:9])
seed = args.seed if args.seed is not None else secrets.randbits(31)
if not args.realtime:
    game.simulate(seed, [], None)
else:
    assert args.seed is None
potions = (139, 36 * args.runs) if args.partial_potions else (2434, 27 * args.runs)
stock = [potions, (385, 24 * args.runs), (554, 8 * args.runs),
         (556, 24 * args.runs), (563, 8 * args.runs), (995, 2500)]
if not args.missing_spade:
    stock.append(952)
levels = dict(Prayer=43, Magic=25) if args.minimum_skills else dict(Prayer=99, Magic=99)
fixture = bench['fixture'](3253, 3420, items(946), items(*stock), levels, {101: 1, 302: 60})
fixture['equipment'] = [dict(id=i, count=1, slot=s) for s, i in
                        [(0, 1163), (2, 1725), (3, 4151), (4, 1127), (5, 1201), (7, 1079)]]
result = dict(gate='replay' if args.realtime else 'simulation', seed=None if args.realtime else seed,
              skills=fixture['skills'], missingSpade=args.missing_spade, partialPotions=args.partial_potions, chests=[], bank={})
print('Starting Barrows', result, flush=True)
with game.started(fixture) as initial:
    skills = {s['name']: s['baseLevel'] for s in initial['skills']}
    assert all(skills[k] == n for k, n in fixture['skills'].items())
    assert initial['barrows']['kills'] == 0
    for cycle in range(1, args.runs + 1):
        log = f'run-{cycle}.log'
        task = game.start_script('control/tasks/barrows.ts', env={'RS_ACTIVITY': 'barrows', 'RS_PLANNED': '1'}, log=log)
        if task.wait(timeout=3600):
            raise RuntimeError(f'Barrows failed. See {log}')
        events = [json.loads(l.split('] ', 1)[1]) for l in (out / log).read_text().splitlines()
                  if l.startswith('[rs-activity-audit] {') and l.endswith('}')]
        def every(name):
            return [e for e in events if e.get('name') == 'barrows-' + name]
        start, = every('start')
        assert start['kills'] == start['levels'] == start['count'] == 0 and not start['looted']
        assert all(e['freeSlots'] >= 8 for e in every('ready'))
        if args.partial_potions and cycle == 1:
            assert sum(i['count'] for i in every('ready')[0]['inventory'] if i['id'] == 2434) == 9
        if args.missing_spade and cycle == 1:
            pickups = [e['parameters'] for e in events if e.get('name') == 'pickupItem' and e['parameters'].get('itemId') == 952]
            assert pickups and any(i['id'] == 952 for i in every('ready')[0]['inventory'])
            result['spade'] = dict(x=pickups[-1]['x'], z=pickups[-1]['z'], attempts=len(pickups))
        chest, = every('chest')
        assert chest['kills'] == 63 and chest['levels'] == 1000 and chest['potential'] == 1012
        assert chest['looted'] and chest['loot'] and chest['puzzleSolved']
        assert {e.get('brother') for e in every('kill') if 'brother' in e} == set(range(6))
        solved, = [e for e in every('puzzle') if e['solved']]
        assert solved['tick'] <= chest['tick']
        proof, = every('chest-banked')
        assert proof['loot'] == chest['loot'] and proof['brothers'] == 6 and proof['potential'] == 1012
        assert {str(e['id']): e['quantity'] for e in every('deposit')} == chest['loot']
        assert len(every('deposit')) == len(chest['loot'])
        for e in every('deposit'):
            assert e['after'] - e['before'] == e['quantity']
            result['bank'][str(e['id'])] = e['after']
        record = dict(cycle=cycle, tunnel=chest['tunnel'], kills=chest['kills'], levels=chest['levels'],
                      brothers=chest['brothers'], potential=chest['potential'], puzzleSolved=chest['puzzleSolved'],
                      loot=chest['loot'], ticks=every('banked')[0]['tick'] - start['tick'],
                      doors=len(every('door')), prayerDoses=sum(bool(e['consumed']) for e in every('drink')),
                      meals=sum(bool(e['consumed']) for e in every('eat')), restocks=len(every('retreat')))
        result['chests'].append(record)
        print('Banked', record, flush=True)
    saved = game.reload()
    assert saved['barrows']['kills'] == 0 and saved['player']['level'] == 0
    check = game.start_script('control/bench/barrows-check.ts', env={'RS_BENCH_BANK': json.dumps(result['bank'])}, log='verify.log')
    if check.wait(timeout=45):
        raise RuntimeError('Bank verification failed. See verify.log')
    result.update(status='PASS', reloaded=True)
    (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print('PASS', result, flush=True)
