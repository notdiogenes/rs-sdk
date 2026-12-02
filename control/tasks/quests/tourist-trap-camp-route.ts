import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { questPhase, travel, walk, type QuestContext } from './shared';

const approaches = [
    { side: 'south', waypoints: [[3298, 3077], [3298, 3063], [3285, 3060], [3273, 3054]] },
    { side: 'west', waypoints: [[3289, 3074], [3280, 3064], [3278, 3054], [3264, 3050]] },
] as const;

export async function travelToTouristTrapCamp(ctx: QuestContext, x: number, z: number, tolerance: number) {
    const initial = ctx.sdk.getState()?.player;
    if (initial?.level === 0 && initial.worldX >= 3278 && initial.worldX < 3328 && initial.worldZ > 3054 && initial.worldZ <= 3116) {
        const lifeId = initial.lifeId;
        const currentPlayer = () => {
            throwIfExecutionAborted();
            const state = ctx.sdk.getState();
            const player = state?.player;
            if (!player || state.inGame === false || player.isDead || player.lifeId !== lifeId || player.level !== 0) {
                throw new Error('Player state changed on the approach to the Tourist Trap mining camp.');
            }
            return player;
        };

        // The long diagonal from (3299, 3075) can point outside Lite's loaded
        // scene. Advance through closer tiles and take the west side if blocked.
        for (const { side, waypoints } of approaches) {
            questPhase('tourist-trap-camp-approach', { side }, `Approaching the mining camp via the ${side} route`);
            try {
                for (const [x, z] of waypoints) {
                    if (currentPlayer().worldZ > z) await walk(ctx, x, z, 1);
                }
                currentPlayer();
                break;
            } catch (error) {
                const player = currentPlayer();
                auditEvent('setback', 'tourist-trap-camp-route-blocked', {
                    side, position: { x: player.worldX, z: player.worldZ }, message: String(error),
                });
                if (side === 'west') throw error;
            }
        }
    }
    await travel(ctx, x, z, tolerance);
}
