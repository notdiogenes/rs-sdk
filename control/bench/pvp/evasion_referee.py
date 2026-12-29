"""Paired local disengagement test. Only the in-memory Referee attempts logout."""
import argparse
import json
from pathlib import Path

import survival_referee as prior

ref = prior.ref
BASE = ref.HERE / 'evasion'
# Reserve every exploration block, including discarded and incomplete trials.
PILOTS = [prior.blocks(2110000000 + i * 10000, 32) for i in (
    0, 10, 11, 20, 21, 30, 31, 40, 41, 50, 51, 60, 61, 70, 71, 72, 73,
    120, 121, 140, 160, 161, 162, 163, 200, 201, 220, 221)]
TEST = prior.blocks(2113000000, 64)
WHIP = prior.blocks(2113100000, 48)
CONTROL = prior.blocks(2113200000, 8)
STOP = prior.blocks(2113300000, 4)


def selected():
    previous = prior.selected()
    rescue = {kit: dict(plan, detour=True) for kit, plan in previous['escape']['rescue'].items()}
    return dict(previous, escape=dict(previous['escape'], rescue=rescue))


def panels():
    previous, current = prior.selected(), selected()
    arms = {m: dict(previous=previous[m], assistant=current[m]) for m in ref.MODES}
    yield 'reversal', TEST, arms, 'reversal', prior.WEAK
    yield 'whipOnly', WHIP, arms, 'whipOnly', prior.WEAK
    yield 'stocked', CONTROL, arms, 'reversal', prior.ARMED
    yield 'stop', STOP, {m: dict(assistant=current[m]) for m in ref.MODES}, 'reversal', prior.WEAK


def audit(extra=()):
    ref.audit([*prior.PILOTS, *(spec for _, spec, _, _ in prior.development()),
               prior.TEST, prior.WHIP, prior.CONTROL, prior.STOP,
               *PILOTS, *(spec for _, spec, *_ in panels()), *extra])


def play(raw, jobs):
    audit()
    raw.mkdir(parents=True, exist_ok=False)
    for panel, spec, arms, rival, kits in panels():
        print('Running', panel, flush=True)
        ref.play(raw/('assist-'+panel), spec, arms, jobs, panel == 'stop', rival, kits, verify_escape=True)


def measure(raw, panel):
    row = prior.measure(raw, panel)
    frames = raw['assistant']['frames']
    first = next((i for i, f in enumerate(frames) if f[9] >= 12), None)
    accepted = raw['assistant']['logoutAccepted']
    # Slots 9 and 16 are Chebyshev separation and remaining server lock.
    # Reject a transient gap, a missing combat lock or a silent disconnect.
    locked = any(f[16] > 0 for f in frames)
    clear = sum(f[9] >= 12 and f[16] == 0 for f in frames[-3:])
    if accepted != (row['result'] == 'logout') or accepted and not (locked and clear == 3):
        raise ValueError(('Unverified logout', row['seed']))
    return dict(row, breakaway=int(accepted), breakTicks=row['ticks'] if accepted else 0,
                hadLock=int(locked), clearLastThree=clear, lastLock=frames[-1][16],
                reached=int(first is not None),
                lost=int(first is not None and any(f[9] < 12 for f in frames[first:])),
                lockedFirst=int(first is not None and frames[first][16] > 0),
                lockAtGap=frames[first][16] if first is not None else 0,
                escaped=int(accepted or row['exit'] and not row['dead']),
                deeper=int(any(f[14] >= row['startZ'] + 7 for f in frames)),
                north=max(f[14] for f in frames)-row['startZ'])


def scores(batch):
    d = prior.scores(batch)
    for field in ('reached', 'lost', 'lockedFirst', 'escaped', 'deeper'):
        d[field] = sum(r[field] for r in batch)
        d[field+'Pct'] = round(100*d[field]/len(batch), 6)
    d['avgLockAtGap'] = ref.ratio(sum(r['lockAtGap'] for r in batch), d['reached'])
    d['avgNorth'] = sum(r['north'] for r in batch)/len(batch)
    return {k: round(v, 6) if isinstance(v, float) else v for k, v in d.items()}


def compare(data):
    return ref.compare(data, scores, [('meanTicks', 'ticks'), ('south', 'south'),
                                      ('bestSouth', 'bestSouth'), ('maxGap', 'maxGap'),
                                      ('endReserve', 'endReserve'), ('moveRequests', 'steps'),
                                      ('breakPct', 'breakaway'), ('exitPct', 'exit'),
                                      ('escapedPct', 'escaped'), ('reachedPct', 'reached'),
                                      ('lostPct', 'lost'), ('deeperPct', 'deeper')])


def check(data, panel, spec, arms, kits):
    ref.verify_schedule(data, spec, arms, panel, kits)
    for r in data:
        escape = r['cell'].startswith('escape')
        z = 3689 if r['cell'].endswith('22') else 3753
        accepted = r['result'] == 'logout'
        if (r['result'] not in ('ko', 'exit', 'logout') or r['changes'] or
                r['startZ'] != z or r['south'] != z-r['endZ'] or
                r['exit'] != int(r['endZ'] < 3520) or
                (r['result'] == 'exit') != bool(r['exit'] or r['rivalExit']) or
                r['bestSouth'] < max(0, r['south']) or r['gap'] > r['maxGap'] or
                r['reached'] != int(r['maxGap'] >= 12) or r['lost'] > r['reached'] or
                r['lockedFirst'] != int(r['lockAtGap'] > 0) or r['lockedFirst'] > r['reached'] or
                r['north'] < max(0, -r['south']) or r['deeper'] != int(r['north'] >= 7) or
                r['breakaway'] != int(accepted) or r['breakTicks'] != int(accepted)*r['ticks'] or
                accepted and (not escape or r['gap'] < 12 or r['dead'] or r['lastLock'] or
                              not r['hadLock'] or r['clearLastThree'] != 3) or
                r['escaped'] != int(accepted or r['exit'] and not r['dead']) or
                r['moved'] != int(r['steps'] > 0) or r['steps'] < r['frozenWalks'] or
                r['moveDelay'] < 0 or r['steps'] and (not escape or panel == 'stocked' or not r['trigger'])):
            raise ValueError(('Invalid evasion receipt', panel, r))
    if panel != 'stop':
        for previous, current in zip(data[::2], data[1::2], strict=True):
            if (panel == 'stocked' or previous['cell'].startswith('deathmatch')) and (
                    dict(previous, arm='assistant') != current):
                raise ValueError(('Unexpected control change', previous['seed']))


DELAY = 8


def replay(raw, jobs, *, schedule=panels, arm='assistant'):
    """Only previously accepted windows. Keep both policies running for eight more ticks."""
    trials = []
    for panel, spec, arms, rival, kits in schedule():
        if panel not in ('reversal', 'whipOnly'):
            continue
        games, nets = ref.games(spec, arms, opponent=rival, kits=kits, verify_escape=True)
        source = ref.rows(raw/('assist-'+panel))
        cases = []
        for g, original in zip(games, source, strict=True):
            if original['arm'] == arm and original['outcome'] == 'logout':
                g['assistant']['probeAt'] = original['ticks'] + DELAY
                cases.append((g, original))
        prefix_name = 'delay-' if arm == 'assistant' else 'delay-'+arm+'-'
        path = raw/(prefix_name+panel)
        if not path.exists():
            ref.play_schedule(path, [g for g, _ in cases], nets, jobs)
        for (g, original), delayed in zip(cases, ref.rows(path), strict=True):
            ref.check(delayed, g)
            t = original['ticks']
            a, b = original['assistant'], delayed['assistant']
            # The initial run ends before the response on frame t. Mask
            # expired absolute timers and the response flag on that last frame.
            def prefix(log):
                return ([f[:2]+f[3:10]+[max(-6, j) for j in f[10:12]]+f[12:]
                         for f in log['frames'][:t+1]],
                        [c for c in log['commands'] if c[0] < t])
            if prefix(a) != prefix(b) or [r for r in delayed['rolls'] if r['tick'] < t] != original['rolls']:
                raise ValueError(('Reaction replay diverged', panel, original['seed']))
            end = b['frames'][-1]
            outcome = delayed['outcome']
            if b['logoutAccepted'] != (outcome == 'logout'):
                raise ValueError('Missing replay confirmation')
            trials.append(dict(panel=panel, cell=g['cell'], seed=g['seed'], side=g['side'],
                               kit=g['assistant']['kit'], window=t, ticks=delayed['ticks'], result=outcome,
                               gap=end[9], lock=end[16], hp=end[12],
                               held=int(all(f[9] >= 12 and not f[16] for f in b['frames'][t:])),
                               skull=int(any(f[3] for f in b['frames'])), first=ref.compact(delayed)['first']))
    return trials


def timing(ledger, trials, arm='assistant'):
    windows = [r for r in ledger if r['panel'] in ('reversal', 'whipOnly')
               and r['arm'] == arm and r['result'] == 'logout']
    for old, trial in zip(windows, trials, strict=True):
        if (any(old[k] != trial[k] for k in ('panel', 'cell', 'seed', 'side', 'kit')) or
                old['ticks'] != trial['window'] or trial['first'] or trial['skull'] or
                trial['result'] not in ('logout', 'draw', 'exit', 'ko') or
                not 0 < trial['ticks'] - trial['window'] <= DELAY or
                trial['result'] in ('logout', 'draw') and trial['ticks'] != trial['window'] + DELAY or
                trial['result'] == 'logout' and trial['lock']):
            raise ValueError(('Invalid reaction replay', trial))
    rows = []
    for panel in ('reversal', 'whipOnly'):
        for cell in ('escape22', 'escape30', 'escape'):
            for kit in (*prior.WEAK, 'all'):
                def matches(r):
                    return r['panel'] == panel and r['cell'].startswith(cell) and (kit == 'all' or kit == r['kit'])
                starts = sum(matches(r) and r['arm'] == arm for r in ledger)
                subset = [r for r in trials if matches(r)]
                accepted = sum(r['result'] == 'logout' for r in subset)
                rows.append(dict(panel=panel, cell=cell, kit=kit, starts=starts, windows=len(subset),
                                 accepted=accepted, stillSeparated=sum(r['held'] for r in subset),
                                 rejected=sum(r['result'] == 'draw' for r in subset),
                                 ko=sum(r['result'] == 'ko' for r in subset),
                                 exit=sum(r['result'] == 'exit' for r in subset),
                                 acceptedPct=round(100*accepted/starts, 6),
                                 retainedPct=round(100*accepted/len(subset), 6) if subset else None))
    return rows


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
                                 kits=kits, measure_fn=measure, verify_escape=True)
            check(batch, panel, spec, arms, kits)
            ref.receipts(file, batch)
        batch = ref.receipts(file)
        check(batch, panel, spec, arms, kits)
        groups.append(prior.summary(panel, batch))
        ledger.extend(batch)
    for filename, rows in zip(('scores', 'changes', 'paired'), compare(ledger), strict=True):
        ref.write(BASE/(filename+'.csv'), ref.csv_bytes(rows), create)
    file = BASE/'delay.csv.gz'
    if create:
        ref.receipts(file, replay(raw, jobs))
    trials = ref.receipts(file)
    ref.write(BASE/'timing.csv', ref.csv_bytes(timing(ledger, trials)), create)
    result = dict(safety=50, heldOut=prior.summary('all', ledger), panels=groups,
                  extraTicks=DELAY, replayed=len(trials), accepted=sum(t['result']=='logout' for t in trials))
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
