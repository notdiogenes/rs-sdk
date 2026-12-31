import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';
import model from '../../../../control/bench/pvp/guided/model.json';
import { strideStablePolicy } from './stride-stable-candidate';

export function guidedPolicy(mode: CombatMode, safety = 50) {
    const { patience, exit } = model.guidance;
    if (model.version !== '15.1' || !model.guidance.recovery || ![1, 3, 5].includes(patience) || ![1, 2].includes(exit)) throw Error('Invalid guided policy');
    return { ...strideStablePolicy(mode, safety), guided: model.guidance };
}

export const guidedBrowser = candidateCombat(guidedPolicy);
export function guidedArena(config: CombatConfig) {
    return fullCombat({ ...config, ...guidedPolicy(config.mode, config.safety) });
}

export function loadoutPolicy(mode: CombatMode, safety = 50) {
    return { ...guidedPolicy(mode, safety), loadout: true };
}

export const loadoutBrowser = candidateCombat(loadoutPolicy);
export function loadoutArena(config: CombatConfig) {
    return fullCombat({ ...config, ...loadoutPolicy(config.mode, config.safety) });
}

export function switchPolicy(mode: CombatMode, safety = 50) {
    return { ...loadoutPolicy(mode, safety), switches: true };
}

export const switchBrowser = candidateCombat(switchPolicy);
export function switchArena(config: CombatConfig) {
    return fullCombat({ ...config, ...switchPolicy(config.mode, config.safety) });
}
