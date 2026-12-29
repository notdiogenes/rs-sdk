// Pure per-window policy shared with Fleet Desk. Only the game's pvp_retaliate
// queue can acquire a target. No attack, cast-on-player or delayed work.
export type Mode = 'observe' | 'defend' | 'retaliate';
export type Phase = 'disabled' | 'armed' | 'defending' | 'disengaging';
export type Plan = {
    eat: number;
    overhead: 'distance' | 'weapon' | 'magic' | 'close' | 'melee';
    boost: boolean;
    swap: boolean;
    retreat?: number;
};
export type Threat = { key: string; distance: number; weapon: number; overhead: number };
export type Reading = {
    tick: number;
    x: number;
    z: number;
    surface: boolean;
    hit: boolean;
    threats: Threat[];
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
const ranged = new Set([806, 807, 808, 809, 810, 811, 841, 843, 845, 847, 849, 851, 853, 855, 857, 859, 861]);
const melee = new Map([
    [4151, 70],
    [4587, 60],
    [1333, 40],
    [1323, 1],
    [1321, 1]
]);
const staff = new Set([2415, 2416, 2417, 4675, 1381, 1383, 1385, 1387]);
const required = [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43];

export function capabilities(v: Reading) {
    const count = (id: number) => v.pack.find(i => i[1] === id)?.[2] ?? 0;
    const spell = v.autoSpell.toLowerCase();
    const blitz =
        v.weapon === 4675 &&
        v.ancient &&
        spell === 'ice blitz' &&
        v.magic >= 82 &&
        count(560) >= 2 &&
        count(565) >= 2 &&
        count(555) >= 3;
    const wave =
        !v.ancient &&
        spell === 'fire wave' &&
        v.magic >= 75 &&
        count(565) >= 1 &&
        count(556) >= 5 &&
        (v.weapon === 1387 || count(554) >= 7);
    const reserve = v.pack.reduce((sum, [, id, n]) => sum + (food.get(id) ?? 0) * n, 0);
    return { reserve, single: blitz || wave, ranged: ranged.has(v.weapon), melee: melee.has(v.weapon) };
}

export type Loadout = 'depleted' | 'spell' | 'switch' | 'ranged' | 'melee' | 'other';
export type Model = { fallback: Plan; byKit: Partial<Record<Loadout, Plan>> };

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
    private key = '';
    private seen?: { foe: Threat; tick: number };
    private last = -Infinity;
    private hitAt = -Infinity;
    private ate = -Infinity;
    private moved = -Infinity;
    private switched = -Infinity;
    private generation = 0;

    private plan: Plan;
    private selected = false;

    constructor(
        readonly mode: Mode,
        readonly model: Plan | Model
    ) {
        this.plan = 'fallback' in model ? model.fallback : model;
    }

    arm() {
        this.stop();
        this.phase = 'armed';
        this.reason = 'Watching for PvP';
    }

    stop() {
        this.selected = false;
        this.generation++;
        this.phase = 'disabled';
        this.key = '';
        this.proposed = [];
        this.reason = 'Off';
        this.seen = undefined;
        this.last = this.hitAt = this.ate = this.moved = this.switched = -Infinity;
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
        const gap = v.tick - this.last;
        this.last = v.tick;
        if (gap > 1 || v.tick - this.hitAt > 10) this.key = '';
        if (gap > 1) this.seen = undefined;
        const [current] = v.threats;
        // A projectile can arrive after the facing mask clears. Carry a single
        // sighting for two ticks for self protection. Never equip on an old face.
        const foe = current ?? (this.seen && v.tick - this.seen.tick <= 2 ? this.seen.foe : undefined);
        if (v.blocked || v.npc || v.threats.length > 1 || (this.key && foe && this.key !== foe.key)) {
            this.phase = 'disengaging';
            this.seen = undefined;
            this.reason = 'Input paused · uncertain encounter';
            this.key = '';
            return;
        }
        if (current) this.seen = { foe: current, tick: v.tick };
        if (!foe || foe.distance > 10 || !foe.key || (!this.key && !v.hit)) {
            this.phase = this.key ? 'disengaging' : 'armed';
            this.reason = this.key ? 'Releasing control' : 'Watching for PvP';
            this.key = '';
            return;
        }
        if ((!this.selected || !this.key) && 'fallback' in this.model) {
            this.plan = this.model.byKit[classify(v)] ?? this.model.fallback;
            this.selected = true;
        }
        if (v.hit) this.hitAt = v.tick;
        this.phase = 'defending';
        this.key = foe.key;
        const kit = capabilities(v);
        const generation = this.generation;
        const issue = (input: Input) => {
            if (generation !== this.generation) return;
            this.proposed.push(input);
            if (this.mode !== 'observe') send(input);
        };
        const fight = this.mode !== 'defend' && v.native && !v.special && (!v.autoSpell || kit.single);
        this.reason = this.mode === 'observe' ? 'Preview' : fight ? 'Supporting auto retaliation' : 'Defence only';
        const protect =
            this.plan.overhead === 'melee'
                ? 14
                : this.plan.overhead === 'close'
                  ? foe.distance <= 1
                      ? 14
                      : ranged.has(foe.weapon)
                        ? 13
                        : 12
                  : this.plan.overhead === 'magic'
                    ? 12
                    : this.plan.overhead === 'distance' && foe.distance > 1
                      ? ranged.has(foe.weapon)
                          ? 13
                          : 12
                      : staff.has(foe.weapon)
                        ? 12
                        : ranged.has(foe.weapon)
                          ? 13
                          : 14;
        const prayer = (n: number) => {
            if (v.prayer > 0 && v.basePrayer >= (required[n] ?? Infinity) && !v.active.includes(n)) issue({ pray: n });
        };
        prayer(protect);
        const missing = v.maxHp - v.hp;
        if (v.tick - this.ate >= 3 && v.hp <= Math.max(this.plan.eat, v.maxHp * 0.35) && kit.reserve) {
            const best = v.pack
                .filter(([, id]) => food.has(id))
                .sort((a, b) => Math.min(missing, food.get(b[1])!) - Math.min(missing, food.get(a[1])!))[0];
            if (best) {
                this.ate = v.tick;
                issue({ eat: best[0], id: best[1] });
                return;
            }
        }
        if (
            this.plan.retreat &&
            this.mode !== 'defend' &&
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
        if (!current || !this.plan.swap || v.autoSpell || v.tick - this.switched < 4) return;
        // Only swap between recognized one-handed weapons, never touch tools or armour.
        const wantDarts = foe.distance > 1 || (foe.overhead & 8) !== 0;
        const swap = v.pack.find(([, id]) =>
            wantDarts
                ? kit.melee && id === 811 && v.ranged >= 40
                : v.weapon === 811 && v.attack >= (melee.get(id) ?? Infinity)
        );
        if (swap) {
            this.switched = v.tick;
            issue({ equip: swap[1], slot: swap[0] });
        }
    }
}
