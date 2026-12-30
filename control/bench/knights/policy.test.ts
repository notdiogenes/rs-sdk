import { expect, test } from 'bun:test';
import { Actor, choices, fresh } from './policy';

function fixture() {
    return {
        player: { hp: 99, worldX: 2654, worldZ: 3300 },
        tick: 200,
        gameMessages: [],
        modalInterface: -1,
        inventory: [{ slot: 0, id: 385, count: 1, optionsWithIndex: [{ text: 'Eat', opIndex: 1 }] }],
        nearbyNpcs: [
            {
                name: 'Knight of Ardougne',
                index: 1,
                x: 2655,
                z: 3301,
                optionsWithIndex: [{ opIndex: 3, text: 'Pickpocket' }],
            },
        ],
        nearbyLocs: [
            {
                name: 'Bank booth',
                id: 2,
                x: 2656,
                z: 3285,
                optionsWithIndex: [
                    { text: 'Use', opIndex: 1 },
                    { text: 'Use-quickly', opIndex: 2 },
                ],
            },
        ],
        bank: { isOpen: false, items: [{ slot: 1, id: 385, count: 1000 }] },
    } as unknown as Parameters<typeof choices>[0];
}

test('both booth operations and bank quantities are available', () => {
    const s = fixture();
    expect(
        choices(s)
            .filter((c) => c.kind === 'open')
            .map((c) => c.op),
    ).toEqual([1, 2]);
    expect(choices(s).some((c) => c.kind === 'pick')).toBe(true);
    s.bank.isOpen = true;
    expect(
        choices(s)
            .filter((c) => c.kind === 'withdraw')
            .map((c) => c.amount),
    ).toEqual([1, 5, 10, -1]);
    expect(choices(s).some((c) => c.kind === 'deposit')).toBe(true);
});

test('seeded sampling, online updates, frozen checkpoint', () => {
    const s = fixture(),
        model = fresh(),
        actor = new Actor(model, 72);
    actor.act(s);
    actor.learn(1, 1);
    expect(model.weights.some((w) => w !== 0)).toBe(true);
    const frozen = JSON.stringify(model);
    const a = new Actor(model, 19),
        b = new Actor(JSON.parse(frozen), 19);
    for (let i = 0; i < 100; i++) expect(a.act(s)).toEqual(b.act(s));
    expect(JSON.stringify(model)).toBe(frozen);
});
