import { expect, test } from 'bun:test';
import { spawn, supplies } from '../tools/lockstep/gear.js';
import { kitAction, kitView, pressure } from '../tools/lockstep/saradomin.js';
import type { MobileAction, MobileView } from '../tools/lockstep/tactics.js';

const kit = { goondelf: true, deep: true, spare: 2415, worn: { 3: 4151 } };
const input = {
    hp: 99, z: 3689, foeZ: 3689, points: 70, active: [10, 11, 12], breakContact: true,
    weapon: 4151, spare: 2415, energy: 100, armed: true, worn: [4151, 2497],
    foe: { index: 2, distance: 3, weapon: 2415 },
    pack: [[2, 2415, 1], ...supplies(kit).map(({ id, count }, i) => [i + 3, id, count])]
} as MobileView;

test('release spawn and switches match the study at both depths', () => {
    for (const level of [22, 30] as const) {
        const study = { ...kit, studyLevel: level };
        for (const side of [0, 1]) expect(spawn({ ...kit, midReplay: level === 22 }, side)).toEqual(spawn(study, side));
        expect(supplies(study).map(it => it.id)).toEqual([3387, 4093, 554, 565, 556, 561, 555, 557]);
    }
});

test('equipment and spell roles round-trip without adding weapons', () => {
    const v = kitView(input);
    expect(v.energy).toBe(0);
    expect(v.armed).toBe(false);
    expect(v.foe.weapon).toBe(2417);
    expect(input.foe.weapon).toBe(2415);
    for (const [slot, id] of v.pack!) {
        expect(kitAction({ equip: id, slot })).toEqual({ equip: input.pack![slot - 2][1], slot });
    }
    expect(kitAction({ equip: 4087, slot: 3 })).toEqual({ equip: 2497, slot: 3 });
    expect(kitAction({ cast: 2, component: 1192 })).toEqual({ cast: 2, component: 1190 });
    expect(kitAction({ cast: 2, component: 1592 })).toEqual({ cast: 2, component: 1592 });
});

test('open with charged magic and return control on a two-tile retreat', () => {
    const packets: MobileAction[] = [];
    const next = pressure({ display: 3, cast: 'never', opener: true }, () => ({ cast: 2, component: 1592 }),
        [], a => packets.push(kitAction(a)), { changes: 0 });
    const view = kitView(input);
    expect(kitAction(next(0, view))).toEqual({ cast: 2, component: 1190 });
    expect(packets).toEqual([{ charge: true }, { equip: 3387, slot: 3 }, { equip: 4093, slot: 4 }, { equip: 2415, slot: 2 }]);
    expect(next(1, { ...view, foeZ: 3687 })).toEqual({ cast: 2, component: 1592 });
});

test('Ancient staff uses the learned staff role but equips the real item from its slot', () => {
    const spare = 4675;
    const actual = { ...input, spare, foe: { ...input.foe, weapon: spare },
        pack: [[2, spare, 1], ...input.pack!.slice(1)] };
    const v = kitView(actual);
    expect(v).toEqual(kitView(input));
    expect(kitAction({ equip: 2417, slot: 2 }, spare)).toEqual({ equip: spare, slot: 2 });
    expect(kitAction({ cast: 2, component: 12891 }, spare)).toEqual({ cast: 2, component: 12891 });
    const equipped = kitView({ ...actual, weapon: spare, worn: [spare,2497] } as MobileView);
    expect(equipped.weapon).toBe(2417);
    expect(equipped.worn![0]).toBe(2417);
    expect(actual.pack[0][1]).toBe(spare);
});
