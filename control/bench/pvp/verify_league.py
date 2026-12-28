"""Refit Red and Blue and verify the referee report from compact outcome logs."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import blue
import red
import referee

HERE = Path(__file__).resolve().parent
COMMITMENT = '8d2949abf85f7afa02d41f74475302b54b225768becab7e9a5b0f620dde7ed82'


def duplicate_check(rows, report):
    """Compare the outcomes of repeated lineups, regardless of entrant name."""
    seen = {}
    for row in rows:
        cell = (row['seed'] - report['firstSeed']) // report['seedsPerDepthAndMode']
        context = blue.context(cell % 2, cell // 2)
        ids = report['policySha256'][context]
        key = (row['seed'], row['side'], ids[row['candidate']], ids.get(row['rival'], row['rival']))
        duel = {k: v for k, v in row.items() if k not in ('candidate', 'rival')}
        if seen.setdefault(key, duel) != duel:
            raise ValueError(f'Repeated policy disagrees at {key}')
    print(f'{len(rows)-len(seen)} repeated starts with identical results.')


def verify(folder):
    def data(name):
        if folder is None:
            return gzip.decompress((HERE / 'league' / (name + '.jsonl.gz')).read_bytes())
        return (folder / (name + '.jsonl')).read_bytes()

    total = 0
    for generation in (1, 2):
        for agent in (blue, red):
            name = f'{agent.__name__}-{generation}'
            lines = data(name).splitlines()
            result = agent.fit(generation, map(json.loads, lines))
            if result != json.loads(agent.checkpoint(generation).read_text()):
                raise ValueError(f'Inconsistent checkpoint for {name}')
            total += len(lines)
    saved = json.loads((HERE / 'referee-results.json').read_text())
    first, count = saved['firstSeed'], saved['seedsPerDepthAndMode']
    if hashlib.sha256(str(first).encode()).hexdigest() != COMMITMENT:
        raise ValueError('Seed commitment mismatch')
    referee.require_fresh(first, count)
    raw = data('referee')
    rows = list(map(json.loads, raw.splitlines()))
    result = referee.build(rows, first, count)
    result['rawSha256'] = hashlib.sha256(raw).hexdigest()
    result['policySha256'] = referee.fingerprints(*referee.schedule(first, count))
    if result != saved:
        raise ValueError('Inconsistent referee report')
    duplicate_check(rows, result)
    print(f"Verified {total} training starts and {result['starts']} held-out starts.")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--logs', type=Path, help='Use a local directory of uncompressed JSONL results')
    verify(parser.parse_args().logs)
