import type { PursuitLog } from './pursuit.js';
import type { MobileAction, MobileView } from './tactics.js';

// One optional interruption per fight. Training forks a pressure trajectory at
// a sampled visible HP band. The deployed decision sees no seed or opponent ID.
type Probe = { hp: number; skip: number };
export type Freeze = { deathmatch: boolean } & (
    { probe: Probe } | { weights: number[]; margin: number; ceiling?: number; staff?: boolean }
);
export type FreezeLog = { offered: number; pursuit?: PursuitLog; tick?: number; features?: number[] };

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

export function freezeDecision(plan: Freeze, log?: FreezeLog) {
    let spent = false,
        remaining = 'probe' in plan ? plan.probe.skip : 0;
    let before = 0,
        pending = 0;
    return (tick: number, v: MobileView, retreat = 0, early = false): MobileAction | undefined => {
        const count = (id: number) => v.pack!.find(it => it[1] === id)?.[2] ?? 0;
        if (spent) {
            if (tick < pending && count(561) === before) return null;
            return;
        }
        if (
            v.armed ||
            v.foe.hp === null ||
            v.foe.hp <= 0 ||
            v.foe.distance < 1 ||
            v.foe.distance > 9 ||
            count(561) < 4 ||
            count(555) < 5 ||
            count(557) < 5
        )
            return;
        if (log) log.offered++;
        const x = state(v, plan.deathmatch);
        if ('probe' in plan) {
            if (v.foe.hp > plan.probe.hp || remaining-- > 0) return;
        } else if (plan.deathmatch || (!early && (retreat < 0.15 || v.weapon !== 2417 || v.foe.hp > 45))) {
            if (v.foe.hp > (plan.ceiling ?? 99) || (plan.staff && v.weapon !== 2417)) return;
            if (plan.weights.length !== x.length) throw Error('Wrong freeze model dimension');
            const advantage = x.reduce((a, f, i) => a + f * plan.weights[i], 0);
            if (!(advantage > plan.margin)) return;
        }
        spent = true;
        before = count(561);
        pending = tick + 6;
        if (log) Object.assign(log, { tick, features: x });
        return { cast: v.foe.index, component: 1592 };
    };
}
