// One authorized encounter. No packet dispatch, browser globals or private combat clocks.
import guards from './combat-guards.js';
import efficiency from './efficiency-options.js';
import { Assistant, classify, escapeStep, type Model, type Reading, type Threat } from './assistant.js';
import { attackCue, weaponStyle, type Style } from './combat-read.js';
import { emptyOrders, fullCombat, type CombatConfig, type CombatFrame, type Orders } from './full-combat.js';
import { ICE } from './ice-effects.js';
import cues from './combat-data.js';

export type Context = Pick<
    Reading,
    'npc' | 'blocked' | 'native' | 'surface' | 'threats' | 'attack' | 'ranged' | 'autoSpell' | 'duel'
> & {
    nearby: Threat[];
};
export type SessionConfig = CombatConfig & {
    opponentKey: string;
    escapeModel: Model;
    // Referee controls for independent comparisons.
    // A numeric override reproduces the original unconditional hold experiment.
    guardTicks?: number;
    allowDelayedBlitz?: boolean;
    allowRescue?: boolean;
};
const casts: Record<number, string> = cues.casting;
const animations: Record<number, string> = cues.animations;

export function combatSession(config: SessionConfig) {
    const { opponentKey: key, duel, escapeModel } = config;
    // Only the Wilderness session has qualified the mixed-loadout table.
    // Exact Goondelf equipment stays on the original Arena decision path.
    const fighter = fullCombat({
        ...config,
        efficiency: config.efficiency ?? (duel ? undefined : efficiency[config.mode])
    });
    const fallback = new Assistant('retaliate', escapeModel);
    fallback.arm();
    let last = -1,
        marked = -Infinity,
        contact = -1,
        blitz = -Infinity,
        staff = -1;
    let stopped = false,
        rescue = false,
        delayed = false;
    let swing: Style | undefined,
        swingAt = -Infinity,
        repeated = false;
    function stop() {
        stopped = true;
        fallback.stop();
        fighter.stop();
        return emptyOrders();
    }
    function step(t: number, v: CombatFrame, ctx: Context, manualTarget = false): Orders {
        const foe = ctx.nearby.find(p => p.key === key);
        const ring = ctx.duel;
        if (
            stopped ||
            !v.authorized ||
            !key ||
            !foe ||
            ctx.blocked ||
            ctx.npc ||
            !Number.isSafeInteger(t) ||
            t < 0 ||
            (last >= 0 && t !== last + 1) ||
            !v.pack ||
            !v.worn ||
            v.dead ||
            v.hp <= 0 ||
            v.foe.index !== config.opponent ||
            ctx.threats.length > 1 ||
            ctx.threats.some(p => p.key !== key) ||
            (duel
                ? !ring?.started ||
                  ring.opponent !== key ||
                  ring.slot !== config.opponent ||
                  !duel.inside(v.x, v.z) ||
                  !duel.inside(v.foeX!, v.foeZ!)
                : !!ring)
        )
            return stop();
        last = t;
        const facing = ctx.threats.length === 1;
        const hit = v.hits.some(h => h.type === 'damage_taken');
        const seen = attackCue(foe)?.style;
        if (facing) marked = t;
        // Only extend by one tick after the marked caster's own visible Blitz
        // and the matching freeze on us. A spell cue alone never starts combat.
        if (ctx.nearby.length !== 1 || foe.weapon !== staff || seen) blitz = -Infinity;
        if (
            facing &&
            ctx.nearby.length === 1 &&
            casts[foe.castEffect ?? -1] === 'Ice Blitz' &&
            v.iceCaught === ICE.blitz.duration &&
            foe.distance <= 9
        ) {
            blitz = t;
            staff = foe.weapon;
        }
        if (seen && facing) {
            repeated = seen === 'melee' && swing === 'melee' && t - swingAt >= 2 && t - swingAt <= 6;
            swing = seen;
            swingAt = t;
        }
        // An explicit player attack authorizes this encounter without inventing a hit.
        if (contact < 0 && manualTarget && !duel) contact = t;
        if (contact < 0 && hit) {
            // In a started duel the server assigns the opponent. Both the
            // slot and the visible identity must still match on the hit tick.
            if (ring || t - marked <= 2) contact = t;
            else if (config.allowDelayedBlitz !== false && t - blitz === 3) {
                contact = t;
                delayed = true;
            }
        }

        const rules = ring
            ? { ...v.rules, noFood: v.rules.noFood || ring.noFood, noPrayer: v.rules.noPrayer || ring.noPrayer }
            : v.rules;
        if (config.mode === 'escape' && !duel && config.allowRescue !== false && (rescue || contact < 0 || t === contact)) {
            const reading: Reading = {
                ...ctx,
                tick: t,
                hit,
                confirmedBlitz: delayed && contact === t ? key : undefined,
                hp: v.hp,
                maxHp: v.maxHp,
                x: v.x,
                z: v.z,
                weapon: v.weapon ?? -1,
                pack: v.pack.map(([slot, id, n]) => [slot, id, n]),
                prayer: v.points,
                basePrayer: v.prayerLevel,
                magic: v.magic,
                ancient: v.ancient,
                special: !!v.armed,
                active: v.active,
                iceCaught: v.iceCaught,
                bound: !!v.caught && !v.iceCaught
            };
            if (t === contact) {
                // Latch the opening only. Finishing the last meal during a fight
                // must not replace a running Reversal encounter.
                const family = reading.weapon === -1 ? 'unarmed' : classify(reading);
                rescue = !!escapeStep(reading) && !!escapeModel.rescue?.[family]?.withdraw && !Object.values(rules).some(Boolean);
            }
            if (rescue && (!ctx.surface || Object.values(rules).some(Boolean))) return stop();
            const orders = emptyOrders();
            fallback.step(reading, a => orders.extras.push(a));
            if (rescue) return orders;
        }
        if (contact < 0) return emptyOrders();
        // A staff displayed between melee swings is not a cast. Forget a
        // remembered melee attack as soon as the opponent is out of reach.
        if (swing === 'melee' && foe.distance > 1) swing = undefined;
        if ((seen && seen !== 'melee') || foe.distance > 1) repeated = false;
        const hold =
            config.guardTicks ??
            (repeated && weaponStyle(foe.weapon) === 'magic' ? guards[duel ? 'deathmatch' : config.mode] : 0);
        const inferred = t - swingAt <= hold ? swing : undefined;
        const usedWeapon = v.usedWeapon ?? (animations[v.signals?.animation ?? -1] ? (v.weapon ?? -1) : undefined);
        return fighter.step(t, { ...v, rules, usedWeapon, incomingStyle: seen ?? v.incomingStyle ?? inferred });
    }
    return {
        step,
        stop,
        get contact() {
            return contact;
        },
        get delayed() {
            return delayed;
        },
        get rescue() {
            return rescue;
        },
        get stopped() {
            return stopped;
        }
    };
}
