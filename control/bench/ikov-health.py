"""One native hit on a disposable server before production post-food checks."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy
import secrets
import shutil

HERE = Path(__file__).resolve().parent
BENCH = runpy.run_path(str(HERE / 'dt-lockstep.py'))
ROOT = BENCH['ROOT']
ENGINE = """
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_IKOV_ACTOR: actor, RS_BENCH_SIM } = process.env;
if (LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(actor ?? '') || !RS_BENCH_SIM || JSON.parse(RS_BENCH_SIM).account !== actor)
    throw Error('Expected a disposable Ikov lockstep case.');
const src = process.cwd() + '/src/engine/';
await import(src + 'World');
const { default: Player } = await import(src + 'entity/Player');
const login = Player.prototype.onLogin;
let hit = false;
Player.prototype.onLogin = function () {
    if (!hit && this.username === actor) {
        if (this.levels[3] !== 99) throw Error('Expected full HP.');
        this.applyDamage(14, 1);
        hit = true;
        console.log('IKOV_FIXTURE_HIT', this.levels[3]);
    }
    return login.call(this);
};
"""


def observe(state):
    player = state['player']
    pack = state['inventory']
    return dict(tick=state['tick'], hp=player['hp'], maxHp=player['maxHp'], inCombat=player['combat']['inCombat'],
                worn={str(i['id']): i['count'] for i in state['equipment']},
                knives=sum(i['count'] for i in pack if i['id'] == 864),
                meals=sum(i['count'] for i in pack if i['id'] in (2309, 2142, 1891, 1893, 1895)),
                journal=state['questJournal']['7378'], points=state['questPoints'],
                modal=state['modalOpen'], dialog=state['dialog']['isOpen'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    out = parser.parse_args().output.resolve()
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    items = BENCH['items']
    config = BENCH['fixture'](2616, 3296, items((864, 27), (995, 215), *([2142] * 3 + [2309] * 12 + [1891] + [2142] * 4)),
                              [], dict(Thieving=42, Ranged=48), {26: 10, 27: 1, 28: -1})
    config['equipment'] = [dict(id=i, count=c, slot=s) for i, c, s in [(86, 1, 2), (864, 69, 3), (89, 1, 10), (78, 5, 13)]]
    paths = ('control/bench/ikov-health.py', 'control/bench/ikov-health.ts', 'control/bench/dt-lockstep.py',
             'control/tasks/quests/temple-of-ikov-supplies.ts', 'control/tasks/quests/quest-combat.ts')
    result = dict(seed=216, quest='temple-of-ikov', gate='simulation', freshGatePasses=0, status='FAIL',
                  checkpoint='warrior-post-food-health', fixture=config, damage=14,
                  inputs={p: sha256((ROOT / p).read_bytes()).hexdigest() for p in paths})
    game = BENCH['LocalGame'](ROOT, ROOT, shutil.which('bun'), out, None, 'sp' + secrets.token_hex(5)[:9])
    game.simulate(216, [], None)
    helper = out / 'ikov-hp.ts'
    helper.write_text(ENGINE)
    game.prepare_engine(helper, {'RS_BENCH_IKOV_ACTOR': game.account}, {helper})
    try:
        with game.started(config) as initial:
            start = result['initial'] = observe(initial)
            assert (start['hp'], start['maxHp'], start['meals'], start['knives']) == (85, 99, 20, 27)
            assert start['journal'] == 'in-progress' and start['worn'] == {'86': 1, '864': 69, '89': 1, '78': 5}
            result['exit'] = game.start_script('control/bench/ikov-health.ts').wait()
            log = out / 'task.log'
            result['auditSha256'] = sha256(log.read_bytes()).hexdigest()
            events = [json.loads(line.split('] ', 1)[1]) for line in log.read_text(errors='replace').splitlines()
                      if line.startswith('[rs-activity-audit] {') and line.endswith('}')]
            result['events'] = [e for e in events if e['name'].startswith('ikov-warrior-kit-') or
                                e['name'] == 'ikov-health-recovery']
            assert result['exit'] == 0 and result['events'][-1]['ready']
            result['finish'] = observe(game.wait_for_state(lambda s: s['player']['hp'] >= 90))
            result['reload'] = observe(game.reload())
            assert (out / 'engine.log').read_text().count('IKOV_FIXTURE_HIT 85') == 1
            for key in ('finish', 'reload'):
                current = result[key]
                assert current['journal'] == start['journal'] and current['points'] == start['points']
                assert current['hp'] >= 90 and current['worn'] == start['worn'] and current['knives'] == 27
                assert 15 <= current['meals'] < 20 and not current['modal'] and not current['dialog']
            result['status'] = 'PASS'
    finally:
        (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
        print(result['status'], result.get('initial'), result.get('finish'), result.get('reload'))


if __name__ == '__main__':
    main()
