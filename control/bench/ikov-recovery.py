"""Check Ikov's banked tokens or lose a pendant twice after Winelda has been paid."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

from dt_loss import run_loss

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
QUEST = 'temple-of-ikov'
# quest_ikov.constant and quest_ikov.obj. The Fire Warrior is defeated and
# Winelda is paid in both journals. Neither route should spend more roots.
CASES = {
    'lucien-bank': (60, 86, False),
    'armadyl-bank': (70, 87, False),
    'staff-bank': (60, 84, False),
    'lucien-loss': (60, 86, True),
    'armadyl-loss': (70, 87, True),
}


def verify(out, case, inputs):
    path = out / 'result.json'
    if not path.exists():
        return
    result = json.loads(path.read_text())
    result.update(case=case, inputs=inputs)
    stage, token, loss = CASES[case]
    try:
        log = out / 'task.log'
        if log.is_file():
            result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
        if result['status'] != 'PASS':
            return
        events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        result['phases'] = [e['name'] for e in events if e['kind'] == 'phase']
        if 'temple-of-ikov-fire-warrior' in result['phases'] or any(
                e['name'] == 'ikov-winelda-landing' and (e['before'] or e['after']) for e in events):
            raise RuntimeError('Repeated already completed Warrior or root handoff')
        if loss:
            for death, recovery in zip(result['deaths'], result['recovery']):
                if (death['stage'] != stage or not death['walking'] or [token, 1] not in death['inventory']
                        or recovery['resumed']['inventory'] or recovery['resumed']['equipment']):
                    raise RuntimeError('Expected full loss of the carried pendant during movement')
            starts = [i for i, e in enumerate(events) if e['name'] == 'quest-resumed']
            if len(starts) != 2:
                raise RuntimeError('Missing repeated native loss')
        else:
            starts = [0]
        checks = result['tokens'] = []
        for start, stop in zip(starts, starts[1:] + [len(events)]):
            segment = events[start:stop]
            bank = [e for e in segment if e['name'] == 'ikov-journal-item' and e['id'] == token]
            if len(bank) != 1 or bank[0]['banked'] != int(not loss) or bank[0]['restored'] != (not loss):
                raise RuntimeError('Expected one exact token storage check for the resumed journal')
            npc_ids = {86: (273,), 87: (274, 275), 84: ()}[token]
            replacements = [e['id'] for e in segment if e['name'] == 'ikov-talk'
                            and e['id'] in npc_ids and e['success']]
            if len(replacements) != int(loss):
                raise RuntimeError('Unconfirmed or duplicate replacement dialogue')
            # Sample on the verified handoff itself. Another loss may predate
            # the next periodic snapshot, and a staff is consumed on delivery.
            owned = ([e for e in segment if e['name'] == 'ikov-pendant-received'
                      and e['id'] == token] if loss else bank)
            if len(owned) != 1 or owned[0]['held'] != 1 or owned[0]['tick'] < bank[0]['tick']:
                raise RuntimeError('No observation with exactly one journal token')
            checks.append(dict(item=token, banked=bank[0]['banked'], sourceNpc=replacements, tick=owned[0]['tick']))
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', choices=CASES)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Use a fresh private directory')
    stage, token, loss = CASES[args.case]
    items = BENCH['items']
    # Stocks cover recovery meals only. Lost pendants must come from NPCs.
    config = BENCH['fixture'](3253, 3420, items(token) if loss else [],
                              items((385, 12)) if loss else items(token, (385, 4)),
                              dict(Prayer=43, Ranged=40, Thieving=42), {26: stage, 27: 1, 28: -1})
    config['equipment'] = []
    inputs = {p: sha256((BENCH['ROOT'] / p).read_bytes()).hexdigest() for p in (
        'control/bench/dt_loss.py', 'control/bench/ikov-recovery.py', 'control/bench/dt-loss.mjs',
        'control/bench/dt-lockstep.py', 'control/tasks/quests/temple-of-ikov.ts',
        'control/tasks/quests/temple-of-ikov-supplies.ts', 'control/tasks/quests/shared.ts',
        'control/tasks/quests/recover-life.ts', 'control/tasks/quests/toolkit-quest.ts')}
    try:
        if loss:
            plan = dict(varp=26, value=stage, item=token, walking=True, deaths=2)
            run_loss(QUEST, config, plan, args.output, seed=args.seed)
        else:
            journal, points, _ = BENCH['CASES'][QUEST]
            BENCH['CASES'][QUEST] = (journal, points, config)
            args.quest, args.timeout = QUEST, None
            BENCH['run'](args, initial_journal='in-progress')
    finally:
        verify(args.output, args.case, inputs)


if __name__ == '__main__':
    main()
