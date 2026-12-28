"""Red search for a costly single intervention after the common Rush cue."""

# All start with 4/switch. A reactive phase lasts at least two ticks before
# visible darts, melee protection or an incoming cast can end it early.
POOL = (
    '6/darts/2',             # Brief display followed by the original switch.
    '6/wave/8/weapon',       # Cast on the current weapon until opposing darts.
    '7/whip/6/cast',         # Close, then abandon the whip on a spell.
    '7/weave/19',            # Repeated mixed casting and whip pressure.
    '8/feint/12/prayer',     # Stop feinting once melee protection is visible.
    '8/flames/6',            # Stay on Flames through the first recovery.
    '9/darts/15/weapon',     # Sustained ranged attack unless matched.
    '10/counter/8/cast',     # Late finisher with an early spell response.
    '11/weave/9/prayer',     # Start mixed pressure after the initial exchange.
    '13/whip/16',            # Delayed commitment to melee.
)


def _score(row):
    # Pivot records orient both death flags from the candidate's perspective.
    dead, foe_dead = row['dead']
    if type(dead) is not bool or type(foe_dead) is not bool:
        raise ValueError('Invalid death flags')
    return 0 if dead else 9 if foe_dead else 4


def _signature(row):
    return (row['result'], tuple(row['dead']), row['ticks'], tuple(row['direct']), tuple(row['poison']))


def rank(rows):
    """Rank by matched safety loss in fifths, counting the full start budget.

    Two seats of one seed count as one activated seed. Keep sparse and inert
    opponents in the report, behind those eliciting repeatable interventions.
    """
    fights, seeds, names = {}, set(), set()
    for row in rows:
        name, seed, side, actor = (row[k] for k in ('rival', 'seed', 'side', 'candidate'))
        key = name, seed, side, actor
        if name not in POOL or side not in (0, 1) or actor not in ('rush', 'blue') or key in fights:
            raise ValueError('Unexpected or duplicate Red start')
        fights[key] = row
        seeds.add(seed)
        names.add(name)
    starts = [(seed, side) for seed in sorted(seeds) for side in (0, 1)]
    if not seeds or len(fights) != 2*len(starts)*len(names):
        raise ValueError('Missing matched Red starts')

    scores, signatures = {}, {}
    for name in POOL:
        if name not in names:
            continue
        seen, signature = set(), []
        baseline = challenger = active = costly = helpful = 0
        for seed, side in starts:
            rush, blue = (fights[name, seed, side, a] for a in ('rush', 'blue'))
            a, b = _score(rush), _score(blue)
            choice = blue.get('choice')
            if not isinstance(choice, str) or not choice:
                raise ValueError('Missing Blue choice')
            if choice != 'rush':
                active += 1
                seen.add(seed)
                costly += int(b < a)
                helpful += int(b > a)
            elif a != b:
                raise ValueError('Safety score changed without intervention')
            baseline += a
            challenger += b
            signature.append((_signature(rush), _signature(blue)))
        signatures[name] = tuple(signature)
        scores[name] = dict(starts=len(starts), rush5=baseline, blue5=challenger,
                            objective=baseline-challenger, active=active, activeSeeds=len(seen),
                            costly=costly, helpful=helpful)

    def priority(name):
        stats = scores[name]
        return min(2, stats['activeSeeds']), stats['objective'], stats['costly'], stats['active']

    distinct, aliases = {}, {}
    for name in sorted(scores, key=priority, reverse=True):
        sig = signatures[name]
        if sig in distinct:
            aliases[name] = distinct[sig]
        else:
            distinct[sig] = name
    return dict(order=list(distinct.values()), scores=scores, aliases=aliases)
