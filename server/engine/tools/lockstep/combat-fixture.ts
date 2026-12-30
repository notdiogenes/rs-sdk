// The measured fighter executes the exported policy. The original controller
// is an independent, read-only oracle with its own state and network instance.
import type { MobileView, MobileAction } from './tactics.js';
import { fullCombat, type CombatMode, type Terrain } from './full-combat.js';
import type { View } from './duel.js';

export function parity(
    mode: CombatMode,
    seat: 0 | 1,
    map: Terrain,
    reference: (t: number, v: View) => MobileAction,
    recorded: MobileAction[],
    dispatch: (a: MobileAction) => void
) {
    let actor: ReturnType<typeof fullCombat> | undefined;
    const counts = {
        ticks: 0,
        extras: 0,
        primary: 0,
        idle: 0,
        attack: 0,
        cast: 0,
        equip: 0,
        eat: 0,
        pray: 0,
        walk: 0,
        special: 0,
        charge: 0
    };
    return {
        counts,
        step(t: number, v: View) {
            recorded.length = 0;
            const expected = { extras: recorded, primary: reference(t, v) };
            actor ??= fullCombat({ mode, seat, map, opponent: v.foe.index });
            const got = actor.step(t, {
                ...(v as MobileView),
                authorized: true,
                magic: 99,
                prayerLevel: 70,
                rules: {},
                ancient: true,
                allowArea: true,
                canWear: () => true
            });
            if (JSON.stringify(expected) !== JSON.stringify(got))
                throw Error('Reversal differs at ' + JSON.stringify({ t, seat, expected, got }));
            counts.ticks++;
            counts.extras += got.extras.length;
            if (got.primary) counts.primary++;
            else counts.idle++;
            for (const a of [...got.extras, got.primary]) if (a) counts[Object.keys(a)[0] as keyof typeof counts]++;
            got.extras.forEach(dispatch);
            return got.primary;
        }
    };
}
