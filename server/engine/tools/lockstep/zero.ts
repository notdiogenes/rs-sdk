// Project Zero actor. No World, player objects, seed, opponent identifier,
// reward, unobserved HP, freeze timer or server attack clock enters inference.
import type { Line } from './cast-recovery.js';
import type { MobileView, MobileAction } from './tactics.js';
import { forward, units, validate, type Checkpoint, type Frame } from './zero-net.js';
import { DEEP, EDGE_Z } from './arena-map.js';
import { ICE } from './ice-effects.js';
import { EAT_INTERVAL } from './duel.js';

export type ZeroSpec = { actor: string; train?: boolean; contrast?: import('./zero-transfer.js').Contrast };
type Tile = [number, number];
type Teacher = { action: MobileAction; extra: MobileAction[] };
const WHIP = 4151,
    STAFF = 4675;
const clip = (x: number) => Math.max(-1, Math.min(1, x));
export class ZeroActor {
    observation: number[] = [];
    frames: Frame[] = [];
    steps = 0;
    counts = [0, 0, 0, 0, 0];
    private memory: number[];
    private lastEat = -100;
    private lastSwing = -100;
    private lastCast = -100;
    private lastHit = -100;
    private previous = -1;
    constructor(
        private net: Checkpoint,
        private deathmatch: boolean,
        private level: number,
        private draw: () => number,
        private walk: Line,
        private sight: Line,
        private training = false,
        private temperature = 1
    ) {
        validate(net);
        this.memory = Array(units(net)).fill(0);
    }
    step(t: number, v: MobileView, send: (a: MobileAction) => void, teacher?: Teacher): MobileAction {
        if (t !== this.steps++) throw Error('Nonconsecutive Zero frames');
        const X = v.foeX!,
            Z = v.foeZ!,
            d = v.foe.distance;
        const count = (id: number) => v.pack!.find(item => item[1] === id)?.[2] ?? 0;
        const see = this.sight(0, v.x, v.z, X, Z);
        if (v.lastSelectedMeal !== undefined) this.lastEat = v.lastSelectedMeal;
        const food = !!v.food.length && v.hp < v.maxHp && t - this.lastEat >= EAT_INTERVAL;
        const cast = d > 0 && d <= 9 && see && count(560) >= 4 && count(565) >= 2 && count(555) >= 6;
        const moves: Tile[] = [
            [X, Z],
            [v.x - 1, v.z],
            [v.x + 1, v.z],
            [v.x, v.z - 1],
            [v.x, v.z + 1]
        ];
        const can = moves.map(
            ([x, z]) =>
                (v.x !== x || v.z !== z) &&
                x >= 3075 &&
                x <= 3132 &&
                z >= (this.deathmatch ? EDGE_Z : EDGE_Z - 1) &&
                z <= DEEP.z + 4 &&
                this.walk(0, v.x, v.z, x, z)
        );
        const active = (id: number) => v.active.includes(id);
        if (v.swing || v.staffSwing) this.lastSwing = t;
        if (v.hits.some(h => h.type === 'damage_taken')) this.lastHit = t;
        const input = [
            +this.deathmatch,
            +(this.level === 30),
            clip(t / 100),
            v.hp / 99,
            v.food.length / 2,
            v.points / 70,
            +(v.foe.hp !== null),
            (v.foe.hp ?? 0) / 99,
            clip(d / 10),
            +(d === 0),
            +(d === 1),
            +see,
            clip((X - v.x) / 5),
            clip((Z - v.z) / 5),
            +(v.weapon === STAFF),
            +(v.foe.weapon === STAFF),
            +(v.worn![4] === 3387),
            +(v.worn![7] === 4093),
            +active(12),
            +active(14),
            +active(10),
            +(v.overhead === 8),
            +(v.overhead === 32),
            +!!v.incoming,
            +!!v.iceImpact,
            +!!v.iceCaught,
            +!!v.swing,
            clip((v.targetDamage ?? 0) / 30),
            clip((t - this.lastSwing) / 5),
            clip((t - this.lastCast) / 5),
            clip((t - this.lastEat) / 3),
            clip((t - this.lastHit) / 5),
            +food,
            +cast,
            clip((v.z - EDGE_Z) / 240),
            ...this.counts.map((_, i) => +(this.previous === i))
        ];
        const mask = [
            true,
            true,
            cast,
            food,
            can.some(Boolean),
            ...(can.some(Boolean) ? can : [true, false, false, false, false]),
            true,
            v.points > 0,
            v.points > 0,
            true,
            v.points > 0,
            true,
            true,
            true,
            true,
            true,
            true
        ];
        this.observation = input;
        const frame = forward(this.net.weights, input, this.memory, mask, this.draw, this.temperature);
        this.memory = frame.hidden.slice(0, this.memory.length);
        if (this.training) this.frames.push(frame);
        if (teacher) {
            // Label the observed v12 packet bundle, including gear displays between attacks.
            const a = teacher.action,
                orders = teacher.extra;
            const worn = (slot: number, one: number, other: number) => {
                for (const order of orders)
                    if (order && 'equip' in order && [one, other].includes(order.equip))
                        return +(order.equip === other);
                return +(v.worn![slot] === other);
            };
            const prayer = (n: number) => active(n) !== orders.some(b => b && 'pray' in b && b.pray === n);
            const combat = [...orders].reverse().find(b => b && 'pray' in b && [12, 14].includes(b.pray));
            const protection = combat && 'pray' in combat ? combat.pray : active(12) ? 12 : active(14) ? 14 : 0;
            const direction = a && 'walk' in a ? moves.findIndex(([x, z]) => x === a.walk[0] && z === a.walk[1]) : -1;
            const main = !a ? 0 : 'attack' in a ? 1 : 'cast' in a ? 2 : 'eat' in a ? 3 : 4;
            frame.labels = [
                mask[main] && (main !== 4 || can[direction]) ? main : -1,
                can[direction] ? direction : -1,
                !v.points ? 0 : protection === 12 ? 1 : protection === 14 ? 2 : 0,
                +(!!v.points && prayer(10)),
                worn(3, WHIP, STAFF),
                worn(4, 2503, 3387),
                worn(7, 2497, 4093)
            ];
        }
        const [action, dir, protection, boost, weapon, body, legs] = frame.labels;
        if (action !== 4) frame.labels[1] = -1;
        if (action === 2) frame.labels[4] = -1; // Barrage includes the staff switch.
        this.previous = action;
        if (action >= 0) this.counts[action]++;
        if (action === 3) this.lastEat = t;
        if (action === 2) this.lastCast = t;
        if (teacher) return teacher.action;

        // Reserve the final user event for the primary order. Prioritize
        // the selected weapon and protection over optional equipment changes.
        let remaining = 4;
        const extra = (order: MobileAction) => {
            if (remaining > 0) {
                send(order);
                remaining--;
            }
        };
        const equip = (id: number) => {
            const item = v.pack!.find(s => s[1] === id);
            if (item) extra({ equip: id, slot: item[0] });
        };
        equip(action === 2 || weapon ? STAFF : WHIP);
        if (v.points) {
            const guard = protection === 1 ? 12 : protection === 2 ? 14 : 0;
            if (guard && !active(guard)) extra({ pray: guard });
            if (!guard) for (const p of [12, 14]) if (active(p)) extra({ pray: p });
            for (const p of [10, 11]) if (active(p) !== !!boost) extra({ pray: p });
        }
        equip(body ? 3387 : 2503);
        equip(legs ? 4093 : 2497);
        if (action === 1) return { attack: v.foe.index };
        if (action === 2) return { cast: v.foe.index, component: ICE.barrage.component };
        if (action === 3) return { eat: v.food[0] };
        if (action === 4) return { walk: moves[dir] };
        return null;
    }
}
