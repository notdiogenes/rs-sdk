"""Alternating population self-play on the local safety-50 duel engine."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path

import blue
import intervene
import pivot
import population_blue
import population_red
import population_referee as ref
import red_open
import short_reply as short
from hybrid_report import key
from rush_gate import save

HERE = Path(__file__).resolve().parent
MODEL = HERE/'population-model.json'
RESULTS = HERE/'population-results.json'
PRIOR = json.loads(intervene.MODEL.read_text())
ROLES = {'red': population_red, 'blue': population_blue}
ROUNDS = ('red0', 'blue0', 'red1', 'blue1', 'red2', 'blue2', 'red3')
TRAIN = (*ROUNDS, 'redCheck', 'blueCheck')
# Every fifth slot is a new opening in that cell. Rotate across generations.
MIX = ('current',)*7 + ('previous',)*4 + ('frontier',)*4 + ('rush',)*3 + ('self',)*2


def base(role, deep, dm):
    if role == 'red':
        return red_open.policy(deep, dm)
    if role in ('blue', 'rush') and deep and not dm:
        return short.fighter(short.BASE)
    return blue.release('frontier', deep, dm)


def entrant(role, policy, deep, dm):
    kit, plan = base(role, deep, dm)
    return kit, dict(plan, population=dict(role=role, weights=policy['weights']))


def opponent(role, slot, histories, deep, dm, offset):
    if slot in ('frontier', 'rush'):
        return slot, base(slot, deep, dm)
    other = 'blue' if role == 'red' else 'red'
    team = role if slot == 'self' else other
    history = histories[team]
    if slot == 'current':
        idx = len(history)-1
    else:
        # Exclude the most recent opposing checkpoint. The same team can
        # spar against any of its completed generations.
        count = len(history) if slot == 'self' else max(0, len(history)-1)
        idx = offset % count if count else -1
    if idx >= 0:
        return team+str(idx), entrant(team, history[idx]['policy'], deep, dm)
    if team == 'red':
        return 'redOpen', red_open.policy(deep, dm)
    if slot == 'current':
        return 'intervention', intervene.fighter(PRIOR, 'blue', deep, dm)
    return 'blue2', blue.policy(deep, dm)


def schedule(stage, histories):
    role = 'red' if stage.startswith('red') else 'blue'
    train = ROLES[role]
    final = stage.endswith('Check')
    generation = TRAIN.index(stage)
    if final:
        candidates = {'baseline': train.baseline(),
                      **{f'g{i}': entry['policy'] for i, entry in enumerate(histories[role])}}
    else:
        candidates = train.population(histories[role])
    games, networks = [], {}
    for index, slot in enumerate(MIX*(4 if final else 1)):
        cell = pivot.HISTORY[(index + generation + index//20) % 4]
        deep, dm = cell.endswith('30'), cell.startswith('deathmatch')
        label, rival = opponent(role, slot, histories, deep, dm, index + generation)
        actors = {n: entrant(role, model, deep, dm) for n, model in candidates.items()}
        seed = 103000000 + generation*1000 + index
        group, nets = pivot.schedule(seed, 1, actors, {slot+'/'+label: rival}, deep, dm)
        for name, net in nets.items():
            if networks.setdefault(cell+'/'+name, net) != net:
                raise ValueError('Inconsistent network')
        for g in group:
            g['agents'] = [cell+'/'+name if name else None for name in g['agents']]
        games.extend(group)
    return candidates, (games, networks)


def detail(g, r):
    side = g['side']
    kit = g['gear'][side]
    result = dict(cell=('deathmatch' if kit['deathmatch'] else 'escape')+('30' if kit['deep'] else '1'))
    for field, i in [('population', side), ('otherPopulation', 1-side)]:
        if 'population' in r['step'][i]:
            result[field] = r['step'][i]['population']
    return result


def play(root, stage, batch, jobs):
    return pivot.collect(root, stage, batch, jobs, size=1650, detail=detail)


def checked(raw, batch):
    records = pivot.checked(raw, batch)
    for g in batch[0]:
        r = records[key(g)]
        kit = g['gear'][g['side']]
        expected = ('deathmatch' if kit['deathmatch'] else 'escape')+('30' if kit['deep'] else '1')
        if r['cell'] != expected or g['safety'] != 50:
            raise ValueError('Unexpected mode or safety')
        for field, i in [('population', g['side']), ('otherPopulation', 1-g['side'])]:
            plan = g['mobile'][i].get('population')
            ref.check_log(r, plan['role'] if plan else 'control', field)
            if plan and plan['role'] == 'blue' and any(r[field]['actions'][4:]):
                raise ValueError('Invalid Blue action')
    return list(records.values())


def train(read):
    histories = dict(red=[], blue=[])
    final = {}
    for stage in TRAIN:
        role = 'red' if stage.startswith('red') else 'blue'
        candidates, batch = schedule(stage, histories)
        rows = checked(read(stage, batch), batch)
        result = ROLES[role].select(candidates, rows)
        result['opponents'] = dict(Counter(r['rival'] for r in rows if r['candidate'] == result['champion']))
        if stage in ROUNDS:
            histories[role].append(result)
        else:
            final[role] = result
    return dict(safety=50, history=histories, final=final)


def fixtures(stage, state):
    def fighter(name, deep, dm):
        if name in ROLES:
            return entrant(name, state['final'][name]['policy'], deep, dm)
        return base(name, deep, dm)
    return ref.fixtures(stage, fighter)


def evaluate(root, state, jobs):
    for stage in ref.TEST:
        batch = fixtures(stage, state)
        rows = checked(play(root, stage, batch, jobs), batch)
        result = ref.score(stage, rows)
        print(stage, {name: v['utility50'] for name, v in result['panel']['fighters'].items()}, flush=True)


def archive(stage):
    return gzip.decompress((HERE/'league'/f'population-{stage}.jsonl.gz').read_bytes())


def report(state, read):
    seen, hashes, counts = set(), {}, {}
    records, blocks = {}, {}
    for stage in (*TRAIN, *ref.TEST):
        raw = read(stage)
        hashes[stage] = hashlib.sha256(raw).hexdigest()
        counts[stage] = len(raw.splitlines())
        seeds = {json.loads(line)['seed'] for line in raw.splitlines()}
        if seen & seeds:
            raise ValueError('Overlapping seed blocks')
        seen.update(seeds)
        if stage in ref.TEST:
            records[stage] = checked(raw, fixtures(stage, state))
            blocks[stage] = ref.score(stage, records[stage])
    return dict(safety=50, training=sum(counts[s] for s in TRAIN), evaluation=sum(counts[s] for s in ref.TEST),
                seeds=len(seen), starts=counts, sha256=hashes, combined=ref.combined(records), **blocks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'evaluate', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=7)
    args = parser.parse_args()
    if args.action == 'verify':
        model = train(lambda s, b: archive(s))
        if model != json.loads(MODEL.read_text()) or report(model, archive) != json.loads(RESULTS.read_text()):
            raise ValueError('Changed population or referee results')
        print('Reproduced both populations and the independent comparisons')
        return
    if not args.root or args.jobs < 1:
        parser.error('Specify a fresh output directory and a positive worker count')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if args.action == 'train':
        save(root/MODEL.name, train(lambda s, b: play(root, s, b, args.jobs)))
        return
    state = json.loads(MODEL.read_text())
    if json.loads((root/MODEL.name).read_text()) != state or train(lambda s, b: raw(s)) != state:
        raise ValueError('Expected the frozen self-play run')
    evaluate(root, state, args.jobs)
    save(root/RESULTS.name, report(state, raw))


if __name__ == '__main__':
    main()
