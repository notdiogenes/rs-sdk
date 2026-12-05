import { expect, test } from 'bun:test';
import type { QuestContext } from './shared';
import { ensureQuestCoins } from './quest-world-supplies';

test('persistent quest coin earning revisits a source after a dry pass', async () => {
    const first = [2614, 3318] as const;
    const player = { worldX: 2614, worldZ: 3318, level: 0, lifeId: 1, hp: 90 };
    const npc = { index: 42, name: 'Man', distance: 1, optionsWithIndex: [{ text: 'Pickpocket' }] };
    let firstVisits = 0;
    let coins = 0;
    let tick = 0;
    const state = () => ({ player, tick });
    const ctx = {
        sdk: {
            getState: state,
            countInventoryItems: () => coins,
            getInventory: () => coins ? [{ name: 'Coins', id: 995, count: coins }] : [],
            getBankItems: () => [],
            isBankOpen: () => true,
            getNearbyNpcs: () => firstVisits === 2 ? [npc] : [],
            waitForTicks: async (count: number) => { tick += count; return state(); },
        },
        bot: {
            async travelTo({ x, z }: { x: number; z: number }) {
                if (x === first[0] && z === first[1]) firstVisits++;
                return { success: true, message: 'Arrived' };
            },
            openBank: async () => ({ success: true }),
            closeBank: async () => ({ success: true }),
            async pickpocketNpc() {
                coins += 3;
                return { success: true, message: 'Earned three coins' };
            },
        },
    } as unknown as QuestContext;

    await ensureQuestCoins(ctx, 6, { bank: [2616, 3334] }, [first], { revisitSources: true });

    expect(firstVisits).toBe(2);
    expect(coins).toBe(6);
    expect(tick).toBeGreaterThan(12 * 3);
});
