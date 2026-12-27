"""Replay recorded examples with the exact held-out policies in both Lite seats."""
import argparse
import json
from pathlib import Path

from arena_model import verify
from field_rl import NETS, episodes
from freeze_rl import HERE, FINAL, schedule


def check_clock(root):
    # These two dagger fights diverged at tick 18 on the first login of a
    # fresh worker. Run each twice, once as the first fight in its own world.
    for seed, context in [(76510012, '0/1/0'), (76510018, '0/1/1')]:
        model = json.loads((HERE/'freeze-selective-model.json').read_text())
        match, = [m for m in schedule(FINAL, 24, model, 'final') if m['candidate'] == 'pressure'
                  and m['context'] == context and m['side'] == 0 and m['seed'] == seed]
        first, second = [row for _, row in episodes(root, [match, match], 1)]
        if first['records'] != second['records'] or first['dead'] != second['dead']:
            raise ValueError(f'First-login drift for seed {seed}')
        print('First login matched repeat', seed, first['ticks'], flush=True)


def replay(root, label):
    example = json.loads((HERE/'freeze-final.json').read_text())['examples'][label]
    model = json.loads((HERE/'freeze-selective-model.json').read_text())
    m, = [m for m in schedule(FINAL, 24, model, 'final') if m['candidate'] == 'adaptive'
          and m['context'] == example['context'] and m['side'] == 1 and m['seed'] == example['seed']]
    rival, bot = [dict(plan, network=NETS[agent]) if agent else plan
                  for agent, plan in zip(m['agents'], m['mobile'], strict=True)]
    peer = int(m['agents'][0]) if m['agents'][0] else 50
    verify(root, (label, m['seed'], [peer, m['safety']], m['gear'], rival, dict(selection='adaptive', policy=bot)))
    frames = (root/f'{label}-direct'/'frames.jsonl').read_text().splitlines()
    decisions = [json.loads(line)['decisions'][1] for line in frames]
    requests = [i for i, act in enumerate(decisions) if act and act.get('component') == 1592]
    expected = [] if example['tick'] is None else [example['tick']]
    if requests != expected:
        raise ValueError('Wrong Entangle decision tick')
    result = json.loads((root/f'{label}-direct'/'result.json').read_text())['results'][0]
    if result['outcome'] != example['outcome'] or bool(result['stats'][1]['impacts']) != label.endswith('hit'):
        raise ValueError('Changed outcome or freeze confirmation')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('case')
    args = parser.parse_args()
    args.root.mkdir(exist_ok=True)
    if args.case == 'clock':
        check_clock(args.root.resolve())
    else:
        replay(args.root.resolve(), args.case)
