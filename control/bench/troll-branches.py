"""Stocked lockstep probe for #229. Delay the original reply, then fight Twig."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
ROOT = BENCH['ROOT']
DELAY = """
const { NODE_PROFILE: profile, LOGIN_SERVER: login, RS_BENCH_TROLL: actor } = process.env;
if (!/^sp[0-9a-f]{9}$/.test(actor ?? '') || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !process.env.RS_BENCH_SIM) throw Error('Expected a disposable lockstep world.');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: Player } = await import(src + '/engine/entity/Player');
const { default: ScriptState } = await import(src + '/engine/script/ScriptState');
const execute = Player.prototype.executeScript;
// Hold the untouched NPC interaction in the engine's suspended-script slot.
// World.processPlayers resumes the original script at its first opcode.
let delayed;
Player.prototype.executeScript = function(state, protect, force) {
    if (!delayed && state.script.name === '[opnpc1,death_ig_commander]' &&
            this.username === actor && state.pc === -1 && World.getTotalPlayers() === 1) {
        if (this.activeScript || this.delayed || this.protect || !protect) throw Error('Busy Denulth interaction');
        delayed = this.activeScript = state;
        state.execution = ScriptState.SUSPENDED;
        this.protect = this.delayed = true;
        this.delayedUntil = World.currentTick + 10;
        console.log('DENULTH_DELAY', JSON.stringify({start: World.currentTick, until: this.delayedUntil}));
        return;
    }
    if (state === delayed) {
        Player.prototype.executeScript = execute;
        console.log('DENULTH_RESUME', JSON.stringify({tick: World.currentTick}));
    }
    return execute.call(this, state, protect, force);
};
"""


class LateDenulth(BENCH['LocalGame']):
    def simulate(self, seed, faults, drop_at):
        super().simulate(seed, faults, drop_at)
        helper = self.directory / 'denulth.ts'
        helper.write_text(DELAY)
        self.prepare_engine(helper, {'RS_BENCH_TROLL': self.account}, {helper.resolve()})


def check_branches(out):
    engine = (out / 'engine.log').read_text()
    delay, = [json.loads(line.split(' ', 1)[1]) for line in engine.splitlines() if line.startswith('DENULTH_DELAY ')]
    resume, = [json.loads(line.split(' ', 1)[1]) for line in engine.splitlines() if line.startswith('DENULTH_RESUME ')]
    if resume['tick'] != delay['until'] or resume['tick'] - delay['start'] != 10:
        raise RuntimeError('Denulth delay not applied to the original interaction')
    events = [json.loads(line.split('] ', 1)[1]) for line in (out / 'task.log').read_text().splitlines()
              if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
    talks = [e for e in events if e['name'] == 'talkToNpc' and e.get('target', {}).get('id') == 1060]
    late, = [e for e in events if e['name'] == 'npc-late-dialogue' and e['id'] == 1060]
    if (len(talks) != 1 or talks[0]['parameters']['npcIndex'] != late['index'] or
            late['outcome'] != 'confirmed' or late['tick'] - late['idleTick'] <= 5 or
            late['tick'] - late['startTick'] < 10):
        raise RuntimeError('No confirmed late Denulth reply on a single dispatch')
    attacks = [e for e in events if e['name'] == 'interactNpc' and e.get('target', {}).get('id') in (1126, 1128)]
    hits = [e for e in events if e['name'] == 'quest-combat-damage' and e['target'] == 'Twig'
            and e['outcome'] == 'verified']
    defeat, = [e for e in events if e['name'] == 'combat-defeat-observed' and e.get('targetId') in (1126, 1128)]
    pickups = [e for e in events if e['name'] == 'pickupItem' and e['parameters']['itemId'] == 3136]
    rescue = [e for e in events if e['name'] == 'quest-journal-read' and e.get('component') == 191
              and 'rescued Godric' in e.get('tail', '')]
    if (not attacks or any(e.get('option') != 'Attack' for e in attacks) or not hits or
            len(pickups) != 1 or not rescue or pickups[0]['outcome'] != 'dispatched' or
            not hits[-1]['tick'] <= defeat['tick'] <= pickups[0]['before']['tick'] or
            defeat['targetIndex'] != hits[0]['index'] or defeat['hp'] != 0 or
            events.index(pickups[0]) > events.index(rescue[0]) or
            not any(e['outcome'] == 'dispatched' and e['parameters']['npcIndex'] == hits[0]['index']
                    for e in attacks)):
        raise RuntimeError('Missing Twig combat, cell key or Godric rescue evidence')
    finish, = [e['state'] for e in events if e['name'] == 'script-finish' and e['outcome'] == 'complete']
    talismans = sum(i['count'] for i in finish['inventory'] if i['id'] == 1458)
    if (talismans != 1 or finish['player']['hp'] < 1 or finish['player']['plane'] != 0
            or finish['questPoints'] != 2 or finish['dialog'] or finish['modal'] != -1):
        raise RuntimeError('Expected one law talisman, two points and closed interfaces at the surface')
    return dict(landing=finish['player'], lawTalismans=talismans,
                denulth=dict(engineDelay=delay, engineResume=resume, dispatches=len(talks), confirmation=late),
                twig=dict(index=defeat['targetIndex'], attackForm=attacks[0]['target']['id'],
                          defeatForm=defeat['targetId'], defeatTick=defeat['tick'],
                          attackTicks=[e['before']['tick'] for e in attacks], damageTicks=[e['tick'] for e in hits],
                          cellKey=3136, pickupTick=pickups[0]['before']['tick'], rescue=rescue[0]['tail']))


def report(out, inputs):
    path = out / 'result.json'
    result = json.loads(path.read_text())
    result.update(inputs=inputs, auditSha256=sha256((out / 'task.log').read_bytes()).hexdigest(),
                  case='Stocked Denulth delay and level 1 Thieving combat alternative')
    try:
        if result['status'] == 'PASS':
            result['branches'] = check_branches(out)
    except Exception as error:
        result.update(status='FAIL', error='Branch verification failed: ' + repr(error))
        raise
    finally:
        path.write_text(json.dumps(result, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--seed', type=int, default=216)
    args = parser.parse_args()
    args.quest, args.timeout = 'troll-stronghold', None
    if args.output.exists():
        parser.error('Use a new private directory')
    # Below level 30 the prison guard must be fought rather than pickpocketed.
    fixture = BENCH['CASES'][args.quest][2]
    fixture['skills']['Thieving'] = 1
    fixture['bank'].extend(BENCH['items'](1101))  # Supply armour here to isolate the two quest branches.
    fixture['position'] = dict(x=2809, z=3441, level=0)
    run = BENCH['run']
    run.__globals__['LocalGame'] = LateDenulth
    inputs = {name: sha256((ROOT / name).read_bytes()).hexdigest() for name in (
        'sdk/actions.ts', 'control/tasks/quests/troll-stronghold.ts', 'control/tasks/quests/quest-combat.ts',
        'control/tasks/quests/toolkit-quest.ts', 'control/tasks/quests/recover-life.ts',
        'control/bench/dt-lockstep.py', 'control/bench/script-project/local_game.py')}
    inputs['engineFixture'] = sha256(DELAY.encode()).hexdigest()
    try:
        run(args)
    finally:
        if (args.output / 'task.log').exists() and (args.output / 'result.json').exists():
            report(args.output, inputs)


if __name__ == '__main__':
    main()
