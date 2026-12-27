"""Inject native deaths during a disposable quest run. Inspect the same controller after respawn."""
from argparse import Namespace
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent


def verify_loss(events, plan, result):
    def compact(state):
        return {k: v for k, v in state.items() if k != 'skills'}

    recovery = result['recovery'] = []
    before = None
    preflight = 0
    for event in events:
        name = event['name']
        if name == 'quest-interrupted':
            if before or event['reason'] != 'death':
                raise RuntimeError('Unexpected controller interruption')
            before = compact(event['before'])
        elif name == 'quest-resumed':
            state = compact(event['state'])
            if (not before or state['dead'] or state['life'] == before['life'] or state['hp'] < 1
                    or state['tick'] <= before['tick'] or state['points'] != before['points']):
                raise RuntimeError('Invalid life or points on resume')
            recovery.append(dict(before=before, resumed=state))
            before = None
        elif name == 'quest-journal-preflight':
            preflight += 1
        elif before and event['kind'] == 'action' and name != 'closeModal' and (
                event.get('before') or {}).get('tick', 0) > before['tick']:
            raise RuntimeError('Action during interruption: ' + name)
    if before or len(recovery) != plan['deaths'] or preflight != 1 + plan['deaths']:
        raise RuntimeError('Missing death, recovery or fresh journal preflight')


def run_loss(quest, config, plan, output, seed=216):
    bench = runpy.run_path(str(HERE / 'dt-lockstep.py'))
    helper = HERE / 'dt-loss.mjs'
    out = Path(output).resolve()
    if out.exists():
        raise ValueError('Use a fresh private directory')

    class LossGame(bench['LocalGame']):
        def simulate(self, seed, faults, drop_at):
            super().simulate(seed, faults, drop_at)
            self.prepare_engine(helper, {'RS_BENCH_LOSS_ACTOR': self.account,
                                         'RS_BENCH_LOSS_PLAN': json.dumps(plan)}, {helper.resolve()})

    journal, points, _ = bench['CASES'][quest]
    bench['CASES'][quest] = journal, points, config
    args = Namespace(quest=quest, output=out, seed=seed, timeout=None)
    try:
        bench['run'](args, engine=LossGame, initial_journal=plan.get('initial', 'in-progress'))
    finally:
        if (out / 'result.json').exists():
            review(out, plan)
    return json.loads((out / 'result.json').read_text())


def review(out, plan):
    path = out / 'result.json'
    result = json.loads(path.read_text())
    result['plan'] = plan
    try:
        log = out / 'task.log'
        result['deaths'] = [json.loads(line.split(' ', 1)[1])
                            for line in (out / 'engine.log').read_text().splitlines() if line.startswith('DT_LOSS ')]
        if not log.exists():
            return
        result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
        events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                  if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
        result['phases'] = [e['name'] for e in events if e['kind'] == 'phase']
        if result['status'] == 'PASS':
            if len(result['deaths']) != plan['deaths']:
                raise RuntimeError('Expected death trigger did not fire')
            verify_loss(events, plan, result)
    except Exception as error:
        result.update(status='FAIL', error=str(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')
