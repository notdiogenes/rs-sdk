"""Fresh-journal, zero-stock probes through the production quest controllers."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))

# Only the entry skills and prerequisite journal are seeded beyond maxed melee.
ENTRIES = {
    'waterfall-quest': ({}, {}),
    'death-plateau': ({}, {}),
    # A completed Death Plateau also has the secret path scouted. The journal
    # alone does not unlock the front door for Tenzing's boots.
    'troll-stronghold': ({'Agility': 15}, {314: 80, 315: 8}),
    'priest-in-peril': ({}, {}),
    'the-dig-site': ({'Thieving': 25, 'Agility': 10, 'Herblore': 10}, {}),
    'tourist-trap': ({'Smithing': 20, 'Fletching': 10}, {}),
    # Unset ice-arrow chest coordinate. The server chooses the chest.
    'temple-of-ikov': ({'Thieving': 42, 'Ranged': 1}, {28: -1}),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quest', choices=ENTRIES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    args.timeout = None
    if args.output.exists():
        parser.error('Use a new private output directory')
    journal, points, stocked = BENCH['CASES'][args.quest]
    skills, progress = ENTRIES[args.quest]
    start = stocked['position']
    config = BENCH['fixture'](start['x'], start['z'], [], [], skills, progress)
    config['equipment'] = []
    BENCH['CASES'][args.quest] = (journal, points, config)
    paths = [HERE / 'dt-lockstep.py', Path(__file__).resolve(),
             HERE.parent / 'tasks/quests' / (args.quest + '.ts'), HERE.parents[1] / 'sdk/item-requirements.ts',
             HERE.parents[1] / 'sdk/actions.ts', HERE.parent / 'tasks/item-providers.ts']
    checksums = {str(p.relative_to(HERE.parents[1])): sha256(p.read_bytes()).hexdigest() for p in paths}
    try:
        BENCH['run'](args)
    finally:
        result = args.output / 'result.json'
        log = args.output / 'task.log'
        if result.exists() and log.exists():
            receipt = json.loads(result.read_text())
            events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                      if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
            receipt.update(inputs=checksums, auditSha256=sha256(log.read_bytes()).hexdigest(),
                           phases=[e['name'] for e in events if e.get('kind') == 'phase'],
                           satisfied=[{k: e.get(k) for k in ('itemId', 'source', 'target', 'carried')}
                                      for e in events if e.get('name') == 'requirement-satisfied'])
            result.write_text(json.dumps(receipt, indent=2) + '\n')


if __name__ == '__main__':
    main()
