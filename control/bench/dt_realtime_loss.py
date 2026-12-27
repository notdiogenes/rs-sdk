"""Native loss for the private script-project engine, including 400 ms trials."""
import json

from dt_loss import verify_loss
import dt_terminal
from suite import require


def prepare_game(game, helper, plan):
    helper, env = dt_terminal.prepare_game(game, helper)
    env['RS_BENCH_LOSS_PLAN'] = json.dumps(plan)
    return helper, env


def verify(game, rows, plan):
    deaths = [json.loads(line.split(' ', 1)[1]) for line in (game.directory / 'engine.log').read_text().splitlines()
              if line.startswith('DT_LOSS ')]
    require(len(deaths) == plan['deaths'], 'Wrong number of triggered deaths')
    result = dict(deaths=deaths, clock=dt_terminal.clock(game))
    verify_loss(rows, plan, result)
    life = None
    for i, (death, recovery) in enumerate(zip(deaths, result['recovery']), 1):
        require(death['attempt'] == i and death['stage'] == plan['value'], 'Wrong death checkpoint')
        if plan.get('walking'):
            require(death['walking'], 'Expected loss in motion')
        if plan.get('dialogue'):
            require(death['modal'] > 0, 'Expected loss in dialogue')
        if 'item' in plan:
            require(any(k == plan['item'] and n > 0 for k, n in death['inventory']), 'Missing item at trigger')
        if 'near' in plan:
            x, z, level = death['tile']
            near = plan['near']
            require(level == near['level'] and max(abs(x-near['x']), abs(z-near['z'])) <= near['radius'],
                    'Death outside requested area')
        before, after = recovery['before'], recovery['resumed']
        require(life is None or life == before['life'], 'Unexpected life between interruptions')
        life = after['life']
        if not plan.get('partial'):
            require(not after['inventory'] and not after['equipment'], 'Unexpected retained stock after full loss')
    require(len(game.scripts) == 1, 'Recovery requires the same invocation')
    return result
