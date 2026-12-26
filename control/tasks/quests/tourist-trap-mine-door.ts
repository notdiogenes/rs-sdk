import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { QuestContext } from './shared';

const mineDoors = {
    enter: { approach: [3301, 3033], door: [3301, 3036], ids: [2675, 2676], landing: [3278, 9426] },
    exit: { approach: [3278, 9428], door: [3278, 9426], ids: [2690, 2691], landing: [3301, 3036] },
} as const;

export async function crossTouristTrapMineDoor({ bot, sdk }: QuestContext, direction: keyof typeof mineDoors) {
    const { approach, door, ids, landing } = mineDoors[direction];
    const life = sdk.getState()?.player?.lifeId;
    const player = () => {
        throwIfExecutionAborted();
        const state = sdk.getState();
        const current = state?.player;
        if (!current || state.inGame === false || current.isDead || current.lifeId !== life) {
            throw new Error('Player state changed at the Tourist Trap mine door.');
        }
        return current;
    };
    const distance = ([x, z]: readonly [number, number]) => {
        const current = player();
        return current.level === 0 ? Math.max(Math.abs(x - current.worldX), Math.abs(z - current.worldZ)) : Infinity;
    };
    const arrived = () => distance(landing) <= 4;
    const observe = async (condition: () => boolean, timeout: number) => {
        if (condition()) return true;
        try {
            await sdk.waitForCondition(condition, timeout);
        } catch {
            player();
        }
        return condition();
    };

    // A normal route can open this loc automatically. Check the landing even
    // when it reports that its original waypoint is no longer reachable.
    if (!arrived() && distance(door) > 4) {
        const nearDoor = () => arrived() || distance(door) <= 4;
        const [approachX, approachZ] = approach;
        if (distance(approach) <= 20) {
            await sdk.sendWalk(approachX, approachZ);
            await observe(nearDoor, 5000);
        }
        if (!nearDoor()) {
            try {
                if (direction === 'exit') {
                    // The guard's room is separated from the exit corridor. The
                    // shorter diagonal through its north bend clips the wall.
                    const bend = await bot.walkTo(3278, 9458, 0);
                    if (!bend.success && !nearDoor()) throw new Error(bend.message);
                }
                if (!nearDoor()) {
                    const result = await bot.walkTo(approachX, approachZ, 1);
                    if (!result.success && !nearDoor()) throw new Error(result.message);
                }
            } catch (error) {
                if (!arrived()) throw error;
            }
        }
    }

    for (const id of ids) {
        if (arrived()) break;
        const locs = await sdk.scanNearbyLocs(8);
        if (arrived()) break;
        const target = locs.find(loc => loc.id === id && loc.level === 0 && loc.reachable !== false &&
            Math.max(Math.abs(loc.x - door[0]), Math.abs(loc.z - door[1])) <= 1);
        const open = target?.optionsWithIndex.find(option => /^open$/i.test(option.text));
        if (!target || !open) {
            await sdk.waitForTicks(2);
            continue;
        }
        await sdk.sendInteractLoc(target.x, target.z, target.id, open.opIndex);
        if (await observe(arrived, 8000)) break;
    }

    if (!arrived()) throw new Error(`Could not ${direction} the Tourist Trap mine through the door.`);
    const { worldX: x, worldZ: z, level } = player();
    auditEvent('check', 'tourist-trap-mine-crossing', { outcome: 'complete', direction, position: { x, z, level } });
}

// The client's Walk through operation routes to the cave wall itself. Forcing a
// one-tile walk first can stall against the mercenaries after the pineapple.
export async function approachTouristTrapCave({ bot, sdk }: QuestContext, direction: 'enter' | 'return', crossed: () => boolean) {
    const entering = direction === 'enter';
    const wallX = entering ? 3281 : 3283;
    const standX = entering ? 3279 : 3285;
    const player = sdk.getState()?.player;
    if (!player || player.isDead || player.level !== 0) throw new Error('No living player at the mining cave.');
    if (Math.max(Math.abs(player.worldX - wallX), Math.abs(player.worldZ - 9415)) > 4) {
        const walk = await bot.walkTo(standX, 9415, 1);
        if (crossed()) return;
        if (!walk.success) throw new Error(walk.message);
    }
    throwIfExecutionAborted();
    const locs = await sdk.scanNearbyLocs(6);
    const leaf = (id: number, z: number) => locs.find(loc =>
        loc.id === id && loc.x === wallX && loc.z === z && loc.level === 0);
    return leaf(entering ? 2699 : 2698, 9415) ?? leaf(entering ? 2698 : 2699, 9414);
}
