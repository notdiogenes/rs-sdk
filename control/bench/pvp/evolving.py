"""Separate current-opponent comparison. Never feeds the frozen benchmark."""
import argparse
from pathlib import Path

import depth_referee
import field_rl
import permanent as v1
import pivot
import scorecard as sc
import tick_reply

CURRENT = ('depth', 'wide', 'frontier', 'rush', 'redDM', 'redEscape')
FOES = ('redDM', 'redEscape', 'depth')
TIED = ('pivot', 'intervene', 'short', 'darts', 'dynamic', 'held', 'explicit', 'once',
        'dynamic-gen0', 'dynamic-gen1', 'dynamic-gen2')
SEED = 1226000000


def fixtures(cell):
    actors, ids = v1.frozen(cell)
    lineup = {k: actors[ids[k]] for k in CURRENT}
    rivals = {'vs-'+k: lineup[k] for k in FOES}
    if cell == 'escape30':
        lineup.update({n: actors[ids[n]] for n in (*TIED, 'blue2', 'responseTrial')})
        rivals.update({t: tick_reply.opponent(t) for t in depth_referee.TACTICS})
    return lineup, rivals


def evaluate(folder, jobs, play, seed=SEED, build=fixtures):
    folder.mkdir(exist_ok=True, parents=True)
    records = []
    for cell in v1.CELLS:
        lineup, rivals = build(cell)
        ids = {k: v1.digest(v) for k,v in rivals.items()}
        for block in v1.BLOCKS:
            start = seed + v1.CELLS.index(cell)*10000 + v1.BLOCKS.index(block)*1000
            path = folder / f'{cell}-{block}.jsonl.gz'
            if play:
                games, nets = pivot.schedule(start, v1.COUNT, lineup, rivals,
                                            cell.endswith('30'), cell.startswith('deathmatch'))
                for g in games:
                    g['recordDamage'] = True
                    g['recordTimeout'] = True
                rows = [[g['candidate'], *v1.compact(g,r)] for g,r in
                        field_rl.episodes(folder, games, jobs, size=2000, networks=nets)]
                path.write_bytes(v1.compressed(rows))
            rows = v1.read_rows(path)
            if set(r[0] for r in rows) != set(lineup):
                raise ValueError('Changed panel')
            for name in lineup:
                tests = [r[1:] for r in rows if r[0] == name]
                v1.validate(cell, block, tests, ids, opponents=list(rivals), explicit_seed=start, allow_timeout=True)
                counts = sc.tensor(tests, list(rivals)).sum(axis=0)
                for i, foe in enumerate(rivals):
                    records.append(dict(cell=cell, block=block, actor=name, opponent=foe,
                                        timeouts=sum(r[1] == foe and r[4] == 'timeout' for r in tests),
                                        seed=start, policy=v1.digest(lineup[name]), rival=ids[foe],
                                        **sc.metrics(counts[i:i+1])))
    report = sc.csvtext(records)
    if play:
        (folder/'current.csv').write_text(report)
    elif report != (folder/'current.csv').read_text():
        raise ValueError('Changed current field or results')
    return records


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--jobs', type=int, default=6)
    parser.add_argument('--seed', type=int, default=SEED)
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    result = evaluate(args.folder.resolve(), args.jobs, not args.verify, args.seed)
    print('Current panel starts', sum(r['starts'] for r in result))
