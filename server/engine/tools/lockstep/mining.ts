// Opt-in observation in the disposable lockstep process only. Never draw extra
// random numbers: record the position of each roll in the real per-tick stream.
import ScriptRunner from '#/engine/script/ScriptRunner.js';
import { ScriptOpcode } from '#/engine/script/ScriptOpcode.js';
import JavaRandom from '#/util/JavaRandom.js';

export function traceMining(account: string, record: (kind: string, data: object) => void) {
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
            record('mining', { roll, index, result: state.intStack[state.isp - 1], rock: loc.type, x: loc.x, z: loc.z });
        };
    }
    return () => { draws = 0; };
}
