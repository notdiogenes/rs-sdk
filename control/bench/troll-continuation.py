"""Replay the audited Troll door checkpoint. This is not an empty-account run."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy
import struct
import zlib

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
ROOT = BENCH['ROOT']
SOURCE = HERE / 'evidence/dt/empty/troll-stronghold-incomplete-prerequisite.json'


def restore_stats(path, reached):
    # The standard fixture encodes level-floor XP and full HP. Preserve the
    # observed displayed XP and HP instead. See sdk/test/utils/save-generator.ts
    # for the v6 header, 21 stat records (tenths of XP, current level) and CRC.
    data = bytearray(path.read_bytes())
    if int.from_bytes(data[2:4], 'big') != 6 or len(reached['skills']) != 21:
        raise ValueError('Unexpected fixture format')
    for index, skill in enumerate(reached['skills']):
        offset = 28 + index * 5
        xp, level = struct.unpack_from('>IB', data, offset)
        if level != skill['level'] or xp > skill['xp'] * 10:
            raise ValueError('Mismatched stat ' + skill['name'])
        current = reached['player']['hp'] if skill['name'] == 'Hitpoints' else level
        struct.pack_into('>IB', data, offset, skill['xp'] * 10, current)
    struct.pack_into('>I', data, len(data) - 4, zlib.crc32(data[:-4]))
    path.write_bytes(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Use a new private output directory')
    source = json.loads(SOURCE.read_text())
    reached = source['reached']
    args.seed = source['seed']
    args.quest = source['quest']
    args.timeout = None
    journal, points, _ = BENCH['CASES'][args.quest]
    player = reached['player']
    skills = {s['name']: s['level'] for s in reached['skills'] if s['level'] > 1}
    inventory = [{k: item[k] for k in ('id', 'count')} for item in reached['inventory']]
    if reached['equipment'] or source['fixture']['bank'] or player['plane'] != 0:
        raise ValueError('Expected the unequipped ground-level door checkpoint')
    varps = {int(k): v for k, v in source['upstreamCheck']['varps'].items()}
    fixture = BENCH['fixture'](player['x'], player['z'], inventory, [], skills, varps)
    fixture['equipment'] = []
    BENCH['CASES'][args.quest] = (journal, points, fixture)

    class ContinuationGame(BENCH['LocalGame']):
        def _spawn(self, command, cwd, env, log):
            if log == 'engine.log':
                restore_stats(self.save, reached)
                (self.directory / 'initial.sav').write_bytes(self.save.read_bytes())
            return super()._spawn(command, cwd, env, log)

    BENCH['run'].__globals__['LocalGame'] = ContinuationGame
    paths = [SOURCE, Path(__file__).resolve(), HERE / 'dt-lockstep.py', ROOT / 'sdk/actions.ts',
             ROOT / 'sdk/actions-helpers.ts', ROOT / 'sdk/test/utils/save-generator.ts',
             HERE.parent / 'tasks/quests/troll-stronghold.ts', HERE.parent / 'tasks/quests/burthorpe-quest.ts']
    hashes = {str(p.relative_to(ROOT)): sha256(p.read_bytes()).hexdigest() for p in paths}
    try:
        BENCH['run'](args)
    finally:
        result = args.output / 'result.json'
        log = args.output / 'task.log'
        if result.exists() and log.exists():
            receipt = json.loads(result.read_text())
            events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                      if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
            first = next((e for e in events if e.get('name') == 'game-snapshot'), {})
            matched = all(first.get(k) == reached[k] for k in ('inventory', 'equipment', 'skills', 'player', 'questPoints'))
            receipt.update(inputs=hashes, auditSha256=sha256(log.read_bytes()).hexdigest(),
                           checkpointTick=reached['tick'], checkpointMatched=matched,
                           classification='Targeted checkpoint with the missing Death Plateau scouting flag restored',
                           phases=[e['name'] for e in events if e.get('kind') == 'phase'],
                           satisfied=[{k: e.get(k) for k in ('itemId', 'source', 'target', 'carried')}
                                      for e in events if e.get('name') == 'requirement-satisfied'])
            if not matched and receipt['status'] == 'PASS':
                receipt.update(status='FAIL', error='Starting state differs from the audited checkpoint')
            result.write_text(json.dumps(receipt, indent=2) + '\n')
    if receipt['status'] != 'PASS':
        raise RuntimeError(receipt['error'])


if __name__ == '__main__':
    main()
