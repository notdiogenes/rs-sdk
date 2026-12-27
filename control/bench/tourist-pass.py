"""Start on the south edge of Shantay Pass, replacing a depleted anvil bar."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Use a fresh private directory')
    args.quest, args.timeout = 'tourist-trap', None
    journal, points, anvil = BENCH['CASES']['tourist-anvil']
    # Retain the plans and the original bank. Force a return through the gate.
    config = dict(anvil, position=dict(x=3302, z=3115, level=0), equipment=[],
                  inventory=[i for i in anvil['inventory'] if i['id'] != 2349])
    BENCH['CASES'][args.quest] = (journal, points, config)
    inputs = {p: sha256((BENCH['ROOT'] / p).read_bytes()).hexdigest() for p in (
        'control/bench/tourist-pass.py', 'control/bench/dt-lockstep.py',
        'control/tasks/quests/tourist-trap.ts', 'control/tasks/quests/tourist-trap-supplies.ts',
        'control/tasks/quests/shared.ts', 'control/tasks/quests/toolkit-quest.ts')}
    try:
        BENCH['run'](args, initial_journal='in-progress')
    finally:
        path = args.output / 'result.json'
        if path.exists():
            result = json.loads(path.read_text())
            result.update(inputs=inputs, case='tourist-pass')
            log = args.output / 'task.log'
            if log.exists():
                result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
                events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                          if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
                result['exits'] = [e for e in events if e['name'] == 'tourist-trap-pass-exit']
                if result['status'] == 'PASS' and not any(e['crossed'] and e['z'] > 3116 for e in result['exits']):
                    result.update(status='FAIL', error='No verified northward exit through Shantay Pass')
            path.write_text(json.dumps(result, indent=2) + '\n')
            if result['status'] == 'FAIL' and result.get('exit') == 0:
                raise RuntimeError(result['error'])


if __name__ == '__main__':
    main()
