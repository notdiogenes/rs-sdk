import { crossAt, position } from './quests/burthorpe-quest';
import type { QuestContext } from './quests/shared';

export function inGnomeStronghold(ctx: QuestContext) {
    const player = position(ctx);
    return !!player && player.worldX >= 2385 && player.worldX <= 2498 && player.worldZ >= 3385 && player.worldZ <= 3525;
}

export async function enterGnomeStronghold(ctx: QuestContext) {
    if (inGnomeStronghold(ctx)) return;
    await crossAt(ctx, [2461, 3382], [2459, 3383], [190, 191], () => inGnomeStronghold(ctx), {
        choices: [/^ok then[.!]?$/i], attempts: 6,
    });
}

export async function leaveGnomeStronghold(ctx: QuestContext) {
    if (!inGnomeStronghold(ctx)) return;
    await crossAt(ctx, [2461, 3385], [2459, 3383], [190, 191], () => !inGnomeStronghold(ctx), { attempts: 6 });
}
