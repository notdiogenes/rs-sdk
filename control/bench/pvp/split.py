"""Alternate mode-specialized Reds with one cross-mode Blue, then freeze all three."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path

import pivot
import population as league
import population_red
import split_blue
import split_red
import split_referee as ref
from rush_gate import save

HERE = Path(__file__).resolve().parent
MODEL = HERE/'split-model.json'
RESULTS = HERE/'split-results.json'
REPEAT = HERE/'split-repeat.json'
ROLES = {'redDM': split_red, 'redEscape': split_red, 'blue': split_blue}
ROUNDS = tuple(role+str(i) for i in range(3) for role in ROLES)
TRAIN = (*ROUNDS, *(role+'Check' for role in ROLES))
MIX = ('current',)*8 + ('previous',)*4 + ('frontier',)*4 + ('rush',)*4 + ('self',)*2 + ('cross',)*2


def fighter(role, policy, deep, dm):
    return league.entrant('blue' if role == 'blue' else 'red', policy, deep, dm)


def opponent(role, slot, histories, deep, dm, index):
    if slot in ('rush', 'frontier'):
        return slot, league.base(slot, deep, dm)
    red = 'redDM' if dm else 'redEscape'
    team = red if role == 'blue' else 'blue'
    if slot == 'cross':
        team = 'redEscape' if dm else 'redDM'
    elif slot == 'self':
        team = role
    pool = histories[team]
    if slot == 'previous':
        pool = pool[:-1]
    if pool:
        i = index % len(pool) if slot in ('previous', 'self') else len(pool)-1
        tag, policy = team+str(i), pool[i]['policy']
    elif slot == 'previous':
        return team+'Base', league.base('blue' if team == 'blue' else 'red', deep, dm)
    else:
        tag, policy = team+'Prior', ROLES[team].prior()
    return tag, fighter(team, policy, deep, dm)


def schedule(stage, histories):
    role = next(r for r in ROLES if stage.startswith(r))
    model, history = ROLES[role], histories[role]
    final = stage.endswith('Check')
    if final:
        candidates = {'neutral': model.baseline(), 'prior': model.prior()}
        for i, entry in enumerate(history):
            if entry['policy'] not in candidates.values():
                candidates[f'g{i}'] = entry['policy']
    else:
        candidates = model.population(role, history)
    cells = pivot.HISTORY if role == 'blue' else pivot.HISTORY[:2] if role == 'redEscape' else pivot.HISTORY[2:]
    games, networks, lineups = [], {}, {}
    for i, slot in enumerate(MIX*(3 if final else 1)):
        cell = cells[(i + len(history) + i//24) % len(cells)]
        deep, dm = cell.endswith('30'), cell.startswith('deathmatch')
        tag, rival = opponent(role, slot, histories, deep, dm, i+len(history))
        if cell not in lineups:
            lineups[cell] = {n: fighter(role, p, deep, dm) for n, p in candidates.items()}
        seed = 104000000 + TRAIN.index(stage)*1000 + i
        group, nets = pivot.schedule(seed, 1, lineups[cell], {slot+'/'+tag: rival}, deep, dm)
        for name, net in nets.items():
            if networks.setdefault(cell+'/'+name, net) != net:
                raise ValueError('Inconsistent network')
        for g in group:
            g['agents'] = [cell+'/'+name if name else None for name in g['agents']]
        games.extend(group)
    return role, candidates, (games, networks)


def select(role, candidates, rows, *, final=False):
    """Always compare to both controls. Breed the strongest active new challengers."""
    prior = ROLES[role].prior()
    search = {n: p for n, p in candidates.items() if p != prior}
    # A new weight matrix can still exactly reproduce the prior fighter.
    # Count changed fight records before deciding which finalist to freeze.
    if final:
        changes = {}
        for control in ('prior', 'neutral'):
            original = {(r['seed'], r['side']): population_red._trace(r)
                        for r in rows if r['candidate'] == control}
            changes[control] = {n: sum(population_red._trace(r) != original[r['seed'], r['side']]
                                       for r in rows if r['candidate'] == n) for n in candidates}
        distinct = {n: p for n, p in search.items() if all(c[n] for c in changes.values())}
        if distinct:
            search = {'neutral': search['neutral'], **distinct}
    result = population_red.select(search, [r for r in rows if r['candidate'] in search])
    if final:
        result['changedFrom'] = changes
    all_scores = population_red.select(candidates, rows)
    result['scores'] = all_scores['scores']
    result['winner'] = all_scores['winner']
    elites = result.pop('elites')
    result['runner'] = elites[1] if len(elites) > 1 else prior
    result['opponents'] = dict(Counter(r['rival'] for r in rows if r['candidate'] == result['champion']))
    return result


def train(read):
    histories = {role: [] for role in ROLES}
    final = {}
    for stage in TRAIN:
        role, candidates, batch = schedule(stage, histories)
        rows = league.checked(read(stage, batch), batch)
        result = select(role, candidates, rows, final=stage not in ROUNDS)
        if stage in ROUNDS:
            histories[role].append(result)
        else:
            final[role] = result
        print(stage, result['champion'], result['winner'],
              {k: s['score5'] for k, s in result['scores'].items()}, flush=True)
    return dict(safety=50, history=histories, final=final)


def fixtures(stage, state):
    def actor(name, deep, dm):
        if name in ROLES:
            return fighter(name, state['final'][name]['policy'], deep, dm)
        if name in ref.PRIOR:
            role = 'blue' if name == 'priorBlue' else 'redDM'
            return fighter(role, ROLES[role].prior(), deep, dm)
        return league.base(name, deep, dm)
    return ref.fixtures(stage, actor)


def archive(stage):
    return gzip.decompress((HERE/'league'/f'split-{stage}.jsonl.gz').read_bytes())


def report(state, read):
    seen, hashes, counts = set(), {}, {}
    blocks, records = {}, {}
    for stage in (*TRAIN, *ref.TEST):
        raw = read(stage)
        hashes[stage] = hashlib.sha256(raw).hexdigest()
        counts[stage] = len(raw.splitlines())
        seeds = {json.loads(line)['seed'] for line in raw.splitlines()}
        if seen & seeds:
            raise ValueError('Overlapping seed blocks')
        seen.update(seeds)
        if stage in ref.TEST:
            records[stage] = league.checked(raw, fixtures(stage, state))
            blocks[stage] = ref.score(stage, records[stage])
    return dict(safety=50, training=sum(counts[s] for s in TRAIN), evaluation=sum(counts[s] for s in ref.TEST),
                seeds=len(seen), starts=counts, sha256=hashes, combined=ref.combined(records), **blocks)


def repeat(state, raw):
    rows = league.checked(raw, fixtures('repeat', state))
    result = ref.score('repeat', rows)
    return dict(sha256=hashlib.sha256(raw).hexdigest(), **result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('train', 'evaluate', 'repeat', 'verify'))
    parser.add_argument('root', type=Path, nargs='?')
    parser.add_argument('--jobs', type=int, default=8)
    args = parser.parse_args()
    if args.action == 'verify':
        model = train(lambda stage, batch: archive(stage))
        if model != json.loads(MODEL.read_text()) or report(model, archive) != json.loads(RESULTS.read_text()):
            raise ValueError('Changed specialist selection or results')
        if repeat(model, archive('repeat')) != json.loads(REPEAT.read_text()):
            raise ValueError('Changed independent repeat')
        print('Reproduced all three specialists and paired comparisons')
        return
    if not args.root or args.jobs < 1:
        parser.error('Specify a fresh directory and a positive worker count')
    root = args.root.resolve()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)

    def raw(stage):
        return (root/f'pivot-{stage}.jsonl').read_bytes()

    if args.action == 'train':
        save(root/MODEL.name, train(lambda stage, batch: league.play(root, stage, batch, args.jobs)))
        return
    state = json.loads(MODEL.read_text())
    if json.loads((root/MODEL.name).read_text()) != state or train(lambda stage, batch: raw(stage)) != state:
        raise ValueError('Expected frozen specialist policies')
    if args.action == 'repeat':
        data = league.play(root, 'repeat', fixtures('repeat', state), args.jobs)
        save(root/REPEAT.name, repeat(state, data))
        return
    for stage in ref.TEST:
        batch = fixtures(stage, state)
        data = pivot.collect(root, stage, batch, args.jobs, size=3000, detail=league.detail)
        rows = league.checked(data, batch)
        result = ref.score(stage, rows)
        print(stage, {a: v['utility50'] for a, v in result['panel']['fighters'].items()}, flush=True)
    save(root/RESULTS.name, report(state, raw))


if __name__ == '__main__':
    main()
