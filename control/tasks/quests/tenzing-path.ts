import { crossAt, inTenzingHut, leaveTenzingHut, openTenzingHut, position } from './burthorpe-quest';
import type { QuestContext } from './shared';

/** The scouted path above Tenzing's hut avoids the throwers below the shelf. */
export function onSecretPath(ctx: QuestContext) {
    const p = position(ctx);
    if (!p || p.level !== 0) return false;
    const { worldX: x, worldZ: z } = p;
    if (z >= 3563 && z <= 3588) return x >= 2816 && x <= 2820;
    if (z >= 3589 && z <= 3595) {
        const [min, max] = [[2818, 2824], [2821, 2826], [2823, 2828], [2824, 2829], [2826, 2830],
            [2828, 2831], [2830, 2832]][z - 3589]!;
        return x >= min! && x <= max!;
    }
    return z >= 3596 && z <= 3611 && x >= 2830 && x <= 2881 &&
        (z >= 3607 || z - x >= 761 || x + z >= 6478);
}

export async function enterTenzingPath(ctx: QuestContext) {
    const z = () => position(ctx)?.worldZ ?? 0;
    if (!onSecretPath(ctx)) {
        if (z() < 3558 || (position(ctx)?.worldX ?? 0) > 2821) await openTenzingHut(ctx);
        if (inTenzingHut(ctx)) {
            // The hut is already in range. Walking to a fixed tile can open
            // the door and then walk back inside, including on a retry.
            await crossAt(ctx, [2820, 3557], [2820, 3557], [3746, 1532], () => z() >= 3558, {
                approached: () => inTenzingHut(ctx),
            });
        }
        await crossAt(ctx, [2817, 3561], [2817, 3562], 3730, () => z() >= 3564);
    }
    if (!onSecretPath(ctx)) throw new Error('Could not confirm the north side of the stile.');
}

export async function leaveTenzingPath(ctx: QuestContext) {
    if (onSecretPath(ctx)) {
        await crossAt(ctx, [2817, 3564], [2817, 3562], 3730, () => (position(ctx)?.worldZ ?? Infinity) <= 3561);
    }
    const ground = position(ctx);
    if (ground?.level === 0 && ground.worldX >= 2814 && ground.worldX <= 2820 &&
        ground.worldZ >= 3558 && ground.worldZ <= 3562) {
        await crossAt(ctx, [2820, 3558], [2820, 3557], [3746, 1532], () => inTenzingHut(ctx));
    }
    await leaveTenzingHut(ctx);
}
