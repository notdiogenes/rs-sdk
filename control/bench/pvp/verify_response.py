"""Verify the saved co-op response and reproduce the held-out report offline."""
import gzip
import json
from pathlib import Path

import blue_response
import response_eval

HERE = Path(__file__).resolve().parent
LOGS = HERE / 'league'


def verify():
    blue_response.run(LOGS, jobs=1, verify=True)
    used = set()
    for stage in blue_response.STAGES:
        path = LOGS / f'blue-response-{stage}.jsonl.gz'
        with gzip.open(path, 'rt') as stream:
            seeds = {json.loads(line)['seed'] for line in stream}
        if used & seeds:
            raise ValueError('Screen and validation overlap')
        used.update(seeds)
    saved = json.loads((HERE / 'response-eval-results.json').read_text())
    raw = gzip.decompress((LOGS / 'response-eval.jsonl.gz').read_bytes())
    if any(json.loads(line)['seed'] in used for line in raw.splitlines()):
        raise ValueError('Training and evaluation overlap')
    report = response_eval.report(raw, saved['historyFirst'], saved['redFirst'])
    if report != saved:
        raise ValueError('Held-out report mismatch')
    print(f"Verified {report['simulated']} simulated starts and {report['reused']} reused results.")


if __name__ == '__main__':
    verify()
