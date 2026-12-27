"""Isolated Ikov food resupply handoff. No knives in inventory, equipment or bank."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy
import secrets
import shutil

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
ROOT = BENCH['ROOT']
items = BENCH['items']


def observe(state):
    worn = {str(i['id']): i['count'] for i in state['equipment']}
    meals = sum(i['count'] for i in state['inventory'] if i['id'] in (2309, 2142))
    return dict(tick=state['tick'], journal=state['questJournal']['7378'], worn=worn, meals=meals,
                points=state['questPoints'], modal=state['modalOpen'], dialog=state['dialog']['isOpen'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    out = args.output.resolve()
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    config = BENCH['fixture'](3185, 3436, items(*([2142] * 15 + [2309] * 4)),
                              items(2309, 2347, (2349, 40)), dict(Thieving=42, Ranged=56, Smithing=33),
                              {26: 10, 27: 1, 28: -1})
    config['equipment'] = [dict(id=i, count=c, slot=s) for i, c, s in [(86, 1, 2), (89, 1, 10), (78, 3, 13)]]
    paths = ('control/bench/ikov-knives.py', 'control/bench/ikov-knives.ts', 'control/bench/dt-lockstep.py',
             'control/tasks/quests/temple-of-ikov.ts', 'control/tasks/quests/temple-of-ikov-supplies.ts',
             'control/tasks/throwing-knives.ts', 'control/tasks/supply-sources.ts')
    result = dict(seed=216, quest='temple-of-ikov', gate='simulation', freshGatePasses=0, status='FAIL',
                  checkpoint='warrior-food-to-knives', fixture=config,
                  inputs={path: sha256((ROOT / path).read_bytes()).hexdigest() for path in paths})
    game = BENCH['LocalGame'](ROOT, ROOT, shutil.which('bun'), out, None, 'sp' + secrets.token_hex(5)[:9])
    game.simulate(216, [], None)
    try:
        with game.started(config) as initial:
            result['initial'] = observe(initial)
            assert result['initial']['journal'] == 'in-progress' and result['initial']['meals'] == 19
            result['exit'] = game.start_script('control/bench/ikov-knives.ts').wait()
            log = out / 'task.log'
            result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
            events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                      if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
            result['events'] = [e for e in events if e['name'] in ('ikov-warrior-food-ready', 'ikov-warrior-kit',
                                'throwing-knives-ready') or
                                (e['name'] == 'requirement-source-outcome' and e.get('goal') == 'throwing knives')]
            assert result['exit'] == 0, 'See task.log for the failing action'
            assert any(e.get('source') == 'bank-knives' and e['acquired'] == 0 for e in result['events'])
            assert any(e.get('source') == 'smith-knives' and e['acquired'] == 200 for e in result['events'])
            assert any(e['name'] == 'ikov-warrior-kit' and e['ready'] and e['before'] == 0 for e in result['events'])
            result['finish'] = observe(game.wait_for_state(lambda s: any(i['id'] == 864 for i in s['equipment'])))
            result['reload'] = observe(game.reload())
            for key in ('finish', 'reload'):
                current = result[key]
                assert current['journal'] == 'in-progress' and current['points'] == result['initial']['points']
                assert current['worn'] == {'86': 1, '89': 1, '78': 3, '864': 200}
                assert current['meals'] >= 15 and not current['modal'] and not current['dialog']
            result['status'] = 'PASS'
    finally:
        (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
        print(result['status'], result.get('finish'), result.get('reload'))


if __name__ == '__main__':
    main()
