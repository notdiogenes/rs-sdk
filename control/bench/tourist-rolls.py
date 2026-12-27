"""Lose thirteen bars and thirteen batches of feathers, then let the natural rolls decide."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))


class Rolls(BENCH['LocalGame']):
    def simulate(self, seed, faults, drop_at):
        super().simulate(seed, faults, drop_at)
        helper = HERE / 'tourist-rolls.mjs'
        self.prepare_engine(helper, {'RS_BENCH_TOURIST_ACTOR': self.account}, {helper.resolve()})


def check_rolls(result, events):
    stocks = result['stock']
    if not stocks or (stocks[0]['bars'], stocks[0]['feathers'], stocks[0]['tips'], stocks[0]['darts']) != (13, 130, 0, 0):
        raise RuntimeError('Expected the starting anvil materials without either product')
    products = [(s['tips'], s['darts']) for prev, s in zip(stocks, stocks[1:])
                if (prev['tips'], prev['darts']) != (s['tips'], s['darts']) and not prev['darts']]
    if products != [(1, 0), (0, 1)]:
        raise RuntimeError('Expected one forged tip, then exactly one assembled dart')
    for kind, item, cost, retry, success in (
            ('smithing', 'bars', 1, 'tourist-trap-anvil-retry', 'tourist-trap-forged'),
            ('fletching', 'feathers', 10, 'tourist-trap-feather-loss', 'tourist-trap-fletched')):
        rolls = [r for r in result['rolls'] if r['kind'] == kind]
        if (len(rolls) < 14 or [r['forced'] for r in rolls] != [True] * 13 + [False] * (len(rolls) - 13)
                or any(r['original'] for r in rolls[13:-1]) or rolls[-1]['original'] != 1):
            raise RuntimeError('Expected 13 forced losses before natural success for ' + kind)
        # Exclude interactions that never reached the server roll. Compare
        # every spent unit, including the successful one, with the live pack.
        checks = result[kind] = [e for e in events if e['name'] in (retry, success) and not e.get('misses')]
        if [e['name'] for e in checks] != [retry] * (len(rolls) - 1) + [success]:
            raise RuntimeError('Missing or duplicate observed ' + kind + ' roll')
        debits = [(a[item], b[item]) for a, b in zip(stocks, stocks[1:])
                  if not a['darts'] and a[item] > b[item]]
        observed = [(e[item + 'Before'], e[item + 'Left']) for e in checks]
        if observed != debits or any(before - after != cost for before, after in debits):
            raise RuntimeError('Controller and engine must confirm each ' + kind + ' cost')
        if kind == 'smithing' and checks[-1]['tips'] != 1:
            raise RuntimeError('Missing forged tip')
        if kind == 'fletching' and (any(e['tips'] != 1 for e in checks[:-1]) or
                                    (checks[-1]['tips'], checks[-1]['darts']) != (0, 1)):
            raise RuntimeError('Expected the same tip until the final dart')


def verify(out, inputs):
    path = out / 'result.json'
    if not path.exists():
        return
    result = json.loads(path.read_text())
    result.update(inputs=inputs, case='tourist-rolls')
    try:
        result['rolls'] = [json.loads(line.split(' ', 1)[1]) for line in (out / 'engine.log').read_text().splitlines()
                           if line.startswith('DT_ROLL ')]
        result['stock'] = [json.loads(line.split(' ', 1)[1]) for line in (out / 'engine.log').read_text().splitlines()
                           if line.startswith('DT_STOCK ')]
        log = out / 'task.log'
        if log.exists():
            result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
        if result['status'] != 'PASS':
            return
        events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        result['exits'] = [e for e in events if e['name'] == 'tourist-trap-pass-exit' and e['crossed']]
        result['choices'] = [e['before']['tick'] for e in events if e['name'] == 'clickDialogOption'
                             and e.get('option', '').lower().rstrip('.') == 'agility']
        check_rolls(result, events)
        if len(result['exits']) < 2 or len(result['choices']) != 2:
            raise RuntimeError('Missing resupply exits or Agility rewards')
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Use a new private directory')
    args.quest, args.timeout = 'tourist-trap', None
    journal, points, anvil = BENCH['CASES']['tourist-anvil']
    # Exhaust both stocks before success. The controller must arrange both
    # return trips and use the ordinary anvil checkpoint bank for refills.
    stock = BENCH['items']((995, 2000), 1848, 1839, *([2349] * 13), (314, 130), 2347,
                           1823, 1823, 1265, 385, 385, 1333, 1852, 1850, 1935)
    config = dict(anvil, inventory=stock, equipment=BENCH['CASES']['tourist-rescue'][2]['equipment'])
    BENCH['CASES'][args.quest] = journal, points, config
    inputs = {p: sha256((BENCH['ROOT'] / p).read_bytes()).hexdigest() for p in (
        'control/bench/tourist-rolls.py', 'control/bench/tourist-rolls.mjs', 'control/bench/dt-lockstep.py',
        'control/tasks/quests/tourist-trap.ts', 'control/tasks/quests/tourist-trap-dart.ts',
        'control/tasks/quests/tourist-trap-supplies.ts', 'control/tasks/quests/shared.ts',
        'control/tasks/quests/toolkit-quest.ts', 'control/tasks/quests/recover-life.ts')}
    try:
        BENCH['run'](args, engine=Rolls, initial_journal='in-progress')
    finally:
        verify(args.output, inputs)


if __name__ == '__main__':
    main()
