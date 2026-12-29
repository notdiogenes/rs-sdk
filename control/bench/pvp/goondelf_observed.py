"""Recheck aggregate hitmarks and equipment without exporting spectator rows."""
import argparse
from collections import Counter
import csv
from hashlib import sha256
from io import StringIO
from itertools import groupby
import json
from zipfile import ZipFile

from loadouts import GOONDELF

CAST = ('811', '1161', '710')
WHIP = '1658'


def directed(row, animations):
    return row['goondelf_facing_other'] == '1' and row['g_animation'] in animations


def capture(path, glory):
    with ZipFile(path) as z:
        def read(name):
            return csv.DictReader(StringIO(z.read(name+'.csv').decode()))

        for line in z.read('SHA256SUMS').decode().splitlines():
            checksum, name = line.split()
            if sha256(z.read(name)).hexdigest() != checksum:
                raise ValueError('Capture checksum mismatch')
        outfits = Counter(tuple(json.loads(r['items'])) for r in read('Goondelf') if r['items'])
        melee = [GOONDELF['worn'].get(str(i)) for i in range(12)]
        melee[2] = glory
        magic = melee.copy()
        magic[3], magic[4], magic[7] = GOONDELF['spare'], 3387, 4093
        if [k for k, _ in outfits.most_common(2)] != [tuple(melee), tuple(magic)]:
            raise ValueError('Observed outfits differ from the Arena kit')
        nearby = Counter(int(r['tick']) for r in read('nearby_players'))
        solo = [r for r in read('paired_ticks') if nearby[int(r['tick'])] == 1]

    result = Counter(melee=outfits[tuple(melee)], magic=outfits[tuple(magic)])
    for _, group in groupby(enumerate(solo), lambda x: int(x[1]['tick']) - x[0]):
        window = {int(r['tick']): r for _, r in group}
        if not any(directed(r, (*CAST, WHIP)) for r in window.values()):
            continue
        if len({r['other_name'] for r in window.values()}) != 1:
            raise ValueError('Multiple opponents within one window')
        result.update(windows=1, ticks=len(window))
        for t, row in window.items():
            hits = [d for d, kind in json.loads(row['other_hits'] or '[]') if kind == 1]
            result['direct'] += sum(hits)
            if directed(row, (WHIP,)) or any(
                    t-d in window and directed(window[t-d], CAST) for d in (3, 4, 5)):
                result['matched'] += max(hits, default=0)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('captures', nargs=2, help='Spectator archives in recording order')
    first, second = [capture(p, g) for p, g in zip(parser.parse_args().captures, (1712, 1708))]
    for row in (first, second, first + second):
        seconds = row['ticks'] * .4
        print(dict(row), 'seconds', seconds, 'matched DPS', row['matched']/seconds, 'all DPS', row['direct']/seconds)
