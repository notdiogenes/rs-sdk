"""Replay the Fleet policy from the second seat against a Lite client running south."""
import argparse
import json
from pathlib import Path

from arena import fleet_match
from compare import read
from mobile_compare import compare_arena
from run import run


def replay(root, name, seed):
    gear, entry = fleet_match('pursuit', 50, True, False)
    kit = [dict(k, deep=True, deathmatch=False) for k in gear]
    plan = entry['policy']
    assert plan['chase'] == 'selective'
    opening = fleet_match('frontier', 50, True, False)[1]['policy']
    for mode in ('direct', 'arena'):
        run(root/mode, mode, seed, 1, 2, [50, 50], mobile=[opening, plan], gear=kit, runner=name)
    receipt = compare_arena(root/'arena', root/'direct')
    _, rows = read(root/'direct')
    origin = rows[0]['views'][1]['foeZ']
    onset = next(r['tick'] for r in rows if r['views'][1]['foeZ'] <= origin-2)
    if (name == 'immediate') != (onset <= 10):
        raise ValueError('Expected a different reservation decision')
    casts = [r['tick'] for r in rows if r['tick'] >= onset and (r['decisions'][1] or {}).get('component') == 1592]
    if not casts:
        raise ValueError('Pursuit never requested Entangle')
    return dict(runner=name, onset=onset, attempts=casts, **receipt)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    folder = args.folder.resolve()
    folder.mkdir(parents=True)
    results = []
    for i, name in enumerate(('immediate', 'short', 'reactive')):
        path = folder/name
        path.mkdir()
        results.append(replay(path, name, 1600000001+i))
        print(results[-1], flush=True)
    (folder/'replay.json').write_text(json.dumps(results, indent=2)+'\n')
