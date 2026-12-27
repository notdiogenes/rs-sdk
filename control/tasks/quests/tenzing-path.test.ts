import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import * as shared from './shared';
import { enterTenzingPath } from './tenzing-path';

afterEach(() => mock.restore());

test.each([false, true])('north exit stays inside for each approach until the door lands (first miss=%s)', async miss => {
    const player = { worldX: 2821, worldZ: 3555, level: 0, lifeId: 1 };
    const uses: number[] = [];
    const sdk = {
        getState: () => ({ player }),
        getDialog: () => ({ isOpen: false }),
        scanNearbyLocs: async () => [
            { id: 3746, x: 2820, z: 3557, level: 0 },
            { id: 3730, x: 2817, z: 3562, level: 0 },
        ],
        sendInteractLoc: async (_x: number, _z: number, id: number) => {
            uses.push(id);
            if (id === 3746) {
                expect(player.worldX).toBe(2821);
                expect(player.worldZ).toBe(uses.length === 1 ? 3555 : 3557);
                // Client approach movement still occurs after a missed OPLOC.
                if (miss && uses.length === 1) player.worldZ = 3557;
                else Object.assign(player, { worldX: 2820, worldZ: 3558 });
            } else {
                expect([player.worldX, player.worldZ]).toEqual([2817, 3561]);
                player.worldZ = 3564;
            }
            return { success: true };
        },
        waitForCondition: async (predicate: () => boolean) => predicate(),
    };
    spyOn(shared, 'walk').mockImplementation(async (_ctx, x, z) => {
        // The SDK can detour through the nearby door even for an interior destination.
        if (player.worldZ < 3558) expect([x, z]).toEqual([player.worldX, player.worldZ]);
        if (z === 3561) expect(player.worldZ).toBe(3558);
        Object.assign(player, { worldX: x, worldZ: z });
    });
    await enterTenzingPath({ sdk } as unknown as shared.QuestContext);
    expect(uses).toEqual(miss ? [3746, 3746, 3730] : [3746, 3730]);
    expect(player.worldZ).toBe(3564);
});
