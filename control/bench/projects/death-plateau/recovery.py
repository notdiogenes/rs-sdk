"""Observe engine-only faults and interruption after the irreversible grant."""
import json
from pathlib import Path
import dt_campaign as dt
from suite import require

HERE = Path(__file__).resolve().parent


def proof(game, fault):
    entries = [json.loads(line.split(' ', 1)[1]) for line in (game.directory / 'engine.log').read_text().splitlines()
               if line.startswith('PLATEAU_FAULT ')]
    require(len(entries) == 2 and all(e['fault'] == fault and e['path'] == 8 and e['map'] == e['combination'] == 1
                                    for e in entries), 'Missing fault or changed documents')
    first, retry = entries
    require(retry['accepted'] is True and retry['tick'] > first['tick'], 'Native handler did not accept the retry')
    if fault == 'denulth-delay':
        require((first['phase'], retry['phase']) == ('held', 'released') and retry['tick'] == first['tick'] + 3
                and all(e['npc'] == 1060 and e['modal'] > 0 and e['choices'] == 0 and e['stage'] == 70 for e in entries),
                'Outstanding or changed Denulth interaction')
    else:
        require((first['phase'], retry['phase']) == ('injected', 'retry') and first['slot'] == retry['slot']
                and first['accepted'] == (fault == 'stone-miss') and
                all(e['stage'] == 60 and e['tile'] == [2893, 3562, 0] and e['stone'] == 1 and
                    e['target'] == [2894, 3562, 3676] and e['item'] == 3110 for e in entries),
                'Expected the original blue stone to survive the first request')
    return entries


def restart(game, initial, script, journal, reward):
    env = {'RS_DT_STOP': 'report'}
    first = game.start_script(script, env=env, preload=[HERE / 'reward-stop.mjs'], log='interrupted.log')
    require(first.wait() == 86, 'Controller did not stop at the irreversible handoff')
    cut, = [e for e in dt.events(game, 'interrupted.log') if e['name'] == 'plateau-handoff' and e['step'] == 'report']
    require(cut['journal'] == 'complete' and cut['points'] == 1 and cut['modal'] == 297
            and dt.counts(cut['inventory'])[reward] == 1, 'Reward did not precede interruption')
    fresh = game.state()
    require(dt.counts(fresh['inventory'])[reward] == 1 and fresh['questJournal'][str(journal)] == 'complete',
            'Completed state unavailable at restart')
    after, rows = dt.finish(game, script, initial, journal, 1, {reward: 1, 3104: 0, 3102: 0})
    require(not any(e['name'] == 'talkToNpc' for e in rows) and
            (game.directory / 'task.log').read_text().count('"stage":"quest-already-complete"') == 1,
            'Replayed handover after restart')
    require(dt.counts(fresh['inventory']) == dt.counts(after['inventory']) and
            [s['experience'] for s in fresh['skills']] == [s['experience'] for s in after['skills']],
            'Reward or experience duplicated')
    return after, rows, cut
