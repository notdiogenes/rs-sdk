import { expect, test } from 'bun:test';
import { crossMausoleumGate, drezelApproach, leaveMausoleum, priestMeals, drezelRemaining } from './priest-in-peril';
import type { QuestContext } from './shared';

const passages = [
    { direction: 'south', gate: 3444, wall: [3405, 9895], from: [3405, 9906], stand: [3405, 9896], to: [3405, 9894] },
    { direction: 'north', gate: 3444, wall: [3405, 9895], from: [3423, 9891], stand: [3405, 9894], to: [3405, 9895] },
    { direction: 'east', gate: 3445, wall: [3431, 9897], from: [3405, 9894], stand: [3430, 9897], to: [3432, 9897] },
    { direction: 'west', gate: 3445, wall: [3431, 9897], from: [3440, 9894], stand: [3432, 9897], to: [3431, 9897] },
] as const;

for (const {direction, gate, wall, from, stand, to} of passages) {
    test('mausoleum ' + direction + ' approaches from the near side and never reopens after crossing', async () => {
        const player = { worldX: Number(from[0]), worldZ: Number(from[1]), level: 0, isDead: false, lifeId: 1 };
        const actions: number[][] = [];
        const ctx = {
            bot: { walkTo: async (x: number, z: number) => {
                actions.push([x, z]);
                Object.assign(player, {worldX: x, worldZ: z});
                return {success: true};
            } },
            sdk: {
                getState: () => ({player}),
                getDialog: () => null,
                scanNearbyLocs: async () => [{id: gate, x: wall[0], z: wall[1], level: 0}],
                sendInteractLoc: async (x: number, z: number, id: number) => {
                    actions.push([x, z, id]);
                    Object.assign(player, {worldX: to[0], worldZ: to[1]});
                    return {success: true};
                },
                waitForCondition: async (done: () => boolean) => done(),
            },
        } as unknown as QuestContext;
        await crossMausoleumGate(ctx, direction);
        await crossMausoleumGate(ctx, direction);
        expect(actions).toEqual([[...stand], [...wall, gate]]);
    });
}

test('overlapping Drezel on the landing tile uses the cell interior, never the gate', () => {
    expect(drezelApproach(3416,3489)).toEqual([3417,3489]);
    expect(drezelApproach(3417,3489)).toBeUndefined();
});

test('Drezel beside the bed is approached along the entry column without walking onto furniture', () => {
    expect(drezelApproach(3416,3491)).toEqual([3416,3490]);
    expect(drezelApproach(3416,3492)).toEqual([3416,3491]);
    expect(drezelApproach(3416,3488)).toEqual([3416,3489]);
    expect(drezelApproach(3416,3490)).toEqual([3416,3489]);
});

test('a completed Priest route leaves a player on the surface alone', async () => {
    const player = {worldX:3405,worldZ:3506,level:0,lifeId:1,isDead:false};
    await leaveMausoleum({sdk:{getState:()=>({player})}} as unknown as QuestContext);
});

test('the first delivery keeps two mixed meals and leaves space for keys', () => {
    const count = (id: number) => id === 333 ? 1 : id === 2142 ? 9 : 0;
    const meals = priestMeals(count);
    expect(meals.map(m => [m.id, m.count])).toEqual([[333, 1], [2142, 1]]);
    expect(23 + 1 + meals.reduce((n, i) => n + i.count, 0)).toBe(26);
    expect(() => priestMeals(id => id === 385 ? 1 : 0)).toThrow('Missing meals');
});

test('only Drezel’s current dialogue sets the balance due after a partial delivery', () => {
    const line = (tick: number, ...text: string[]) => ({ tick, text, interfaceId: 1 });
    const prior = line(24, 'I need 27 more');
    expect(drezelRemaining([prior, line(27, 'Drezel', 'I need 3', 'more')], 25)).toBe(3);
    expect(drezelRemaining([line(26, 'Bring me fifty Rune Essence so that I can undo the damage')], 25)).toBe(50);
    for (const count of [0, 50, 51]) {
        expect(() => drezelRemaining([prior, line(26, 'I need ' + count + ' more')], 25)).toThrow('balance');
    }
    expect(() => drezelRemaining([prior], 25)).toThrow('balance');
});
