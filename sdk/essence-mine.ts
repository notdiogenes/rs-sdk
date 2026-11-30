import { throwIfExecutionAborted } from './execution-context';
import type { BotSDK } from './index';
import type { ActionResult, BotWorldState } from './types';

export const insideEssenceMine = ({ x, z }: { x: number; z: number }) =>
    Math.floor(x / 64) === 45 && Math.floor(z / 64) === 75;

export async function exitEssenceMine(sdk: Pick<BotSDK, 'getState' | 'scanNearbyLocs' | 'sendInteractLoc' | 'waitForCondition'>): Promise<ActionResult> {
    const initial = sdk.getState()?.player;
    if (!initial || initial.isDead) return { success: false, message: 'Could not read the bot’s position in the essence mine.' };
    const stillInMine = (state: BotWorldState | null | undefined) => !!state?.player &&
        insideEssenceMine({ x: state.player.worldX, z: state.player.worldZ });
    if (!stillInMine(sdk.getState())) return { success: true, message: 'The bot is outside the essence mine.' };
    const isLive = (state: BotWorldState | null | undefined) => state?.inGame && !!state.player && !state.player.isDead &&
        (initial.lifeId === undefined || state.player.lifeId === initial.lifeId);
    const portals = (await sdk.scanNearbyLocs(36))
        .filter(loc => loc.id === 2492 && loc.level === initial.level && loc.reachable !== false)
        .sort((a, b) => a.distance - b.distance);
    for (const portal of portals) {
        const option = portal.optionsWithIndex[0];
        if (!option) continue;
        const state = sdk.getState();
        if (!isLive(state)) return { success: false, message: 'Player state changed before using the essence mine portal.' };
        if (!stillInMine(state)) return { success: true, message: 'The bot is outside the essence mine.' };
        const dispatch = await sdk.sendInteractLoc(portal.x, portal.z, portal.id, option.opIndex);
        if (!dispatch.success) continue;
        try {
            await sdk.waitForCondition(next => !!isLive(next) && !stillInMine(next), 12_000);
            return { success: true, message: 'Essence mine exit confirmed.' };
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            return { success: false, message: 'Could not confirm that the essence mine portal returned the bot outside.' };
        }
    }
    return { success: false, message: 'No reachable exit portal was found in the essence mine.' };
}
