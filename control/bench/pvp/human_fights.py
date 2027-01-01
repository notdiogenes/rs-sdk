"""Build a private opponent-forecast training set from Fleet Desk JSONL exports."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np

from opponent import TARGETS, targets

# Use the same observation transform as the live observed-kit policy.
PROFILE = """
import { profile } from './opponent.ts';
import { kitView } from './saradomin.ts';
for (const views of await Bun.stdin.json()) {
    const read = profile();
    console.log(JSON.stringify(views.map((v,t) => read(t, kitView(v)))));
}
"""


def examples(fights):
    """Group by fight. Never feed server rolls, hidden player stats or actions into x."""
    batches = []
    for match in fights:
        frames = match['frames']
        s = match['summary']
        if (s['source'] != 'fleet-human' or s['schema'] != 1 or s['tickMs'] != 400
                or len(frames) != s['ticks']+1 or not 1 <= s['ticks'] <= 750
                or any(f['tick'] != i for i, f in enumerate(frames))):
            raise ValueError('Incomplete or incompatible capture')
        if not s['valid'] or s['kit'] != 'goondelf' or s['outcome'] not in (
                'You win by KO', 'Bot wins by KO', 'Double KO', 'You escaped', 'Bot escaped', 'Both escaped', 'Contact lost · draw'):
            continue
        # Exclude idle KOs and rounds with no engaged human opponent.
        if not s['human']['inputs'] or not any(r['side']==0 for r in match['rolls']):
            continue
        batches.append(match)
    if not batches:
        return
    process = subprocess.run(['bun', '-e', PROFILE], text=True, check=True, capture_output=True,
                             cwd=Path(__file__).resolve().parents[3]/'server/engine/tools/lockstep',
                             input=json.dumps([[f['views'][1] for f in m['frames']] for m in batches]))
    for m, line in zip(batches, process.stdout.splitlines(), strict=True):
        x = np.asarray(json.loads(line), dtype=np.int16)
        if x.shape != (len(m['frames']),33):
            raise ValueError('Unexpected feature width')
        labels = np.asarray([[len(f['views'][0]['food']), 0,
                              int(any(style <= 1 for style, _ in f['hits'][1])), 0]
                             for f in m['frames']], dtype=np.int16)
        y = targets(x, labels)
        # Human intent isn't observable. This kit doesn't have the dagger.
        for name in ('retreat', 'special'):
            y[:, list(TARGETS).index(name)] = -1
        yield m['summary']['id'], x, y


def build(exports, output):
    seen = set()
    rows = []
    for file in exports:
        with file.open() as stream:
            for record in stream:
                fight = json.loads(record)
                if fight['summary'].get('source') in ('in-game-duel', 'in-game-wilderness'):
                    continue  # In-game Browser captures use a separate observation schema.
                key = fight['summary']['id']
                if key not in seen:
                    seen.add(key)
                    rows.append(fight)
    groups = list(examples(rows))
    if not groups:
        raise ValueError('No eligible observed-kit human fights')
    with output.open('xb') as stream:
        np.savez_compressed(stream, x=np.vstack([x for _, x, _ in groups]), y=np.vstack([y for _, _, y in groups]),
                            fight=np.concatenate([np.full(len(x), key) for key, x, _ in groups]))
    print(len(groups), 'training fights from', len(seen), 'unique records,', sum(len(x) for _,x,_ in groups), 'frames')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('exports', type=Path, nargs='+')
    args = parser.parse_args()
    build(args.exports, args.output)
