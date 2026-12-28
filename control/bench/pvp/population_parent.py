"""Pair Red with its pre-training parent and replay both neutral controls."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

import population as league
from hybrid_report import key, totals
from referee import describe, paired
from rush_gate import save

OUTPUT = league.HERE/'population-parent.json'


def fixtures(state):
    games, nets = [], {}

    def add(prefix, batch):
        part, models = batch
        for g in part:
            g['agents'] = [prefix+'/'+a if a else None for a in g['agents']]
        games.extend(part)
        nets.update({prefix+'/'+name: net for name, net in models.items()})

    # Replay the controls of the two initial generations without any new code
    # enabled. Keep the original enemies and both seats on the same seeds.
    for role in league.ROLES:
        stage = role+'0'
        initial = {k: v[:1] if k == 'red' and role == 'blue' else [] for k, v in state['history'].items()}
        _, (trial, models) = league.schedule(stage, initial)
        label = state['history'][role][0]['baseline']
        part = [g for g in trial if g['candidate'] == label]
        for g in part:
            own = g['side']
            g['mobile'][own] = {k: v for k, v in g['mobile'][own].items() if k != 'population'}
        add(stage, (part, models))

    # Copy precisely the tested Red schedule, removing only its new policy.
    for stage in league.ref.TEST:
        trial, models = league.fixtures(stage, state)
        part = [g for g in trial if g['candidate'] == 'red' and g['rival'] not in league.ref.PLAYERS]
        for g in part:
            own = g['side']
            g['mobile'][own] = {k: v for k, v in g['mobile'][own].items() if k != 'population'}
        add(stage, (part, models))
    return games, nets


def summarize(state, raw, read):
    tested = {key(r): r for r in league.checked(raw, fixtures(state))}
    control_count = 0
    for role in league.ROLES:
        base = state['history'][role][0]['baseline']
        for line in read(role+'0').splitlines():
            original = json.loads(line)
            if original['candidate'] == base:
                original.pop('population')
                if original != tested.pop(key(original)):
                    raise ValueError('Neutral policy changed a record')
                control_count += 1
    results = {}
    groups = {}
    for stage in league.ref.TEST:
        first, count, foes = league.ref.design(stage)
        rows = {key(r): r for r in map(json.loads, read(stage).splitlines())}
        keys = [[(s, 'red', b, i) for b in foes for i in (0, 1)] for s in range(first, first+count)]
        fitted = np.stack([totals([rows[k] for k in group]) for group in keys])
        parent = np.stack([totals([tested.pop(k) for k in group]) for group in keys])
        groups[stage] = fitted, parent
    if tested:
        raise ValueError('Extra parent starts')
    for name in (*league.ref.TEST, 'escape', 'deathmatch'):
        stages = (name,) if name in groups else (name+'1', name+'30')
        a, b = [np.vstack([groups[s][i] for s in stages]) for i in (0, 1)]
        rng = np.random.default_rng(235)
        n = len(a)//len(stages)
        weights = np.hstack([rng.multinomial(n, np.full(n, 1/n), 5000) for _ in stages])
        results[name] = dict(red=describe(a.sum(axis=0)), parent=describe(b.sum(axis=0)),
                             difference=paired(a, b, weights))
    return dict(sha256=hashlib.sha256(raw).hexdigest(), matchedControls=control_count,
                starts=len(raw.splitlines()), **results)


def repeat_batch(state):
    games, nets = league.fixtures('repeat', state)
    first, count, foes = league.ref.design('repeat')
    extra, extra_nets = league.ref.tick_reply.schedule(
        first, count, {'parent': league.base('red', True, False)}, foes)
    return games + extra, {**nets, **extra_nets}


def repeat_result(state, data):
    rows = league.checked(data, repeat_batch(state))
    result = league.ref.score('repeat', (r for r in rows if r['candidate'] != 'parent'))
    records = {key(r): r for r in rows}
    first, count, foes = league.ref.design('repeat')

    def tensor(actor):
        return np.stack([totals([records[s, actor, b, i] for b in foes for i in (0, 1)])
                         for s in range(first, first+count)])

    weights = np.random.default_rng(235).multinomial(count, np.full(count, 1/count), 5000)
    parent = tensor('parent')
    result['parent'] = dict(**describe(parent.sum(axis=0)),
                            redMinusParent=paired(tensor('red'), parent, weights))
    result['sha256'] = hashlib.sha256(data).hexdigest()
    result['includingParent'] = len(rows)
    return result


def confirmation(state, raw):
    rows = league.checked(raw, league.fixtures('confirm30', state))
    result = league.ref.score('confirm30', rows)
    result['sha256'] = hashlib.sha256(raw).hexdigest()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('run', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    state = json.loads(league.MODEL.read_text())
    if args.action == 'verify':
        data = summarize(state, league.archive('parent'), league.archive)
        data['repeat'] = repeat_result(state, league.archive('repeat'))
        data['confirm30'] = confirmation(state, league.archive('confirm30'))
        if data != json.loads(OUTPUT.read_text()):
            raise ValueError('Changed parent comparison')
        print('Reproduced parent panel and neutral control checks')
        return
    if not args.root or args.jobs < 1:
        parser.error('Use the completed evaluation directory and a positive worker count')
    root = args.root.resolve()

    def read(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if json.loads((root/league.MODEL.name).read_text()) != state:
        raise ValueError('Expected frozen policies')
    raw = league.pivot.collect(root, 'parent', fixtures(state), args.jobs, size=1800, detail=league.detail)
    data = summarize(state, raw, read)
    repeat = league.pivot.collect(root, 'repeat', repeat_batch(state), args.jobs, size=2000, detail=league.detail)
    data['repeat'] = repeat_result(state, repeat)
    raw = league.play(root, 'confirm30', league.fixtures('confirm30', state), args.jobs)
    data['confirm30'] = confirmation(state, raw)
    save(root/OUTPUT.name, data)


if __name__ == '__main__':
    main()
