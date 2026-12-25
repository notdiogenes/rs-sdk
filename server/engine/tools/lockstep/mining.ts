// Opt-in observation in the disposable lockstep process only. Never draw extra
// random numbers: record the position of each roll in the real per-tick stream.
import ScriptRunner from '#/engine/script/ScriptRunner.js';
import { ScriptOpcode } from '#/engine/script/ScriptOpcode.js';
import World from '#/engine/World.js';
import { miningResources } from './resources.js';
import JavaRandom from '#/util/JavaRandom.js';

type Recorder = (kind: string, data: object) => void;
type Probe = { misses?: number; sapphire?: boolean; exhaust?: number[][] };

// Optional named fixtures are separate from unmodified seeded observations.
// Intervene at the first selected swing. Use the real empty-rock interaction
// and lifecycle so the caller still has to observe the loss and recover.
function depleteOnSwing(account: string, groups: number[][], record: Recorder) {
    let rocks: ReturnType<typeof miningResources> | undefined;
    const handle = ScriptRunner.HANDLERS[ScriptOpcode.LOC_PARAM];
    ScriptRunner.HANDLERS[ScriptOpcode.LOC_PARAM] = state => {
        const loc = state._activeLoc;
        if (loc && groups.length && state._activePlayer?.username === account && state.script.name.includes('mining_firstswing')) {
            const rock = loc.type;
            const i = groups.findIndex(ids => ids.includes(rock));
            if (i >= 0) {
                rocks ??= miningResources();
                const spec = rocks.get(rock);
                if (!spec) throw new Error('No depletion rule for the selected rock');
                groups.splice(i, 1);
                World.changeLoc(loc, spec.next, loc.shape, loc.angle, World.scaleByPlayerCount(spec.respawn));
                record('competition-roll', { forced: true, target: true, depleted: loc.type === spec.next, rock, x: loc.x, z: loc.z });
            }
        }
        handle(state);
    };
}

export function traceMining(account: string, record: Recorder, probe?: Probe) {
    if (probe?.exhaust) depleteOnSwing(account, [...probe.exhaust], record);
    let misses = probe?.misses ?? 0;
    let forceSapphire = probe?.sapphire;
    let draws = 0;
    const next = JavaRandom.nextDouble.bind(JavaRandom);
    JavaRandom.nextDouble = () => {
        draws++;
        return next();
    };
    for (const op of [ScriptOpcode.RANDOM, ScriptOpcode.STAT_RANDOM]) {
        const handle = ScriptRunner.HANDLERS[op];
        ScriptRunner.HANDLERS[op] = state => {
            const loc = state._activeLoc;
            const name = state.script.name;
            if (!loc || state._activePlayer?.username !== account ||
                !/get_ore_(normal|fast)|mining_gem_table/.test(name)) return handle(state);
            const roll = op === ScriptOpcode.STAT_RANDOM ? 'ore' : name.includes('gem_table') ? 'gem' : 'bonus';
            const index = draws;
            handle(state);
            if (roll === 'ore' && misses > 0) {
                misses--;
                record('mining-probe', { roll, original: state.intStack[state.isp - 1], value: 0 });
                state.intStack[state.isp - 1] = 0;
            }
            if (forceSapphire && (roll === 'bonus' || roll === 'gem')) {
                // Enter the bonus branch once and select an uncut sapphire from
                // mining_gem_table. The game grants the item and continues mining.
                const value = roll === 'bonus' ? 1 : 26;
                record('mining-probe', { roll, original: state.intStack[state.isp - 1], value });
                state.intStack[state.isp - 1] = value;
                if (roll === 'gem') forceSapphire = false;
            }
            record('mining', { roll, index, result: state.intStack[state.isp - 1], rock: loc.type, x: loc.x, z: loc.z });
        };
    }
    return () => { draws = 0; };
}
