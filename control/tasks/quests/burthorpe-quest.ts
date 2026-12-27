import { continueDialog, travel as travelToDestination, walk, type QuestContext } from './shared';

export type Tile = readonly [x: number, z: number];

export const position = ({ sdk }: QuestContext) => sdk.getState()?.player;
export const travel = (ctx: QuestContext, [x, z]: Tile, near = 4) => walk(ctx, x, z, near);
export const hasItem = ({ sdk }: QuestContext, id: number) => sdk.getInventory().some(item => item.id === id);
export const inTenzingHut = (ctx: QuestContext) => {
    const p = position(ctx);
    if (!p || p.level !== 0) return false;
    const { worldX: x, worldZ: z } = p;
    return (z === 3554 && x >= 2819 && x <= 2821) ||
        ((z === 3555 || z === 3556) && x >= 2819 && x <= 2822) ||
        (z === 3557 && x >= 2820 && x <= 2821);
};

export async function crossAt(ctx: QuestContext, stand: Tile, tile: Tile, id: number | readonly number[], landed: () => boolean,
    options: { choices?: RegExp[]; recovery?: () => Promise<void>; attempts?: number; approached?: () => boolean } = {}) {
    const { sdk } = ctx;
    for (let attempt = 0; !landed() && attempt < (options.attempts ?? 4); attempt++) {
        await options.recovery?.();
        if (sdk.getDialog()?.isOpen) await continueDialog(ctx, options.choices);
        if (landed()) return;
        try {
            if (!options.approached?.()) await travel(ctx, stand, 0);
        } catch (error) {
            if (landed()) return;
            throw error;
        }
        // The walker can activate a door while approaching its interaction tile.
        if (landed()) return;
        const ids = typeof id === 'number' ? [id] : id;
        const level = position(ctx)?.level;
        const loc = (await sdk.scanNearbyLocs(12)).find(entry =>
            entry.x === tile[0] && entry.z === tile[1] && entry.level === level && ids.includes(entry.id));
        if (!loc) {
            await sdk.waitForTicks(1);
            continue;
        }
        const life = position(ctx)?.lifeId;
        const action = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, 1);
        // Troll climbing rocks can return the player to the approach tile
        // after a failed Agility roll. Recheck health before the next climb.
        if (!action.success && action.reason === 'unconfirmed_transition' && (loc.id === 3748 || loc.id === 3790 || loc.id === 3791)) {
            const p = position(ctx);
            if (p && !p.isDead && life !== undefined && p.lifeId === life && p.level === level) {
                if (landed()) return;
                if (p.worldX === stand[0] && p.worldZ === stand[1]) continue;
            }
        }
        if (!action.success && action.reason !== 'cant_reach') throw new Error(action.message);
        if (await sdk.waitForCondition(() => landed() || sdk.getDialog()?.isOpen === true, 5000).catch(() => null)) {
            if (sdk.getDialog()?.isOpen) await continueDialog(ctx, options.choices);
            if (landed()) return;
        }
    }
    if (!landed()) throw new Error('Could not cross the scripted passage at ' + tile.join(', ') + '.');
}

async function crossTenzingGate(ctx: QuestContext, entering: boolean) {
    const { sdk } = ctx;
    const landed = () => {
        const p = position(ctx);
        if (!p || p.level !== 0) return false;
        return entering
            ? p.worldX >= 2821 && p.worldX <= 2823 && p.worldZ >= 3554 && p.worldZ <= 3557
            : p.worldX >= 2825;
    };
    if (landed()) return;
    const east: Tile = [2825, 3555];
    const west: Tile = [2823, 3555];
    const [x, z] = entering ? west : east;
    if (entering) await travel(ctx, [2827, 3555], 0);
    await travel(ctx, entering ? east : west, 0);
    for (let attempt = 0; attempt < 5 && !landed(); attempt++) {
        // Use the fence leaf on this route, then walk across once it has opened.
        const gate = (await sdk.scanNearbyLocs(6)).find(loc => loc.id === 3725 && loc.x === 2824 && loc.z === 3555);
        if (gate) await sdk.sendInteractLoc(gate.x, gate.z, gate.id, 1);
        await sdk.waitForTicks(2);
        const moved = await sdk.sendWalk(x, z, true);
        if (!moved.success) throw new Error(moved.message);
        await sdk.waitForCondition(landed, 3000).catch(() => null);
    }
    if (!landed()) throw new Error('Could not pass the gate outside Tenzing’s hut.');
}

export async function openTenzingHut(ctx: QuestContext) {
    if (inTenzingHut(ctx)) return;
    await crossTenzingGate(ctx, true);
    await crossAt(ctx, [2823, 3555], [2822, 3555], [3745, 1532], () => inTenzingHut(ctx));
}

export async function leaveTenzingHut(ctx: QuestContext) {
    if (inTenzingHut(ctx)) {
        await crossAt(ctx, [2822, 3555], [2822, 3555], [3745, 1532], () => !inTenzingHut(ctx));
    }
    const p = position(ctx);
    if (p?.level === 0 && p.worldX >= 2821 && p.worldX <= 2824 && p.worldZ >= 3553 && p.worldZ <= 3557) {
        await crossTenzingGate(ctx, false);
    }
}


export async function reachDenulth(ctx: QuestContext) {
    const inTent = () => {
        const p = position(ctx);
        return !!p && p.level === 0 && p.worldX >= 2893 && p.worldX <= 2898 && p.worldZ >= 3527 && p.worldZ <= 3530;
    };
    if (!inTent()) {
        await travelToDestination(ctx, 2896, 3531, 0);
        await travel(ctx, [2896, 3530], 0);
    }
    await travel(ctx, [2897, 3529], 1);
}
