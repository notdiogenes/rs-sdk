import { crossAt, position } from './quests/burthorpe-quest';
import type { QuestContext } from './quests/shared';

export function inGnomeStronghold(ctx: QuestContext) {
    const player = position(ctx);
    return !!player && player.worldX >= 2385 && player.worldX <= 2498 && player.worldZ >= 3385 && player.worldZ <= 3525;
}

export async function enterGnomeStronghold(ctx: QuestContext) {
    if (inGnomeStronghold(ctx)) return;
    const approach = { x: 2461, z: 3382, level: 0 };
    const travelled = await ctx.bot.travelTo(approach, { tolerance: 4 });
    if (inGnomeStronghold(ctx)) return;
    if (!travelled.success) throw new Error(travelled.message);
    await crossAt(ctx, [approach.x, approach.z], [2459, 3383], [190, 191], () => inGnomeStronghold(ctx), {
        choices: [/^ok then[.!]?$/i], attempts: 6,
    });
}

export async function leaveGnomeStronghold(ctx: QuestContext) {
    if (!inGnomeStronghold(ctx)) return;
    await crossAt(ctx, [2461, 3385], [2459, 3383], [190, 191], () => !inGnomeStronghold(ctx), { attempts: 6 });
}
