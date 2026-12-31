import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';
import { supplies, dagger } from './combat-loadout.js';
import { items } from './combat-items.js';
import { weaponStyle } from './combat-read.js';
import { equipment } from './equipment-data.js';

// Fixed ABI shared with v16_train.py. A bitmask limits the distribution to
// executable styles. No teacher action, seed, server timer or opponent pack
// enters the logits. Exploration has a private stream per encounter.
export const styles = ['melee', 'ranged', 'hold', 'spell', 'special'] as const;
export const width = 28;
export type Sample = { x: number[]; mask: number; action: number; weapon: number; component?: number };
export type Strategy = {
    weights?: number[];
    random?: number;
    record?: (sample: Sample) => void;
};

export function tacticalHead(config: CombatConfig, strategy: Strategy) {
    const { weights, record } = strategy;
    if (!weights && !record) throw Error('Missing v16 checkpoint');
    if (weights && (weights.length !== width * styles.length || !weights.every(Number.isFinite)))
        throw Error('Invalid v16 checkpoint');
    let seed = strategy.random;
    function select(x: number[], mask: number) {
        if (x.length !== width || !x.every(Number.isFinite)) throw Error('Invalid v16 observation');
        const scores = styles.map((_, i) =>
            !(mask & (1 << i)) ? -Infinity : x.reduce((sum, feature, j) => sum + feature * weights![i * width + j], 0)
        );
        const max = Math.max(...scores);
        if (seed === undefined) return scores.indexOf(max);
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const p = scores.map(s => Math.exp(s - max));
        let u = (seed / 4294967296) * p.reduce((a, b) => a + b);
        return p.findIndex(n => (u -= n) < 0);
    }
    return (v: CombatFrame, orders: Orders): Orders => {
        const a = orders.primary;
        if (!a || !('attack' in a || 'cast' in a) || v.armed || orders.extras.some(e => e && ('eat' in e || 'charge' in e)))
            return orders;
        const gap = v.foe.distance;
        if (gap < 1 || gap > 9 || !config.map.sight(0, v.x, v.z, v.foeX!, v.foeZ!)) return orders;
        const current = v.weapon ?? -1;
        const kit = supplies(v, v);
        const melee = gap === 1 && !v.rules.noMelee ? (kit.melee[0] ?? kit.staff[0]) : undefined;
        const bow = kit.ranged.find(id => gap <= Math.max(1, items[id][3]));
        const hold = kit.magic.find(m => m.spell.freeze > 0);
        const spell = kit.magic.find(m => !m.spell.freeze && m.spell.hit > 0);
        const special =
            melee !== undefined && !v.rules.noSpecial && (v.energy ?? 0) >= 25 && (current === 1305 || dagger(current))
                ? current
                : undefined;
        const ids = [melee, bow, hold?.weapon, spell?.weapon, special];
        const mask = ids.reduce<number>((m, id, i) => (id === undefined ? m : m | (1 << i)), 0);
        if (!mask || !(mask & (mask - 1))) return orders;
        const left = v.freezeLeft ?? 0;
        const rival = weaponStyle(v.foe.weapon ?? -1);
        const own = weaponStyle(current);
        const x = [
            1,
            +(gap === 1),
            Math.min(gap, 9) / 9,
            v.hp / v.maxHp,
            (v.foe.hp ?? 99) / Math.max(1, v.foe.maxHp ?? 99),
            +(v.overhead === 8),
            +(v.overhead === 16),
            +(v.overhead === 32),
            +(left > 0),
            Math.max(0, Math.min(left, 32)) / 32,
            +(rival === 'melee'),
            +(rival === 'ranged'),
            +(rival === 'magic'),
            +(own === 'melee'),
            +(own === 'ranged'),
            +(own === 'magic'),
            +v.ancient,
            +!!config.duel,
            +(config.mode === 'escape'),
            (v.energy ?? 0) / 100,
            v.magic / 99,
            Math.min(4, v.food.length) / 4,
            +(current === 1305),
            ...ids.map(id => +(id !== undefined))
        ];
        let action: number;
        if (weights) action = select(x, mask);
        else {
            const swap = orders.extras.find(e => e && 'equip' in e && equipment[e.equip]?.[0] === 3);
            const id = swap && 'equip' in swap ? swap.equip : current;
            action =
                'cast' in a
                    ? a.component === hold?.spell.component
                        ? 2
                        : a.component === spell?.spell.component
                          ? 3
                          : -1
                    : orders.extras.some(e => e && 'special' in e)
                      ? 4
                      : weaponStyle(id) === 'ranged'
                        ? 1
                        : 0;
            if (action < 0 || ids[action] !== id) return orders;
        }
        const weapon = ids[action]!;
        const component = action === 2 ? hold!.spell.component : action === 3 ? spell!.spell.component : undefined;
        record?.({ x, mask, action, weapon, component });
        if (!weights) return orders;
        const extras = orders.extras.filter(e => e && ('pray' in e || ('rapid' in e && action === 1 && current === bow)));
        if (weapon !== current) {
            const item = v.pack!.find(s => s[1] === weapon && s[2] > 0);
            if (!item || extras.length >= 4) return orders;
            extras.push({ equip: weapon, slot: item[0] });
        }
        if (action === 4) {
            if (extras.length >= 4) return orders;
            extras.push(weapon === 1305 ? { special: true, cleave: true } : { special: true });
        }
        return { extras, primary: component === undefined ? { attack: config.opponent } : { cast: config.opponent, component } };
    };
}
