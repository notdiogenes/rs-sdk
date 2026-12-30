// Pure per-window policy shared with Fleet Desk. Only the game's pvp_retaliate
// queue can acquire a target. No attack, cast-on-player or delayed work.
import { attackCue, autocastProblem, equippedCue, meleeLoadout, protection, weaponStyle, type Evidence } from './combat-read.js';
import { ICE } from './ice-effects.js';
import { DEEP, EDGE_Z, detourStep, southStep, type EscapeRoute } from './arena-map.js';

export type Mode = 'observe' | 'defend' | 'retaliate';
export type Phase = 'disabled' | 'armed' | 'defending' | 'disengaging';
export type Plan = {
    eat: number;
    overhead: 'distance' | 'weapon' | 'magic' | 'close' | 'melee';
    boost: boolean;
    swap: boolean;
    retreat?: number;
    withdraw?: number;
    detour?: boolean;
    wideWest?: boolean;
    barrageGuard?: { interval: number; waitForThaw?: boolean };
};
export type Threat = {
    key: string; distance: number; weapon: number; overhead: number;
    animation?: number; castEffect?: number; projectile?: number;
};
export type Reading = {
    tick: number;
    x: number;
    z: number;
    surface: boolean;
    duel?: { slot: number; opponent: string; started: boolean; noFood: boolean; noPrayer: boolean };
    hit: boolean;
    // A full-combat session can confirm a delayed ice hit for the same retreat policy.
    confirmedBlitz?: string;
    threats: Threat[];
    nearby?: Threat[];
    iceCaught?: number;
    bound?: boolean;
    npc: boolean;
    blocked: boolean;
    hp: number;
    maxHp: number;
    prayer: number;
    basePrayer: number;
    active: number[];
    weapon: number;
    pack: [number, number, number][];
    native: boolean;
    magic: number;
    ranged: number;
    attack: number;
    ancient: boolean;
    autoSpell: string;
    special: boolean;
};
export type Input =
    { walk: [number, number] } | { pray: number } | { eat: number; id: number } | { equip: number; slot: number };
export const food = new Map([
    [385, 20],
    [373, 14],
    [379, 12],
    [361, 10],
    [329, 9],
    [333, 7],
    [2140, 3]
]);
// Keep legacy training switches restricted to known one-handed pairs.
const switchWeapons = new Map([
    [4151, 70],
    [4587, 60],
    [1333, 40],
    [1323, 1],
    [1321, 1]
]);
const required = [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43];

export function capabilities(v: Reading) {
    const single = !!v.autoSpell && !autocastProblem(v);
    const reserve = v.duel?.noFood ? 0 : v.pack.reduce((sum, [, id, n]) => sum + (food.get(id) ?? 0) * n, 0);
    return { reserve, single, ranged: weaponStyle(v.weapon) === 'ranged', melee: meleeLoadout(v.weapon) };
}

export type Loadout = 'depleted' | 'spell' | 'switch' | 'ranged' | 'melee' | 'other';

export type Model = {
    fallback: Plan;
    byKit: Partial<Record<Loadout, Plan>>;
    rescue?: Partial<Record<Loadout | 'unarmed', Plan>>;
};

// Stay on the mapped surface corridor. Never route an unrelated player across the map.
export function escapeStep(v: Reading): [number, number] | undefined {
    if (!v.surface || !Number.isInteger(v.x) || !Number.isInteger(v.z)) return;
    if (v.z < EDGE_Z || v.z > DEEP.z + 6 || v.x < 3089 || v.x > 3110) return;
    return southStep(v.x, v.z);
}

export function classify(v: Reading): Loadout {
    const kit = capabilities(v);
    if (v.prayer < 8 || kit.reserve === 0) return 'depleted';
    if (kit.single) return 'spell';
    if (kit.ranged) return 'ranged';
    if (!kit.melee) return 'other';
    return v.ranged >= 40 && v.pack.some(([, id]) => id === 811) ? 'switch' : 'melee';
}

export class Assistant {
    phase: Phase = 'disabled';
    reason = 'Off';
    proposed: Input[] = [];
    decision = '';
    private cue?: { key: string; weapon: number; tick: number; evidence: Evidence };
    private key = '';
    private seen?: { foe: Threat; tick: number };
    private last = -Infinity;
    private hitAt = -Infinity;
    private ate = -Infinity;
    private moved = -Infinity;
    private switched = -Infinity;
    private generation = 0;
    private barrageAt = -Infinity;
    private thaw = -Infinity;
    private unbound = -Infinity;

    private plan: Plan;
    private route?: EscapeRoute;
    private opening?: { key: string; kit: Loadout | 'unarmed' };

    constructor(
        readonly mode: Mode,
        readonly model: Plan | Model
    ) {
        this.plan = 'fallback' in model ? model.fallback : model;
    }

    get responding() {
        return !!this.key;
    }

    arm() {
        this.stop();
        this.phase = 'armed';
        this.reason = 'Watching for PvP';
    }

    stop() {
        this.cue = undefined;
        this.decision = '';
        this.opening = undefined;
        this.route = undefined;
        this.generation++;
        this.phase = 'disabled';
        this.key = '';
        this.proposed = [];
        this.reason = 'Off';
        this.seen = undefined;
        this.barrageAt = this.unbound = this.thaw = this.last = this.hitAt = this.ate = this.moved = this.switched = -Infinity;
    }

    draft(value: string) {
        if (this.phase === 'disabled' || value.trim().toLowerCase() !== 'stop') return false;
        this.stop();
        return true;
    }

    step(v: Reading, send: (input: Input) => void) {
        if (this.phase === 'disabled' || v.tick === this.last) return;
        if (v.tick < this.last || v.hp <= 0 || !Number.isFinite(v.hp)) return this.stop();
        this.proposed = [];
        this.decision = '';
        const gap = v.tick - this.last;
        this.last = v.tick;
        if (gap > 1) this.barrageAt = this.unbound = this.thaw = -Infinity;
        // Only visible spell effects, never the Referee's freeze timer.
        if (v.iceCaught && v.tick >= this.thaw + 5) {
            this.thaw = v.tick + v.iceCaught - 1;
            this.barrageAt = v.iceCaught === ICE.barrage.duration ? v.tick : -Infinity;
        }
        if (v.bound && v.tick >= this.unbound) this.unbound = v.tick + (v.active.includes(12) ? 12 : 24) - 1;
        const mobile = this.mode !== 'defend' && !v.duel && v.surface && Number.isInteger(v.x) && Number.isInteger(v.z);
        const direct = mobile ? escapeStep(v) : undefined;
        if (!mobile || gap !== 1 || !this.key) this.route = undefined;
        const next = this.route && detourStep(this.route, v.x, v.z);
        if (!next) this.route = undefined;
        let route = next ?? direct;
        const limit = this.route ? 15 : 11;
        // A pursuer can clear its face, even while standing on our tile. Only
        // keep moving for the same continuously visible identity. Never start
        // from proximity, or extend prayer/food decisions on proximity alone.
        const following = gap === 1 && route && this.plan.withdraw && this.key;
        const tracked = following ? v.nearby?.find(p => p.key === this.key && p.distance <= limit) : undefined;
        const lost = following && v.nearby && !tracked;
        if (gap > 1 || v.tick - this.hitAt > (tracked ? 180 : 10)) this.key = '';
        // Preserve the opening loadout across temporary lapses in targeting.
        // Eating a last shark mid-duel must not initiate a new retreat.
        if (gap > 1 || (this.opening && !v.nearby?.some(p => p.key === this.opening?.key))) {
            this.opening = undefined;
        }
        if (gap > 1) this.cue = this.seen = undefined;
        const [current] = v.threats;
        const age = this.seen ? v.tick - this.seen.tick : Infinity;
        // Allow a projectile to land just after the facing mask clears.
        const delayed = age === 3 && v.hit && !!v.confirmedBlitz && v.confirmedBlitz === this.seen?.foe.key;
        const recent = age <= 2 || delayed ? this.seen?.foe : undefined;
        const visibleFoe = current ?? (this.key ? tracked : undefined) ??
            (recent && v.nearby?.find(p => p.key === recent.key));
        const foe = visibleFoe ?? recent;
        if (lost || v.blocked || v.npc || v.threats.length > 1 || (this.key && foe && this.key !== foe.key)) {
            this.phase = 'disengaging';
            this.seen = undefined;
            this.cue = undefined;
            this.opening = undefined;
            this.reason = 'Input paused · uncertain encounter';
            this.key = '';
            return;
        }
        if (current) this.seen = { foe: current, tick: v.tick };
        // Remember a visible cast while its damage is in flight. Never let that
        // evidence start support, survive a weapon change, or follow another player.
        // Normal casts have a five-tick action delay. Reassess at the next cast.
        if (!foe || this.cue?.key !== foe.key || this.cue.weapon !== foe.weapon || v.tick - this.cue.tick >= 5)
            this.cue = undefined;
        if (visibleFoe) {
            const evidence = attackCue(visibleFoe);
            if (evidence) this.cue = { key: visibleFoe.key, weapon: visibleFoe.weapon, tick: v.tick, evidence };
        }
        if (!foe || foe.distance > (tracked ? limit : 10) || !foe.key || (!this.key && !v.hit)) {
            const marked = v.duel?.started && v.nearby?.find(p => p.key === v.duel?.opponent);
            if (marked) {
                const hint = this.cue?.evidence ?? attackCue(marked) ?? equippedCue(marked);
                if (hint) this.decision = 'Opponent · ' + hint.style + ' (' + hint.source + ') · Waiting for contact';
            }
            this.phase = this.key ? 'disengaging' : 'armed';
            this.reason = this.key ? 'Releasing control' : 'Watching for PvP';
            this.key = '';
            return;
        }
        if (!this.key && 'fallback' in this.model) {
            const kit = classify(v);
            if (this.opening?.key !== foe.key) {
                const bare = v.weapon === -1 && this.model.rescue?.unarmed;
                this.opening = { key: foe.key, kit: bare ? 'unarmed' : kit };
            }
            // Only a fresh encounter inside the original corridor can start
            // a detour. Never acquire a different player on an outer leg.
            const rescue = direct && this.model.rescue?.[this.opening.kit];
            this.plan = rescue ?? this.model.byKit[kit] ?? this.model.fallback;
            this.route = undefined;
            if (rescue?.detour) {
                if (v.z === DEEP.z) this.route = rescue.wideWest ? 'wideWest' : 'west';
                if (v.z === 3689 && v.x >= 3099 && v.x <= 3109) this.route = 'east';
            }
            route = this.route ? detourStep(this.route, v.x, v.z) : direct;
        }
        if (v.hit && (current || recent)) this.hitAt = v.tick;
        this.phase = 'defending';
        this.key = foe.key;
        const kit = capabilities(v);
        const generation = this.generation;
        const issue = (input: Input) => {
            if (generation !== this.generation) return;
            this.proposed.push(input);
            if (this.mode !== 'observe') send(input);
        };
        const guard = route && this.plan.withdraw ? this.plan.barrageGuard : undefined;
        const elapsed = v.tick - this.barrageAt;
        const retreat = () => {
            if (!route || !this.plan.withdraw) return;
            this.phase = 'disengaging';
            this.reason = this.route === 'east' ? 'Taking east route via level 23'
                : this.route ? 'Taking west route' : 'Breaking contact south';
            if (v.tick < Math.max(this.thaw, this.unbound) || (guard?.waitForThaw && elapsed < ICE.barrage.duration)) {
                this.reason = 'Waiting for freeze to end';
                return;
            }
            if (v.tick - this.moved >= this.plan.withdraw) {
                this.moved = v.tick;
                issue({ walk: route });
            }
        };
        if (tracked && (v.tick - this.hitAt > 10 || (!current && age > 2))) return retreat();
        const fight = this.mode !== 'defend' && v.native && !v.special && (!v.autoSpell || kit.single);
        this.reason = this.mode === 'observe' ? 'Preview' : fight ? 'Supporting auto retaliation' : 'Defence only';
        const evidence = this.cue?.evidence ?? equippedCue(foe);
        const fallback = this.plan.overhead === 'magic' ||
            (foe.distance > 1 && ['close', 'distance'].includes(this.plan.overhead)) ? 12 : 14;
        const protect = evidence ? protection[evidence.style] : fallback;
        const prayer = (n: number) => {
            if (v.duel?.noPrayer) return;
            if (v.prayer > 0 && v.basePrayer >= (required[n] ?? Infinity) && !v.active.includes(n)) issue({ pray: n });
        };
        // After an observed Barrage, anticipate a follow-up spell even at
        // melee distance. Return to ordinary protection on the next tick.
        const expectCast = guard && !this.cue && elapsed >= 12 && elapsed < ICE.barrage.duration &&
            (elapsed - 12) % guard.interval === 0;
        const chosen = expectCast ? protection.magic : protect;
        const observed = evidence ? evidence.style + ' (' + evidence.source + ')' : 'unknown (policy fallback)';
        const label = chosen === 12 ? 'Protect from Magic' : chosen === 13 ? 'Protect from Missiles' : 'Protect from Melee';
        const action = v.duel?.noPrayer ? 'No prayer rule' : v.prayer <= 0 ? 'No prayer points'
            : v.basePrayer < required[chosen]! ? 'Prayer level too low'
            : v.active.includes(chosen) ? 'Active' : this.mode === 'observe' ? 'Proposed' : 'Selected';
        this.decision = 'Opponent · ' + observed + ' → ' + label + (expectCast ? ' (Barrage timing)' : '') + ' · ' + action;
        prayer(chosen);
        const destination = this.plan.withdraw && route;
        const missing = v.maxHp - v.hp;
        if (v.tick - this.ate >= 3 && v.hp <= Math.max(this.plan.eat, v.maxHp * 0.35) && kit.reserve) {
            const best = v.pack
                .filter(([, id]) => food.has(id))
                .sort((a, b) => Math.min(missing, food.get(b[1])!) - Math.min(missing, food.get(a[1])!))[0];
            if (best) {
                this.ate = v.tick;
                issue({ eat: best[0], id: best[1] });
                if (!destination) return;
            }
        }
        if (destination) return retreat();
        if (
            this.plan.retreat &&
            this.mode !== 'defend' &&
            !v.duel &&
            v.surface &&
            v.z >= 3520 &&
            v.hp + kit.reserve <= this.plan.retreat
        ) {
            this.phase = 'disengaging';
            this.reason = 'Breaking contact south';
            if (v.tick - this.moved >= 3) {
                this.moved = v.tick;
                issue({ walk: [v.x, Math.max(3519, v.z - 6)] });
            }
            return;
        }
        if (!fight) return;
        if (this.plan.boost && kit.melee && v.prayer >= 8) {
            prayer(10);
            prayer(11);
        }
        if (v.duel || !current || !this.plan.swap || v.autoSpell || v.tick - this.switched < 4) return;
        // Only swap between recognized one-handed weapons, never touch tools or armour.
        const wantDarts = foe.distance > 1 || (foe.overhead & 8) !== 0;
        const swap = v.pack.find(([, id]) =>
            wantDarts
                ? switchWeapons.has(v.weapon) && id === 811 && v.ranged >= 40
                : v.weapon === 811 && v.attack >= (switchWeapons.get(id) ?? Infinity)
        );
        if (swap) {
            this.switched = v.tick;
            issue({ equip: swap[1], slot: swap[0] });
        }
    }
}
