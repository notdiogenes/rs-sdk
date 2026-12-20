import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { miningResources } from '../mining-routes';
import { questPhase, travel } from './quests/shared';

const deposits = {
    limestone: { name: 'Limestone', id: 3211, rocks: [4027, 4028, 4029], sites: [[3372, 3499]] },
    clay: { name: 'Clay', id: 434, rocks: miningResources.clay.rocks, sites: [[2986, 3239], [3178, 3371], [2939, 3286]] },
    copper: { name: 'Copper ore', id: 436, rocks: miningResources.copper.rocks, sites: [[2978, 3246], [3285, 3365], [3298, 3316]] },
    tin: { name: 'Tin ore', id: 438, rocks: miningResources.tin.rocks, sites: [[2984, 3237], [3285, 3365], [3174, 3365]] },
    iron: { name: 'Iron ore', id: 440, rocks: miningResources.iron.rocks,
        sites: [[3286, 3368], [3178, 3371], [2904, 3354], [2970, 3239], [2603, 3234], [3303, 3301]] },
    coal: { name: 'Coal', id: 453, rocks: miningResources.coal.rocks,
        sites: [[3237, 3165], [3088, 3432], [2910, 3364], [2604, 3224], [3303, 3301]] },
    adamantite: { name: 'Adamantite ore', id: 449, rocks: miningResources.adamantite.rocks,
        sites: [[3242, 3164], [3299, 3317]] },
} as const;

export async function gatherOre(ctx: ScriptContext, ore: keyof typeof deposits, target = 1, stop = () => false,
    routing?: { nearbyOre?: keyof typeof deposits; preferredArea?: readonly [number, number]; avoidCombat?: boolean }) {
    const { bot, sdk } = ctx;
    const { name, id, rocks, sites } = deposits[ore];
    const count = () => countItems(sdk.getInventory(), id);
    const held = () => count() >= target || stop();
    if (held()) return;
    const life = sdk.getState()?.player?.lifeId;
    // A scan, path check or UI update can resolve on the same tick as a death.
    function livingPlayer() {
        const player = sdk.getState()?.player;
        if (!player || player.isDead || player.hp <= 0 || player.lifeId !== life) {
            throw new Error(`Lost player while looking for ${name}.`);
        }
        return player;
    }
    const rockIds: readonly number[] = rocks;
    let feedback = 'No reachable active rock';
    const start = sdk.getState()?.player;
    const distance = ([x, z]: readonly [number, number], [ox, oz]: readonly [number, number]) =>
        Math.max(Math.abs(x - ox), Math.abs(z - oz));
    const nearbySites = routing?.nearbyOre && deposits[routing.nearbyOre].sites;
    const shared = (site: readonly [number, number]) => nearbySites && nearbySites.some(other => distance(site, other) <= 12);
    const origin = routing?.preferredArea ?? (start && [start.worldX, start.worldZ] as const);
    const orderedSites = routing && origin ? [...sites].sort((a, b) =>
        Number(!!shared(b)) - Number(!!shared(a)) ||
        distance(a, origin) - distance(b, origin)) : sites;
    function attacked() {
        if (!routing?.avoidCombat || !livingPlayer().combat?.inCombat) return false;
        feedback = 'Under attack at mining site';
        return true;
    }
    for (const [x, z] of orderedSites) {
        if (held()) return;
        livingPlayer();
        questPhase('gather-ore', { ore: name, x, z }, `Looking for ${name.toLowerCase()} rocks near (${x}, ${z})`);
        try {
            await travel(ctx, x, z, 3);
        } catch (error) {
            livingPlayer();
            if (!(error instanceof Error)) throw error;
            feedback = error.message;
            auditEvent('setback', 'gather-ore-site-unreachable', { ore: name, x, z, message: feedback });
            continue;
        }

        // Reconsider the site only after a gap in actual ore gains. A full load
        // can take much longer than this even with active rocks beside us.
        const idleTicks = 120;
        let lastGain = sdk.getState()?.tick ?? 0;
        let best = count();
        const attempted = new Map<string, number>();
        const key = (rock: { x: number; z: number }) => `${rock.x},${rock.z}`;
        mining: while (!held()) {
            livingPlayer();
            if (attacked()) break;
            const tick = sdk.getState()?.tick;
            if (tick === undefined) break;
            const carried = count();
            if (carried > best) {
                best = carried;
                lastGain = tick;
            } else if (tick - lastGain >= idleTicks) break;
            const candidates = (await sdk.scanNearbyLocs(10)).filter(rock => rockIds.includes(rock.id) && rock.reachable !== false)
                .sort((a, b) => (attempted.get(key(a)) ?? -1) - (attempted.get(key(b)) ?? -1) || a.distance - b.distance);
            const player = livingPlayer();
            if (held()) break;
            if (attacked()) break;
            const rock = candidates[0];
            if (rock) {
                const tile = key(rock);
                attempted.set(tile, tick);
                const sides: [number, number][] = [[rock.x + 1, rock.z], [rock.x - 1, rock.z], [rock.x, rock.z + 1], [rock.x, rock.z - 1]];
                const distance = ([sx, sz]: [number, number]) => Math.abs(sx - player.worldX) + Math.abs(sz - player.worldZ);
                for (const [sx, sz] of sides.sort((a, b) => distance(a) - distance(b))) {
                    if (distance([sx, sz])) {
                        const reachable = await sdk.canRouteToTile(player.level, player.worldX, player.worldZ, sx, sz, 50);
                        livingPlayer();
                        if (held() || attacked()) break mining;
                        if (!reachable) continue;
                        const moved = await bot.walkTo(sx, sz, 0, { timeout: 5_000 });
                        livingPlayer();
                        if (held()) break mining;
                        if (!moved.success) continue;
                    }
                    const live = (await sdk.scanNearbyLocs(5)).find(candidate => key(candidate) === tile && rockIds.includes(candidate.id));
                    livingPlayer();
                    if (held() || attacked()) break mining;
                    if (!live) {
                        feedback = `Rock (${tile}) was depleted before the mining action`;
                    } else {
                        // A low-level swing can still award ore after nine seconds.
                        // Use the SDK observation window and recheck the goal before every retry.
                        const mined = await bot.mineRock(live);
                        livingPlayer();
                        feedback = `${mined.message} at rock (${tile})`;
                    }
                    break;
                }
            }
            if (!held()) await sdk.waitForTicks(3);
        }
        if (held()) {
            if (count() >= target) auditEvent('milestone', 'gather-ore-mined', { ore: name, id, x, z, carried: count() });
            return;
        }
        auditEvent('setback', 'gather-ore-site-exhausted', { ore: name, x, z, carried: count(), target, message: feedback });
    }
    throw new Error(`Could not gather ${name} at the mapped sites. Last mining outcome: ${feedback}.`);
}
