"""Paired local qualification for the Fleet Desk depleted-loadout response."""
import argparse
import json
from pathlib import Path

import assistant_referee as ref

BASE = ref.HERE / 'survival'
PREVIOUS = json.loads((ref.BASE / 'policies.json').read_text())
WEAK = ('depleted', 'dry', 'skilling', 'unarmed')
ARMED = tuple(k for k in ref.KITS if k not in WEAK)
blocks = ref.old.bt.blocks
PILOTS = [blocks(2100000000, 2), blocks(2100100000, 8)]
FIT = blocks(2100200000, 10)
TEST = blocks(2103000000, 64)
WHIP = blocks(2103100000, 48)
CONTROL = blocks(2103200000, 8)
STOP = blocks(2103300000, 4)


def selected():
    response = dict(ref.DEFAULT, overhead='close', eat=64, withdraw=3)
    return dict(PREVIOUS, escape=dict(PREVIOUS['escape'], rescue=dict(other=response, depleted=response)))


def development():
    "Historical trial receipts only. The browser ships just the selected plan."
    def escape(start, n):
        return [b for b in blocks(start, n) if b[0].startswith('escape')]

    base = ('previous', 'close', 'anchor', 'steel', 'guard', 'read', 'ice')
    search = dict(deathmatch=base, escape=base+('everyTwo', 'everyThree', 'conserve', 'patient'))
    pair = dict.fromkeys(ref.MODES, ('previous', 'assistant'))
    fixes = dict(escape=('track', 'thaw', 'fast'))
    turns = dict(escape=('thaw', 'unstack', 'bend', 'turn', 'patient', 'pair'))
    yield 'search', FIT, search, WEAK
    yield 'reversal', blocks(2101000000, 64), pair, WEAK
    yield 'whipOnly', blocks(2101100000, 32), pair, WEAK
    yield 'stocked', blocks(2101200000, 8), pair, ARMED
    yield 'stop', blocks(2101300000, 4), dict.fromkeys(ref.MODES, ('assistant',)), WEAK
    yield 'fixwhipOnly', escape(2102000000, 10), fixes, WEAK
    yield 'fixreversal', escape(2102010000, 10), fixes, WEAK
    yield 'routereversal', escape(2102100000, 12), turns, WEAK
    yield 'routewhipOnly', escape(2102110000, 12), turns, WEAK
    yield 'bind', escape(2102300000, 12), dict(escape=('track', 'release', 'paced', 'rapid', 'slow')), WEAK


def trial_scores(training):
    board = []
    for panel, spec, arms, kits in development():
        batch = [r for r in training if r['panel'] == panel]
        ref.verify_schedule(batch, spec, arms, panel, kits)
        for mode, names in arms.items():
            for cell in (mode, mode+'22', mode+'30'):
                for arm in names:
                    group = [r for r in batch if r['arm'] == arm and r['cell'].startswith(cell)]
                    board.append(dict(trial=panel, cell=cell, arm=arm, **scores(group)))
    if len(training) != sum(row['starts'] for row in board if row['cell'] in ref.MODES):
        raise ValueError('Unexpected development rows')
    return board


def measure(raw, panel):
    r = ref.measure(raw, panel)
    frames = raw['assistant']['frames']
    moves = [t for t, cmd in raw['assistant']['commands'] if 'walk' in cmd]
    hit = next((i for i, f in enumerate(frames) if f[0]), None)
    if moves and (hit is None or moves[0] < hit):
        raise ValueError('Movement before hit')
    start = frames[0][14]
    return dict(r, startZ=start, endZ=frames[-1][14],
                bestSouth=start-min(f[14] for f in frames), south=start-frames[-1][14],
                maxGap=max(f[9] for f in frames), gap=frames[-1][9],
                moved=int(bool(moves)), moveDelay=moves[0]-hit if moves else 0,
                gapTicks=sum(f[9] >= 6 for f in frames[:-1]),
                breakaway=int(r['result']=='draw' and frames[-1][9]>=12),
                breakTicks=r['ticks'] if r['result']=='draw' else 0,
                alive30=int(r['ticks']>30 or (r['ticks']==30 and not r['dead'])),
                frozenWalks=sum(frames[t][10]>=0 for t in moves))


def run(raw, jobs, panel, spec, arms, opponent, kits=WEAK):
    folder = raw/('assist-'+panel)
    interrupt = panel == 'stop'
    if not folder.exists():
        ref.play(folder, spec, arms, jobs, interrupt, opponent, kits)
    data = ref.evidence(panel, spec, arms, opponent, interrupt, raw, kits=kits, measure_fn=measure)
    ref.verify_schedule(data, spec, arms, panel, kits)
    return data


def scores(batch):
    d = ref.scores(batch)
    n = len(batch)

    def total(key):
        return sum(r[key] for r in batch)

    def average(key):
        return total(key)/n

    # The historical timeout arm is unresolved. Count only observed live outcomes.
    if d['timeout']:
        d['survivalPct'] = ref.pct(n-d['deaths']-d['timeout'], n)
        d['score'] = sum(r['win']+.8*(r['cell'].startswith('escape') and not r['dead']
                                       and r['result']!='timeout') for r in batch)/n
    d.update(movers=total('moved'), movePct=ref.pct(total('moved'), n),
             firstMoveTicks=ref.ratio(total('moveDelay'), total('moved')),
             moveRequests=average('steps'), frozenWalks=total('frozenWalks'),
             south=average('south'), bestSouth=average('bestSouth'), maxGap=average('maxGap'),
             endGap=average('gap'), ticksAtSix=average('gapTicks'), breaks=total('breakaway'),
             breakPct=ref.pct(total('breakaway'), n), exitPct=ref.pct(total('exit'), n),
             ticksToBreak=ref.ratio(total('breakTicks'), total('breakaway')),
             hpAtBreak=ref.ratio(sum(r['hp']*r['breakaway'] for r in batch), total('breakaway')),
             seconds=average('ticks')*.4, inPlayAt30=total('alive30'),
             winOrExitPct=ref.pct(sum(r['win'] or (r['exit'] and not r['dead']) for r in batch), n))
    return {k: round(v, 6) if isinstance(v, float) else v for k, v in d.items()}


def compare(data):
    return ref.compare(data, scores, [('meanTicks', 'ticks'), ('south', 'south'),
                                     ('bestSouth', 'bestSouth'), ('maxGap', 'maxGap'),
                                     ('endReserve', 'endReserve'), ('moveRequests', 'steps'),
                                     ('breakPct', 'breakaway'), ('exitPct', 'exit')])


def panels(models):
    arms = {m: dict(previous=PREVIOUS[m], assistant=models[m]) for m in ref.MODES}
    yield 'reversal', TEST, arms, 'reversal', WEAK
    yield 'whipOnly', WHIP, arms, 'whipOnly', WEAK
    yield 'stocked', CONTROL, arms, 'reversal', ARMED
    yield 'stop', STOP, {m: dict(assistant=models[m]) for m in ref.MODES}, 'reversal', WEAK


def check(data, panel, spec, arms, kits):
    ref.verify_schedule(data, spec, arms, panel, kits)
    for r in data:
        cell = r['cell']
        escape = cell[:-2] == 'escape'
        opening = 3689 if cell.endswith('22') else 3753
        if (r['result'] not in ('ko', 'draw', 'exit') or r['changes'] or
                r['startZ'] != opening or r['south'] != opening-r['endZ'] or
                r['exit'] != int(r['endZ'] < 3520) or
                (r['result'] == 'exit') != bool(r['exit'] or r['rivalExit']) or
                r['bestSouth'] < max(0, r['south']) or r['gap'] > r['maxGap'] or
                r['breakaway'] != int(r['result'] == 'draw') or
                r['breakaway'] and (not escape or r['gap'] < 12 or r['dead']) or
                r['breakTicks'] != r['ticks']*r['breakaway'] or
                r['moved'] != int(r['steps'] > 0) or r['steps'] < r['frozenWalks'] or
                r['moveDelay'] < 0 or r['steps'] and (not escape or r['arm'] == 'previous' or not r['trigger'])):
            raise ValueError(('Invalid disengagement receipt', panel, r))


def summary(panel, data):
    return dict(panel=panel, starts=len(data), seeds=len({r['seed'] for r in data}),
                ticks=sum(r['ticks'] for r in data),
                **{k: sum(r[k] for r in data) for k in (
                    'first', 'firstSwing', 'skull', 'post', 'stops', 'interrupted', 'changes',
                    'outBarrage', 'steps', 'moved', 'breakaway', 'exit', 'rivalExit')},
                timeouts=sum(r['result']=='timeout' for r in data))


def verify(raw=None, jobs=3):
    ref.audit([*PILOTS, *(spec for _, spec, _, _ in development()), TEST, WHIP, CONTROL, STOP])
    create = raw is not None
    training = ref.receipts(BASE/'development.csv.gz')
    board = trial_scores(training)
    models = selected()
    ref.write(BASE/'policies.json', (json.dumps(models, indent=2)+'\n').encode(), create)
    ref.write(BASE/'selection.csv', ref.csv_bytes(board), create)
    ledger = []
    groups = []
    for panel, spec, arms, opponent, kits in panels(models):
        file = BASE/(panel+'.csv.gz')
        if create:
            ref.receipts(file, run(raw, jobs, panel, spec, arms, opponent, kits))
        batch = ref.receipts(file)
        check(batch, panel, spec, arms, kits)
        if panel != 'stop':
            for previous, current in zip(batch[::2], batch[1::2], strict=True):
                if (panel == 'stocked' or previous['cell'].startswith('deathmatch')) and (
                        dict(previous, arm='assistant') != current):
                    raise ValueError(('Unexpected control change', previous['seed']))
        groups.append(summary(panel, batch))
        ledger.extend(batch)
    for filename, rows in zip(('scores', 'changes', 'paired'), compare(ledger), strict=True):
        ref.write(BASE/(filename+'.csv'), ref.csv_bytes(rows), create)
    result = dict(safety=50, development=summary('all', training),
                  heldOut=summary('all', ledger), panels=groups)
    ref.write(BASE/'qualification.json', (json.dumps(result, indent=2)+'\n').encode(), create)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['run', 'verify'])
    parser.add_argument('--raw', type=Path)
    parser.add_argument('--jobs', type=int, default=3)
    args = parser.parse_args()
    if (args.command == 'run') != bool(args.raw) or args.jobs < 1:
        parser.error('Supply --raw only with run, and a positive worker count.')
    if args.raw and any((args.raw/('assist-'+name)).exists() for name, *_ in panels(selected())):
        parser.error('Use a fresh directory for new lockstep runs.')
    print(json.dumps(verify(args.raw, args.jobs), indent=2))
