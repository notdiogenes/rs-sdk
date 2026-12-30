"""Reproduce the Fleet Desk Wilderness benchmark against frozen Reversal."""
import argparse
import gzip
from pathlib import Path

import efficiency_referee as prior
from efficiency_referee import f, common, bt, summary, estimates

BASE = f.BASE.parent/'wilderness'
PILOT = bt.blocks(2145400000, 1)
DIAGNOSTIC = bt.blocks(2145500000, 32)
TEST = bt.blocks(2145600000, 32)
FOLLOW = bt.blocks(2145700000, 16, ("escape30", "escape22"))
ARMS = ('support', 'model', 'fleet')


def schedule(c, s, n, follow=False):
    learned = f.test_arms()['learned']
    games, nets = f.schedule(c, s, n, dict.fromkeys(ARMS, learned), True)
    if follow:
        games = [g for g in games if g['rival'] in ('low','bare')]
    for g in games:
        opts = g['mixed']
        if follow:
            opts['verifyEscape'] = True
        if g['candidate'] == 'fleet':
            opts['fleet'] = f.SUPPORT[c[:-2]]
        elif g['candidate'] == 'model':
            opts['session'] = dict(escapeModel=f.SUPPORT[c[:-2]])
    return games, nets


def run(folder, spec, jobs):
    rows = []
    follow = spec == FOLLOW
    panel = 'logout' if follow else 'wilderness'
    for cell in spec:
        raw = bt.batch(folder, panel, [cell], lambda *args: schedule(*args, follow), jobs)
        for r in f.records(*raw, panel):
            for key in ('confirmed','blocked','unconfirmed','expired','lost','otherStop','delayed','rescue','stopped'):
                r.setdefault(key, 0)
            rows.append(r)
        print(cell, len(rows), flush=True)
    return rows


def show(rows):
    for arm in ARMS:
        rr = [r for r in rows if r['arm']==arm]
        print(arm, {k: sum(r[k] for r in rr) for k in
                     ('win','dead','confirmed','blocked','unconfirmed','rescue','stopped','expired','lost','otherStop','skull','attack','cast','beforeHit')},
              'no contact', sum(r['contact']<0 for r in rr), flush=True)


def audit(extra=()):
    import full_report
    session = prior.prior
    full_report.verify([session.TRACE,session.DUELS,session.REPLAY,*(s for _,s,_ in session.designs()),
                        *(s for _,s,_ in prior.designs()),PILOT,DIAGNOSTIC,TEST,FOLLOW,*extra])


def verify(rows, spec):
    follow = spec == FOLLOW
    panel = 'logout' if follow else 'wilderness'
    starts = iter(rows)
    for cell, first, n in spec:
        games, _ = schedule(cell, first, n, follow)
        for g in games:
            r = next(starts)
            actual = tuple(r[k] for k in ('panel','cell','seed','side','arm','rival'))
            expected = (panel,cell,g['seed'],g['side'],g['candidate'],g['rival'])
            if (g['safety'] != 50 or actual != expected or 'attacker' in g['mixed']
                    or r['result'] not in ('ko', 'exit', 'logout' if follow else 'draw')
                    or r['skull'] or r['unconfirmed'] or r['targetErrors']
                    or 0 <= r['firstRoll'] <= r['firstIncoming']
                    or 0 <= r['firstOffense'] < r['contact']
                    or (r['contact'] < 0 and r['firstOffense'] >= 0)
                    or (r['arm']=='fleet' and r['firstOffense']>=0 and not r['confirmed'])
                    or (r['rescue'] and (cell.startswith('deathmatch') or r['firstOffense']>=0))
                    or r['attacks'] != r['melee']+r['magic']+r['ranged']
                    or r['orders'] != sum(r[k] for k in ('attack','cast','pray','equip','walk','rapid','eat','charge','special'))
                    or r['utility'] != 5*r['win']+4*int(cell.startswith('escape') and not r['dead'])):
                raise ValueError(('Invalid fight', expected, r))
    if next(starts, None) is not None:
        raise ValueError('Extra records')


def collect(raw, jobs):
    BASE.mkdir(exist_ok=True)
    for panel, spec in [('starts', TEST), ('logout', FOLLOW)]:
        rows = run(raw/panel, spec, jobs)
        show(rows)
        verify(rows, spec)
        (BASE/(panel+'.csv.gz')).write_bytes(gzip.compress(common.csv_bytes(rows),mtime=0))

def score(rows):
    ticks = sum(r['ticks'] for r in rows)
    counts = ('rapid','rapidTicks','delayed','rescue','stopped','charge','confirmed','expired',
              'lost','otherStop','blocked','unconfirmed')
    return dict(**summary(rows), **{k:sum(r[k] for r in rows) for k in counts},
                logout=sum(r['result']=='logout' for r in rows),
                rollsPerSecond=round(sum(r['attacks'] for r in rows)/(.4*ticks),5),
                stockMargin=round(sum(r['stock']-r['rivalStock'] for r in rows)/len(rows),4))


def report(write=False):
    scores, paired = [], []
    for filename, spec in [('starts', TEST), ('logout', FOLLOW)]:
        rows = common.read(BASE,filename+'.csv.gz')
        verify(rows, spec)
        for mode in ('all', *prior.MODES):
            for level in ('all','22','30'):
                scope = [r for r in rows if (mode=='all' or r['cell'][:-2]==mode)
                         and (level=='all' or r['cell'][-2:]==level)]
                if not scope:
                    continue
                for kit in ('all', *sorted({r['rival'] for r in scope})):
                    sample = [r for r in scope if kit=='all' or r['rival']==kit]
                    key = dict(panel=filename,mode=mode,level=level,kit=kit)
                    for arm in ARMS:
                        scores.append(dict(**key,arm=arm,**score([r for r in sample if r['arm']==arm])))
                    for reference in ('support','model'):
                        paired.extend(dict(**key,**d) for d in estimates(sample,'fleet',reference))
    for filename, rows in [('metrics',scores),('paired',paired)]:
        path = BASE/(filename+'.csv')
        data = common.csv_bytes(rows)
        if write:
            path.write_bytes(data)
        elif data != path.read_bytes():
            raise ValueError('Stale table '+filename)
    print(len(scores), 'scorecards and', len(paired), 'paired estimates verified')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw', type=Path, help='New directory for local simulations')
    parser.add_argument('--jobs', type=int, default=1)
    parser.add_argument('--write', action='store_true', help='Rebuild summaries from the ledgers')
    args = parser.parse_args()
    audit()
    if args.raw:
        args.raw.mkdir(parents=True,exist_ok=False)
        collect(args.raw,args.jobs)
    report(args.write or bool(args.raw))
