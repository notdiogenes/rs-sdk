import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { miningResources } from '../mining-routes';
import { trainSmithingWithIron } from './mithril-smithing-training';

const ironOre = 440;
const ironBar = 2351;
const hammer = 2347;
const runePickaxe = 1275;
const success = { success: true, message: 'Observed' };

test.each([1, 0])('Smithing training uses a partial bank batch before mining (stock: %d)', async bankedOre => {
    const bank = new Map([[ironOre, bankedOre], [hammer, 1], [runePickaxe, 1]]);
    const pack = new Map<number, number>();
    const entries = (items: ReadonlyMap<number, number>) => [...items.entries()]
        .filter(([, count]) => count > 0)
        .map(([id, count]) => ({ id, count, slot: id }));
    let xp = 32_110;
    let banking = false;
    let mined = 0;
    const withdrawals: number[][] = [];
    const adjust = (items: Map<number, number>, id: number, amount: number) =>
        items.set(id, (items.get(id) ?? 0) + amount);
    const ctx = {
        sdk: {
            getState: () => ({
                inGame: true, player: { lifeId: 1, worldX: 2970 },
                bank: { isOpen: banking, items: entries(bank) },
            }),
            getInventory: () => entries(pack),
            getSkill: (name: string) => name === 'Mining' ? { level: 41 }
                : { level: xp >= 32_619 ? 50 : 49, experience: xp },
            scanNearbyLocs: async () => [
                { id: 2781, x: 2975, z: 3368 },
                { id: miningResources.iron.rocks[0] },
            ],
            sendUseItemOnLoc: async () => {
                expect(banking).toBe(false);
                adjust(pack, ironOre, -1);
                adjust(pack, ironBar, 1);
                xp += 312.5;
                return success;
            },
            waitForCondition: async (confirm: (snapshot: { inventory: ReturnType<typeof entries> }) => boolean) => {
                expect(confirm({ inventory: entries(pack) })).toBe(true);
            },
        },
        bot: {
            dismissBlockingUI: async () => {},
            mineRock: async () => {
                expect(banking).toBe(false);
                expect(pack.get(runePickaxe)).toBe(1);
                mined++;
                adjust(pack, ironOre, 1);
                return success;
            },
            smithAtAnvil: async () => {
                expect(banking).toBe(false);
                expect(pack.get(hammer)).toBe(1);
                adjust(pack, ironBar, -1);
                xp += 625;
                return success;
            },
        },
    } as unknown as ScriptContext;

    await trainSmithingWithIron(ctx, {
        openBank: async () => { banking = true; },
        closeBank: async () => { banking = false; },
        depositAll: async () => {
            expect(banking).toBe(true);
            for (const [id, count] of pack) adjust(bank, id, count);
            pack.clear();
        },
        withdraw: async (id, amount) => {
            expect(banking).toBe(true);
            expect(bank.get(id)).toBeGreaterThanOrEqual(amount);
            withdrawals.push([id, amount]);
            adjust(bank, id, -amount);
            adjust(pack, id, amount);
        },
        walk: async () => {},
    });

    expect(mined).toBe(bankedOre ? 0 : 5);
    expect(withdrawals).toEqual([[bankedOre ? ironOre : runePickaxe, 1], [hammer, 1], [ironBar, 1]]);
    expect(xp).toBeGreaterThanOrEqual(32_619);
    expect(banking).toBe(true);
});
