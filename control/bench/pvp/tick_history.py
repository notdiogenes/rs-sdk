"""Replay every archived melee generation on a fixed evaluation panel."""
from collections import Counter
from pathlib import Path
import json
import sys

from tick_league import KEYS, panel, play

START = 2352001
COUNT = 16


def main(root):
    state = json.loads(Path(__file__).with_name('tick-model.json').read_text())
    archive = state['archive'] + [state['champions']]
    assert len(archive) == state['generation']+1 == 5
    choices = {k: [g[k[0]][k[1]] for g in archive] for k in KEYS}
    result = {str(i): {s: Counter() for _, s in KEYS} for i in range(len(archive))}
    for seed in range(START, START+COUNT, 2):
        scores = play(root, state, choices, range(seed, seed+2), 3, test=True)
        for (kit, safety, i), rows in scores.items():
            if len(rows) != 4*len(panel(state, kit)):
                raise ValueError('Incomplete seats or panel')
            result[str(i)][safety].update(fights=len(rows), wins=sum(t[0] for t in rows),
                                          survived=sum(t[1] for t in rows))
    report = dict(firstSeed=START, seeds=COUNT, opponents=list(panel(state, 'hide')), generations=result)
    (root/'tick-history.json').write_text(json.dumps(report, indent=2)+'\n')


if __name__ == '__main__':
    root = Path(sys.argv[1]).resolve()
    root.mkdir(mode=0o700)
    main(root)
