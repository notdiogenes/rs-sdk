import { changeFloor, travel, walk, type QuestContext } from './shared';

const stairs = [3103, 3159] as const;
export const towerHatch = [3104, 3162] as const;

function upperFloor(ctx: QuestContext) {
    const player = ctx.sdk.getState()?.player;
    return player && Math.max(Math.abs(player.worldX - stairs[0]), Math.abs(player.worldZ - stairs[1])) <= 10
        ? player.level : 0;
}

export async function leaveWizardsTower(ctx: QuestContext) {
    const player = ctx.sdk.getState()?.player;
    if (player && Math.max(Math.abs(player.worldX - 3103), Math.abs(player.worldZ - 9576)) <= 12) {
        await walk(ctx, 3104, 9576, 3);
        await changeFloor(ctx, 'up', 3103, 9576, 2);
        return;
    }
    for (let floor = upperFloor(ctx); floor > 0; floor--) {
        await walk(ctx, ...stairs, 3);
        await changeFloor(ctx, 'down', ...stairs, 2);
    }
}

export async function climbWizardsTower(ctx: QuestContext) {
    const floor = upperFloor(ctx);
    for (let level = floor; level < 2; level++) {
        if (level === 0) await travel(ctx, 3107, 3162, 0);
        else await walk(ctx, ...stairs, 3);
        await changeFloor(ctx, 'up', ...stairs, 2);
    }
}
