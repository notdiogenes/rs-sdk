import { entangleQueue, type QueueMode, type QueueLog } from './entangle-queue.js';
import type { PursuitLog } from './pursuit.js';
import type { MobileAction, MobileView } from './tactics.js';

// One optional interruption per fight. Training forks a pressure trajectory at
// a sampled visible HP band. The deployed decision sees no seed or opponent ID.
type Probe = { hp: number; skip: number };
export type Freeze = { deathmatch: boolean; queue?: QueueMode; withhold?: boolean } & (
    { probe: Probe } | { weights: number[]; margin: number; ceiling?: number; staff?: boolean }
);
export type FreezeLog = { offered: number; queue?: QueueLog; pursuit?: PursuitLog; tick?: number; features?: number[] };

export function state(v: MobileView, deathmatch: boolean) {
    const hp = v.foe.hp!;
    const low = hp <= 45;
    const staff = v.weapon === 2417;
    return [
        1,
        hp / 99,
        +(hp <= 65),
        +low,
        +(hp <= 30),
        +(hp <= 18),
        v.hp / 99,
        +(v.hp <= 40),
        v.food.length / 2,
        +(v.hp >= hp),
        +staff,
        +(v.weapon === 811),
        +(v.foe.weapon === 2417),
        +(v.foe.weapon === 811),
        +(v.overhead === 32),
        +(v.overhead === 8),
        +(v.foe.distance > 1),
        +((v.energy ?? 0) >= 25),
        +deathmatch,
        +(!deathmatch && low),
        +(low && staff),
        +(low && v.overhead === 32),
        +(low && v.foe.distance > 1),
        +(v.z > 3540),
        +(v.worn?.[4] === 4091)
    ];
}

export function freezeDecision(initial: Freeze, log?: FreezeLog) {
    const queue = initial.queue && entangleQueue(initial.queue);
    let spent = false,
        remaining = 'probe' in initial ? initial.probe.skip : 0;
    let before = 0,
        pending = 0;
    const choose = (tick: number, v: MobileView, retreat = 0, early = false, plan = initial): MobileAction | undefined => {
        const count = (id: number) => v.pack!.find(it => it[1] === id)?.[2] ?? 0;
        const eligible = () =>
            !v.armed && v.foe.hp !== null && v.foe.hp > 0 && v.foe.distance >= 1 && v.foe.distance <= 9 &&
            count(561) >= 4 && count(555) >= 5 && count(557) >= 5;
        if (spent) {
            if (tick >= pending || count(561) !== before) return;
            if (queue && eligible() && queue.send(tick)) return { cast: v.foe.index, component: 1592 };
            return null;
        }
        if (!eligible()) return;
        if (log) log.offered++;
        const hp = v.foe.hp!;
        const x = state(v, plan.deathmatch);
        if ('probe' in plan) {
            if (hp > plan.probe.hp || remaining-- > 0) return;
        } else if (plan.deathmatch || (!early && (retreat < 0.15 || v.weapon !== 2417 || hp > 45))) {
            if (hp > (plan.ceiling ?? 99) || (plan.staff && v.weapon !== 2417)) return;
            if (plan.weights.length !== x.length) throw Error('Wrong freeze model dimension');
            const advantage = x.reduce((a, f, i) => a + f * plan.weights[i], 0);
            if (!(advantage > plan.margin)) return;
        }
        spent = true;
        before = count(561);
        pending = tick + 6;
        if (log) Object.assign(log, { tick, features: x });
        // Matched control. Spend the opportunity and fall through to
        // ordinary combat immediately, with no pending request or retry.
        if (plan.withhold) {
            pending = tick;
            return;
        }
        if (queue) {
            const record = queue.start(tick);
            if (log) log.queue = record;
            if (record.first === undefined) return null;
        }
        return { cast: v.foe.index, component: 1592 };
    };
    const observe = queue && ((tick: number, v: MobileView) => {
        if (!spent || (tick < pending && v.pack!.some(item => item[1] === 561 && item[2] === before)))
            queue.observe(tick, v);
    });
    const reserved = (tick: number, v: MobileView) =>
        spent && tick < pending && v.pack!.some(item => item[1] === 561 && item[2] === before);
    return Object.assign(choose, { observe, reserved });
}
