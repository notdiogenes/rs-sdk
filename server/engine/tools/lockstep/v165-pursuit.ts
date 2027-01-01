// Frozen v16.5 hunter. Apply after locomotion and before equipment planning.
// Keep both the learned window and blocked-route recovery local to this encounter.
import { supplies } from './combat-loadout.js';
import { EDGE_Z, DEEP } from './arena-map.js';
import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';

export type Pursuit = { w: number[]; wait: number };
function recovery(config: CombatConfig, policy: Pursuit) {
    let last = '',
        duration = 0;
    return (v: CombatFrame, draft: Orders, rooted: boolean): Orders | undefined => {
        const action = draft.primary,
            x = v.foeX!,
            z = v.foeZ!;
        if (
            !policy.wait ||
            !v.authorized ||
            v.dead ||
            v.armed ||
            rooted ||
            v.rules.noMovement ||
            v.foe.index !== config.opponent ||
            !(v.foe.distance > 0 && v.foe.distance <= 15) ||
            z < EDGE_Z ||
            Math.max(z, v.z) > DEEP.z + 1 ||
            !action ||
            !('attack' in action) ||
            action.attack !== config.opponent ||
            draft.extras.some(a => a && !('equip' in a || 'pray' in a)) ||
            config.map.sight(0, v.x, v.z, x, z)
        ) {
            duration = 0;
            return;
        }
        const position = [v.x, v.z, x, z].join(',');
        duration = last === position ? duration + 1 : 1;
        last = position;
        if (duration < policy.wait) return;
        duration = 0;
        // A walk request here goes through the existing client pathfinder, including its empty-path check.
        return { primary: { walk: [x, z] }, extras: draft.extras.filter(a => a && 'pray' in a) };
    };
}

export function pursuitPolicy(config: CombatConfig, policy: Pursuit) {
    const route = recovery(config, policy);
    let lastX: number | undefined, lastZ: number | undefined;
    return (v: CombatFrame, draft: Orders, delay: number, rooted: boolean): Orders => {
        const X = v.foeX!,
            Z = v.foeZ!,
            d = v.foe.distance;
        const dx = Math.sign(X - (lastX ?? X)),
            dz = Math.sign(Z - (lastZ ?? Z));
        lastX = X;
        lastZ = Z;
        if (Math.min(v.x, X) < 3062) return draft;
        const alt = route(v, draft, rooted);
        if (alt) return alt;
        if (v.dead || !v.authorized || Math.max(v.z, Z) > DEEP.z + 1 || v.foe.index !== config.opponent || v.armed || !d || d > 15 || (draft.primary && !('walk' in draft.primary)) || draft.extras.some(a => a && !('pray' in a || 'equip' in a)))
            return draft;
        const kit = supplies(v, v);
        const sight = config.map.sight(0, v.x, v.z, X, Z);
        const left = v.freezeLeft ?? 0;
        const x = [
            1,
            +!!draft.primary,
            +(d === 1),
            +(d > 4),
            d / 15,
            +sight,
            +(delay > 0),
            +rooted,
            +(left > 0),
            +!!v.ancient,
            +(v.overhead === 8),
            +(v.overhead === 32),
            +!!(dx || dz),
            v.hp / v.maxHp,
            Math.min(4, v.food.length) / 4,
            +!!kit.ranged.length
        ];
        const extras = draft.extras.filter(a => a && 'pray' in a);
        const actions: (Orders | undefined)[] = [draft];
        function strike(id?: number, component?: number): Orders | undefined {
            if (id === undefined) return;
            const out: Orders['extras'] = extras.slice();
            if (id !== v.weapon) {
                const item = v.pack!.find(s => s[1] === id && s[2] > 0);
                if (!item || !v.canWear(id) || v.rules.noEquipment || out.length >= 4) return;
                out.push({ equip: id, slot: item[0] });
            }
            return { primary: component === undefined ? { attack: config.opponent } : { cast: config.opponent, component }, extras: out };
        }
        actions.push(d === 1 || (!rooted && !v.rules.noMovement) ? strike(kit.melee[0]) : undefined);
        actions.push(strike(kit.ranged[0]));
        for (const hold of [false, true]) {
            const m = kit.magic.find(a => !!a.spell.freeze === hold);
            actions.push(m && d <= 9 && sight ? strike(m.weapon, m.spell.component) : undefined);
        }
        for (const lead of [0, 2]) {
            const a = X + dx * lead,
                b = Z + dz * lead;
            actions.push(!rooted && !v.rules.noMovement && b >= EDGE_Z && b <= DEEP.z + 1 && config.map.walk(0, v.x, v.z, a, b) ? { extras, primary: { walk: [a, b] } } : undefined);
        }
        let best = 0,
            high = 0;
        for (let i = 1; i < actions.length; i++) {
            if (!actions[i]) continue;
            const score = x.reduce((s, f, k) => s + policy.w[(i - 1) * x.length + k] * f, 0);
            if (score > high) {
                high = score;
                best = i;
            }
        }
        return actions[best]!;
    };
}
