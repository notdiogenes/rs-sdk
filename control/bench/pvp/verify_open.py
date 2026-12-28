"""Rebuild Red Open, the frozen Blue confirmation and the independent Red test."""
import gzip
from hashlib import sha256
import json
from pathlib import Path

import blue_confirm
import confirm_league
import red_open

HERE = Path(__file__).resolve().parent


def outcomes(name):
    return gzip.decompress((HERE / 'league' / (name + '.jsonl.gz')).read_bytes())


def training():
    model = json.loads(red_open.MODEL.read_text())
    options = {red_open.cell(*pair): red_open.ARMS for pair in red_open.CELLS}
    used = set()
    for stage, (start, count) in red_open.STAGES.items():
        if model['stages'][stage] != [start, count]:
            raise ValueError('Changed training schedule')
        raw = outcomes('red_open-' + stage)
        rows = list(map(json.loads, raw.splitlines()))
        seeds = {row['seed'] for row in rows}
        if used & seeds:
            raise ValueError('Reuse of screening seeds')
        used.update(seeds)
        scores = red_open.fit(stage, options, rows)
        if scores != model['scores'][stage]:
            raise ValueError(f'Changed {stage} scores')
        if stage == 'screen':
            options = red_open.finalists(scores)
        elif red_open.select(scores) != model['choices']:
            raise ValueError('Changed Red choices')
        print(f'{stage} verified across {len(rows)} starts.')
    return used


def verify():
    blue_confirm.freeze()
    used = training()
    for stage in confirm_league.COUNTS:
        saved = json.loads((HERE / (stage + '-results.json')).read_text())
        first = saved['firstSeed']
        digest = sha256(str(first).encode()).hexdigest()
        if digest != confirm_league.COMMITMENTS[stage]:
            raise ValueError('Unregistered evaluation seeds')
        raw = outcomes(stage)
        rows = list(map(json.loads, raw.splitlines()))
        seeds = {row['seed'] for row in rows}
        if used & seeds:
            raise ValueError('Training or evaluation seeds reused')
        used.update(seeds)
        _, _, hashes = confirm_league.schedule(stage, first)
        report = confirm_league.build(stage, first, rows)
        report.update(policySha256=hashes, firstSeedSha256=digest, rawSha256=sha256(raw).hexdigest())
        if report != saved:
            raise ValueError(f'Inconsistent {stage} report')
        if stage == 'confirmation':
            blue_confirm.audit(raw, saved)
        print(f'{stage} verified across {len(rows)} starts.')


if __name__ == '__main__':
    verify()
