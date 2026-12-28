"""Red Open. Fit hybrid decisions against frozen second-round Blue at safety 50."""
import argparse
from collections import Counter
import json
from pathlib import Path

from arena import fleet_match, round_policy
from hybrid import record

MODEL = Path(__file__).with_name('red_open-model.json')
STAGES = {'screen': (94100000, 8), 'validation': (94110000, 40)}
CELLS = [(deep, dm) for dm in (False, True) for deep in (False, True)]
# Each option uses the real hybrid controller, its legal feint, and the same kit.
# Unspecified fields retain Frontier's defaults for this mode and depth.
PLANS = {
    'frontier': {},
    'prayer': dict(toggle=True),
    'close': dict(opening='pressure', signal='weapon', timing='quiet', confirm=False),
    'rush': dict(opening='catch', signal='probe', pressure='rush', confirm=False),
    'advance': dict(opening='kite', signal='either', pressure='advance', timing='repeat', confirm=True),
    'bind': dict(opening='under', bind=42, cover='bait', confirm=False),
    'pursue': dict(opening='pressure', signal='probe', chase=True, timing='window', confirm=True),
    'finish': dict(signal='either', bind=28, cover='whipOpen', confirm=False, risks=['protect', 'dagger']),
}
# Meals and food-exhausted retreat HP per visible foe HP band, high/unknown to low.
TABLES = {
    'base': None,
    'early': [(62, 30), (56, 28), (50, 24), (46, 18), (38, 12)],
    'late': [(40, 22), (34, 18), (30, 16), (26, 12), (22, 8)],
    'commit': [(55, 26), (50, 22), (45, 16), (32, 10), (24, 5)],
}
ARMS = tuple(f'{p}/{t}' for p in PLANS for t in TABLES)
BASE = 'frontier/base'


def cell(deep, deathmatch):
    return ('deathmatch' if deathmatch else 'escape') + ('/30' if deep else '/1')


def actor(deep, deathmatch, name):
    variant, table = name.split('/')
    cfg, food = PLANS[variant], TABLES[table]
    gear, bot = fleet_match('frontier', 50, deep, deathmatch)
    kit = dict(gear[1], deep=deep, deathmatch=deathmatch)
    plan = round_policy(bot['policy'], deathmatch)
    if name == BASE:
        return kit, plan
    route = plan['hybrid']
    route.update({k: cfg[k] for k in ('opening', 'signal', 'pressure', 'timing') if k in cfg})
    if cfg.get('toggle'):
        plan['confirmProtection'] = not plan['confirmProtection']
    elif 'confirm' in cfg:
        plan['confirmProtection'] = cfg['confirm']
    if 'bind' in cfg:
        plan['freeze'] = dict(deathmatch=deathmatch, queue='retry', probe=dict(hp=cfg['bind'], skip=0))
        plan['walkUnder'] = dict(plan['walkUnder'], cover=cfg['cover'])
    if cfg.get('chase'):
        plan['intercept'] = dict(probe='chase', signal=True)
    if 'risks' in cfg:
        plan['interventions'] = list(cfg['risks'])
    if food:
        plan['tickRows'] = [[b, meal, 0 if deathmatch else flee, strength]
                            for (b, _, _, strength), (meal, flee) in zip(plan['tickRows'], food, strict=True)]
    return kit, plan


def policy(deep, deathmatch):
    data = json.loads(MODEL.read_text())
    if data['safety'] != 50 or data['opponent'] != 'blue2':
        raise ValueError('Red Open checkpoint mismatch')
    return actor(deep, deathmatch, data['choices'][cell(deep, deathmatch)])


def schedule(stage, options):
    from blue import policy as blue2
    first, count = STAGES[stage]
    games, nets = [], {}
    for index, (deep, dm) in enumerate(CELLS):
        ctx = cell(deep, dm)
        foe_kit, foe = blue2(deep, dm)
        red, blue = 'open-' + ctx, 'blue2-' + ctx
        nets[blue] = foe.pop('network')
        for name in options[ctx]:
            kit, plan = actor(deep, dm, name)
            net = plan.pop('network')
            if nets.setdefault(red, net) != net or foe_kit != kit:
                raise ValueError('Changed Red network or unequal kits')
            for i in range(count):
                for side in (0, 1):
                    order = slice(None, None, 1-2*side)
                    games.append(dict(seed=first + index*count + i, candidate=name, rival=blue, safety=50,
                                      side=side, gear=[kit, foe_kit][order], agents=[red, blue][order],
                                      mobile=[plan, foe][order]))
    return games, nets


def fit(stage, options, rows):
    first, count = STAGES[stage]
    pending = {(first + n*count + i, arm, side) for n, pair in enumerate(CELLS)
               for arm in options[cell(*pair)] for i in range(count) for side in (0, 1)}
    scores = {ctx: {arm: Counter() for arm in opts} for ctx, opts in options.items()}
    for row in rows:
        seed, arm, side = row['seed'], row['candidate'], row['side']
        key = seed, arm, side
        if key not in pending:
            raise ValueError('Unexpected or duplicate start')
        pending.remove(key)
        ctx = cell(*CELLS[(seed-first)//count])
        if row['rival'] != 'blue2-' + ctx:
            raise ValueError('Wrong opponent or context')
        dead, foe_dead = row['dead']
        dealt, received = row['direct']
        scores[ctx][arm].update(wins=int(foe_dead and not dead), survived=int(not dead),
                                dealt=dealt, received=received, ticks=row['ticks'])
    if pending:
        raise ValueError('Missing training starts')
    return scores


def reward(stats):
    return 5*stats['wins'] + 4*stats['survived']


def finalists(scores):
    def rank(stats):
        return reward(stats), stats['dealt'] - stats['received']
    return {ctx: [BASE] + sorted(ARMS[1:], key=lambda a: rank(table[a]), reverse=True)[:3]
            for ctx, table in scores.items()}


def select(scores):
    # Require strict utility improvement over Frontier, with no fewer wins.
    choices = {}
    for ctx, table in scores.items():
        eligible = [BASE] + [a for a, s in table.items()
                             if s['wins'] >= table[BASE]['wins'] and reward(s) > reward(table[BASE])]
        choices[ctx] = max(eligible, key=lambda a: (reward(table[a]), table[a]['wins']))
    return choices


def train(out, jobs):
    from field_rl import episodes
    out.mkdir(mode=0o700, parents=True, exist_ok=True)
    model = dict(opponent='blue2', safety=50, stages=STAGES, scores={})
    options = {cell(*pair): ARMS for pair in CELLS}
    for stage in STAGES:
        games, networks = schedule(stage, options)
        path = out / f'red_open-{stage}.jsonl'
        print(stage, len(games), flush=True)
        with path.open('x') as stream:
            for game, row in episodes(out, games, jobs, size=len(games), networks=networks):
                stream.write(json.dumps(record(game, row), separators=(',', ':')) + '\n')
        with path.open() as stream:
            scores = fit(stage, options, map(json.loads, stream))
        model['scores'][stage] = scores
        if stage == 'screen':
            options = finalists(scores)
            print('Finalists', options, flush=True)
        else:
            model['choices'] = select(scores)
    MODEL.write_text(json.dumps(model, indent=2) + '\n')
    print('Selected', model['choices'], flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, default=3, choices=range(1, 9))
    args = parser.parse_args()
    train(args.out.resolve(), args.jobs)
