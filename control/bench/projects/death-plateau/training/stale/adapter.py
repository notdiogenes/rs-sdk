"""A real planner deadline, two fresh state ticks and the first recovered catch."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
import training.adapter as trainer
import dt_campaign as dt
import dt_terminal
from suite import require

seed_config = trainer.seed_config
verify_reload = trainer.verify_reload


def prepare_game(game, case):
    require(not game.simulation, 'The planner deadline needs a native 400 ms engine')
    return dt_terminal.prepare_game(game, HERE / 'engine.mjs')


def recovery(rows):
    def events(name):
        return [(i, e) for i, e in enumerate(rows) if e['name'] == name]

    (lost_i, lost), = events('plateau-net-omitted')
    (held_i, held), = events('plateau-net-timeout')
    (cut_i, cut), = events('quest-interrupted')
    (first_i, first), (second_i, second) = events('plateau-net-fresh')
    (resume_i, resume), = events('quest-resumed')
    (catch_i, catch), = events('plateau-net-catch')
    require(lost_i < held_i < cut_i < first_i < second_i < resume_i < catch_i, 'Unexpected fault or recovery order')
    require(not held['success'] and held['reason'] == 'route_search_unavailable' and held['elapsedMs'] > 10000
            and held['ageMs'] > 10000 and held['held'] > 0 and held['tick'] == lost['tick'],
            'Unconfirmed timeout or stale game state')
    require(cut['reason'] == resume['reason'] == 'stale'
            and first['tick'] < second['tick'] == resume['state']['tick']
            and first['life'] == second['life'] == resume['state']['life'] == cut['before']['life']
            and max(first['ageMs'], second['ageMs']) <= 10000 and min(first['hp'], second['hp']) > 0,
            'Expected two distinct fresh living ticks before resuming')
    journal_i, journal = next((i, e) for i, e in events('quest-journal-available') if i > resume_i)
    require(journal['component'] == 8438 and journal['status'] == 'in-progress', 'Missing journal preflight')
    nets = [(i, e) for i, e in events('interactNpc') if e.get('option') == 'Net' and e['target']['id'] == 322]
    failed_i, failed = nets[0]
    sent_i, sent = next((i, e) for i, e in nets if e['outcome'] == 'dispatched')
    require(lost_i < failed_i < cut_i and failed['outcome'] == 'failed'
            and failed['reason'] == held['reason'] and journal_i < sent_i < catch_i,
            'Missing original route failure or recovered Net dispatch')
    require(not any(e['kind'] == 'action' and e.get('outcome') == 'dispatched'
                    for e in rows[lost_i:journal_i]), 'Dispatched while stale or before checking the journal')
    gain, = [e for e in rows[sent_i:catch_i] if e['name'].startswith('fishing-')
             and e.get('xpGained', 0) > 0 and e.get('catches', 0) > 0]
    require(gain['spot']['id'] == 322 and gain['option'] == 'Net', 'Unexpected recovered catch')
    return dict(lost=lost, timeout=held, interrupted=cut, failed=failed, first=first, second=second,
                resumed=resume, journal=journal, dispatch=sent, gain=gain, catch=catch)


def exercise(game, case, initial):
    dt.check_entry(game, seed_config(case), initial, 8438, 'in-progress', 0)
    task = game.start_script(trainer.SCRIPT, env={'RS_DT_STOP': 'supplies'}, preload=[HERE / 'boundary.mjs'])
    require(task.wait() == 86, 'Missing recovered Net boundary')
    proof = recovery(dt.events(game))
    live = game.state()
    first, now = [trainer.skills(s)['Fishing'] for s in (initial, live)]
    mark = proof['catch']
    bag = dt.counts(mark['inventory'])
    require(first[0] == 19 and first[1] < now[1] == mark['xp'], 'Expected Fishing XP gain from level 19')
    require(bag == dt.counts(live['inventory']) and bag[305] == 1 and (bag[353] or bag[341] or bag[363]),
            'Missing net or Catherby catch at the boundary')
    return dict(outcome='pass', checks=dict(recovery=proof, clock=dt_terminal.clock(game)), faults={'R02': proof},
                handoffs=[dict(step='trainer', tick=mark['tick'], evidence=mark)],
                plannedStops={'1': dict(step='trainer', exit=86, tick=mark['tick'])})
