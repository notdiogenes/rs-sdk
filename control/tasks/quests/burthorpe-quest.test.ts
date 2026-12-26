import { expect, test } from 'bun:test';
import { crossAt } from './burthorpe-quest';
import type { QuestContext } from './shared';

test.each([true, false])('a walk that crosses the passage does not reopen it (walk success %s)', async success => {
    let crossed = false;
    let scans = 0;
    const ctx = {
        bot: { async walkTo() {
            crossed = true;
            return { success, message: 'The doorway placed the character on the other side.' };
        } },
        sdk: {
            getDialog: () => null,
            getState: () => null,
            async scanNearbyLocs() { scans++; return []; },
        },
    } as unknown as QuestContext;

    await crossAt(ctx, [2905, 3541], [2906, 3543], 3747, () => crossed);
    expect(scans).toBe(0);
});

test.each(['fall', 'changed-life', 'late-landing', 'wrong-tile'])('Troll cliff recovery checks %s', async scenario => {
    const player = { worldX: 2877, worldZ: 3622, level: 0, lifeId: 1, isDead: false };
    let climbs = 0, checks = 0;
    const ctx = {
        bot: { walkTo: async () => ({ success: true }) },
        sdk: {
            getState: () => ({ player }), getDialog: () => null,
            scanNearbyLocs: async () => [{ x: 2878, z: 3622, id: 3791, level: 0 }],
            async sendInteractLoc() {
                climbs++;
                if (scenario === 'changed-life') player.lifeId++;
                if (scenario === 'wrong-tile') player.worldX--;
                if (scenario === 'late-landing' || climbs === 2) player.worldX = 2880;
                return { success: false, reason: 'unconfirmed_transition', message: 'No crossing' };
            },
        },
    } as unknown as QuestContext;
    const crossing = crossAt(ctx, [2877,3622], [2878,3622], 3791, () => player.worldX === 2880,
        { recovery: async () => { checks++; } });
    if (scenario === 'changed-life' || scenario === 'wrong-tile') await expect(crossing).rejects.toThrow('No crossing');
    else await crossing;
    expect(climbs).toBe(scenario === 'fall' ? 2 : 1);
    expect(checks).toBe(climbs);
});
