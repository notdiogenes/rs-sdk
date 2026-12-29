"""Fleet Desk Assistant. Paired escape and manual reaction-time qualification."""
import argparse
import json
from pathlib import Path

import evasion_referee as previous

ref = previous.ref
prior = previous.prior
BASE = ref.HERE / 'breakout'
PILOTS = [prior.blocks(2120000000 + i*10000, 32) for i in (
    0, 10, 11, 20, 30, 40, 41, 50, 51, 60, 61, 62, 70, 71, 80, 81)]
TEST = prior.blocks(2123000000, 64)
WHIP = prior.blocks(2123100000, 48)
CONTROL = prior.blocks(2123200000, 8)
STOP = prior.blocks(2123300000, 4)


def selected():
    old = previous.selected()
    rescue = {kit: dict(plan, wideWest=True) for kit, plan in old['escape']['rescue'].items()}
    rescue['unarmed'] = dict(rescue['depleted'], barrageGuard=dict(interval=13))
    rescue['other']['barrageGuard'] = dict(interval=9, waitForThaw=True)
    return dict(old, escape=dict(old['escape'], rescue=rescue))


def panels():
    old, current = previous.selected(), selected()
    arms = {m: dict(previous=old[m], assistant=current[m]) for m in ref.MODES}
    yield 'reversal', TEST, arms, 'reversal', prior.WEAK
    yield 'whipOnly', WHIP, arms, 'whipOnly', prior.WEAK
    yield 'stocked', CONTROL, arms, 'reversal', prior.ARMED
    yield 'stop', STOP, {m: dict(assistant=current[m]) for m in ref.MODES}, 'reversal', prior.WEAK


def audit():
    previous.audit([*PILOTS, *(spec for _, spec, *_ in panels())])


def play(raw, jobs):
    audit()
    raw.mkdir(parents=True, exist_ok=False)
    for panel, spec, arms, rival, kits in panels():
        print('Running', panel, flush=True)
        ref.play(raw/('assist-'+panel), spec, arms, jobs, panel == 'stop', rival, kits, verify_escape=True)


def delayed_comparison(ledger, records):
    """Count successful late clicks over all original starts. Pair on seed, seat and kit."""
    timing = []
    pairs = [dict(r, delayed=0, held=0) for r in ledger
             if r['panel'] in ('reversal', 'whipOnly') and r['cell'].startswith('escape')]
    for arm in ('previous', 'assistant'):
        trials = records[arm]
        rows = previous.timing(ledger, trials, arm)
        timing.extend(dict(arm=arm, **r) for r in rows)
        windows = (r for r in pairs if r['arm'] == arm and r['breakaway'])
        for r, trial in zip(windows, trials, strict=True):
            if trial['held'] not in (0, 1) or trial['held'] and (trial['gap'] < 12 or trial['lock']):
                raise ValueError(('Invalid separation', trial))
            r.update(delayed=int(trial['result'] == 'logout'), held=trial['held'])

    def score(batch):
        return dict(previous.scores(batch),
                    delayedPct=round(100*sum(r['delayed'] for r in batch)/len(batch), 6),
                    heldPct=round(100*sum(r['held'] for r in batch)/len(batch), 6))

    _, _, ci = ref.compare(pairs, score, [('delayedPct', 'delayed'), ('heldPct', 'held')])
    return timing, [r for r in ci if r['metric'] in ('delayedPct', 'heldPct')]


def verify(raw=None, jobs=3):
    audit()
    create = raw is not None
    if create:
        BASE.mkdir(exist_ok=True)
    ref.write(BASE/'policies.json', (json.dumps(selected(), indent=2)+'\n').encode(), create)
    ledger, groups = [], []
    for panel, spec, arms, rival, kits in panels():
        file = BASE/(panel+'.csv.gz')
        if create:
            batch = ref.evidence(panel, spec, arms, rival, panel == 'stop', raw,
                                 kits=kits, measure_fn=previous.measure, verify_escape=True)
            previous.check(batch, panel, spec, arms, kits)
            ref.receipts(file, batch)
        batch = ref.receipts(file)
        previous.check(batch, panel, spec, arms, kits)
        groups.append(prior.summary(panel, batch))
        ledger.extend(batch)

    records = {}
    for arm in ('previous', 'assistant'):
        file = BASE/('delay-'+arm+'.csv.gz')
        if create:
            print('Replaying', arm, flush=True)
            ref.receipts(file, previous.replay(raw, jobs, schedule=panels, arm=arm))
        records[arm] = ref.receipts(file)
    timing, extra = delayed_comparison(ledger, records)
    scores, changes, paired = previous.compare(ledger)
    for name, rows in [('scores', scores), ('changes', changes), ('paired', paired+extra), ('timing', timing)]:
        ref.write(BASE/(name+'.csv'), ref.csv_bytes(rows), create)
    result = dict(safety=50, heldOut=prior.summary('all', ledger), panels=groups,
                  extraTicks=previous.DELAY, delays={
                      arm: dict(replayed=len(rows), accepted=sum(t['result']=='logout' for t in rows),
                                held=sum(t['held'] for t in rows), ticks=sum(t['ticks'] for t in rows))
                      for arm, rows in records.items()})
    ref.write(BASE/'qualification.json', (json.dumps(result, indent=2)+'\n').encode(), create)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['run', 'verify'])
    parser.add_argument('--raw', type=Path)
    parser.add_argument('--jobs', type=int, default=3)
    args = parser.parse_args()
    if (args.command == 'run') != bool(args.raw) or args.jobs < 1:
        parser.error('Supply a new --raw directory only with run, and a positive worker count.')
    if args.raw:
        play(args.raw, args.jobs)
    print(json.dumps(verify(args.raw, args.jobs), indent=2))
