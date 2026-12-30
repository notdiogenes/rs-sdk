// Opt-in local candidate. Production Fleet Desk imports neither checkpoint.
import base from '../../../../control/bench/pvp/ice-pursuit-v13-model.json';
import candidate from '../../../../control/bench/pvp/v14/model.json';
import { candidateCombat } from '../../../engine/tools/lockstep/duel-combat';
import { fullCombat, type Backbone, type CombatConfig, type CombatMode } from '../../../engine/tools/lockstep/full-combat';

// Mirror ice_pursuit_v13.policy. Resolve the objective once per encounter.
function resolve(node: unknown, ko: number): unknown {
    const value = (w: number[]) => w[0]! + ko * w[1]!;
    if (Array.isArray(node)) return node.map(v => resolve(v, ko));
    if (!node || typeof node !== 'object') return node;
    if ('$enabled' in node && 'value' in node) return value(node.$enabled as number[]) ? resolve(node.value, ko) : undefined;
    if ('$bool' in node) return !!value(node.$bool as number[]);
    if ('$int' in node) return value(node.$int as number[]);
    if ('$choice' in node) {
        const choices = Object.entries(node.$choice as Record<string, number[]>).filter(([, w]) => value(w));
        if (choices.length !== 1) throw Error('Invalid categorical output');
        return choices[0]![0];
    }
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node)) {
        if (key.startsWith('$')) throw Error('Unknown policy operation');
        const result = resolve(child, ko);
        if (result !== undefined) out[key] = result;
    }
    return out;
}

export function crossKitPolicy(mode: CombatMode) {
    if (base.schema !== 'pvp.ko-only.v1' || candidate.schema !== 'cross-kit-v1') throw Error('Wrong checkpoint');
    return { backbone: resolve(base.policy, +(mode === 'deathmatch')) as Backbone, weights: candidate.weights };
}

export const browserCandidate = candidateCombat(crossKitPolicy);
export function arenaCandidate(config: CombatConfig) {
    return fullCombat({ ...config, ...crossKitPolicy(config.mode) });
}
