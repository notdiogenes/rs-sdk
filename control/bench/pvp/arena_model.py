"""Resolve private arena selections and replay the released policies against Lite."""
import json
from pathlib import Path

from league import SAFETY, SETS
from run import HERE

# Keep the historical league-model.json baseline independent of arena releases.
SOURCES = {
    'low':    {0: 'tempo', 50: 'tempo',   100: 'cover'},
    'bis':    {0: 'tempo', 50: 'tempo',   100: 'cover'},
    'random': {0: 'tempo', 50: 'balance', 100: 'cover'},
}


def selections():
    models = {name: json.loads((HERE/f'{name}-model.json').read_text())
              for name in ('tempo', 'balance', 'cover')}
    result = {}
    for group in SETS:
        result[group] = {}
        for safety in SAFETY:
            source = SOURCES[group][safety]
            entry = models[source][group][str(safety)]
            result[group][safety] = dict(selection=source, generation=entry['generation'],
                                         policy=entry['policy'])
    return result


def probes():
    from league import kits
    from loadouts import BIS, LOW
    from guard import incumbent
    model, old = selections(), incumbent()
    for i, group in enumerate(('bis', 'low', 'random')):
        for j, safety in enumerate(SAFETY):
            seed = 841 + 3*i + j
            yield (f'{group}-{safety}', seed, [safety, safety], kits(group, seed, 0),
                   old[group][str(safety)]['policy'], model[group][safety])
    yield 'steel-vs-whip', 850, [0, 100], [BIS, LOW], model['bis'][0]['policy'], model['low'][100]


def verify(root, probe):
    from mobile_compare import compare_mobile
    from run import run
    name, seed, safety, gear, rival, entry = probe
    paths = []
    for mode in ('full', 'arena', 'direct'):
        path = root/f'{name}-{mode}'
        # The browser seat is occupied by a second Lite client in these replays.
        run(path, mode, seed, 1, 2, safety, mobile=[rival, entry['policy']], gear=gear)
        paths.append(path)
    print(name, entry['selection'], compare_mobile(*paths), flush=True)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--case', choices=[p[0] for p in probes()])
    args = parser.parse_args()
    root = args.out.resolve()
    root.mkdir(mode=0o700)
    for probe in probes():
        if args.case is None or args.case == probe[0]:
            verify(root, probe)
