import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { componentAt } from '../../../../sdk/navgrid/reach';
import type { QuestContext } from '../shared';
import { eelDungeon, eelFrame, type EelDungeon } from './eel-entry';
import { eelCount } from './eel-oil';
import { freshHeroesState, visibleHeroesPlayer } from './state';

type State = Awaited<ReturnType<typeof freshHeroesState>>;
const frame = (s: State) => ({ ...eelFrame(s), state: auditState(s) });
const at = (s: State, x: number, z: number) =>
    s.player.level === 0 && s.player.worldX === x && s.player.worldZ === z;
const west = 3029, east = 3031, webZ = 3852;
const ready = (s: State) => eelCount(s, 946) === 1 && s.equipment.some(i => i.slot === 5 && i.id === 1540);

// Only use this alternative for a player already at the Lava Maze. Never
// send an ordinary Taverley start through the Wilderness to acquire a key.
export function canUseHeroesMaze(s: State) {
    return at(s, west, webZ) && ready(s) && eelCount(s, 1585) === 1 && eelCount(s, 313) > 0 &&
        !eelCount(s, 2148) && !eelCount(s, 2149) && (s.inventory.length < 28 || eelCount(s, 313) === 1);
}

export function insideHeroesMaze(s: State) {
    const { worldX: x, worldZ: z, level } = s.player;
    return level === 0 && x >= 3030 && x <= 3071 && z >= 3838 && z <= 3858 &&
        (at(s, 3030, webZ) || componentAt(0, x, z) === componentAt(0, east, webZ));
}

// m47_60 (22,12). web.rs2 changes 733 to walkable 734 for 100 ticks.
// A failed cut or a successful packet alone says nothing about passage.
async function crossWeb(ctx: QuestContext, route: EelDungeon, inbound: boolean) {
    const { sdk } = ctx;
    const from = inbound ? west : east, to = inbound ? east : west;
    let pending: { id: number; tick: number } | undefined;
    let triedWorn = false;
    for (;;) {
        const s = await route.maintain();
        if (!ready(s)) throw new Error('Lost the knife or shield at the Lava Maze web.');
        if (at(s, to, webZ)) {
            if (!pending || pending.id !== 734 || pending.tick >= s.tick)
                throw new Error('Unconfirmed Lava Maze crossing.');
            auditEvent('milestone', 'heroes-eel-web-through', { inbound, dispatch: pending.tick, ...frame(s) });
            return;
        }
        if (!at(s, from, webZ) && !at(s, 3030, webZ)) throw new Error('Lost the Lava Maze web approach.');
        if (route.blocked(s)) {
            await route.clear(s);
            await route.observe(s.tick);
            continue;
        }
        const web = (await sdk.scanNearbyLocs(3)).find(l => l.level === 0 && l.x === 3030 && l.z === webZ &&
            (l.id === 734 || l.id === 733 && l.reachable === true &&
                l.optionsWithIndex.some(o => o.opIndex === 1 && /^slash$/i.test(o.text))));
        if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
        const before = await route.current();
        if (before.tick !== s.tick || route.blocked(before)) continue;
        if (!web || pending?.id === web.id && before.tick < pending.tick + 5) {
            await route.observe(before.tick);
            continue;
        }
        pending = { id: web.id, tick: before.tick };
        if (web.id === 734) {
            const sent = await sdk.sendWalk(to, webZ);
            auditEvent('check', 'heroes-eel-web-walk', { inbound, id: web.id, x: to, z: webZ,
                success: sent.success, ...frame(before) });
        } else {
            // Slash checks the equipped right hand. A carried knife needs
            // explicit item-on-location use when no equipped option works.
            const worn = !triedWorn && before.equipment.some(i => i.slot === 3);
            const knife = before.inventory.find(i => i.id === 946);
            if (!knife) throw new Error('Missing knife before the Lava Maze web.');
            const sent = worn ? await sdk.sendInteractLoc(web.x, web.z, web.id, 1) :
                await sdk.sendUseItemOnLoc(knife.slot, web.x, web.z, web.id);
            triedWorn = true;
            auditEvent('check', 'heroes-eel-web-cut', { inbound, id: web.id, x: web.x, z: web.z,
                itemSlot: worn ? undefined : knife.slot, success: sent.success, ...frame(before) });
        }
        await route.observe(before.tick);
    }
}

export async function leaveHeroesMaze(ctx: QuestContext) {
    const route = await eelDungeon(ctx, { exiting: true });
    const s = await route.current();
    if (!insideHeroesMaze(s) || !ready(s)) throw new Error('Missing Lava Maze return route.');
    if (!at(s, 3030, webZ)) await route.walk(east, webZ);
    await crossWeb(ctx, route, false);
}

// m47_60 places aggressive Black Knight 179 on the west web landing.
// Leave by the southwest path to m47_59 (7,49). login_logout/logout.rs2
// holds logout for 16 ticks after combat, including attacks with zero damage.
export async function finishHeroesMaze(ctx: QuestContext, returned: State) {
    if (!at(returned, west, webZ) || eelCount(returned, 2148) !== 1 || !ready(returned))
        throw new Error('Missing the Lava Maze catch at the western landing.');
    const route = await eelDungeon(ctx, { exiting: true });
    const x = 3015, z = 3825;
    auditEvent('check', 'heroes-eel-maze-retreat', { x, z, ...frame(returned) });
    await route.walk(x, z);
    let since: number | undefined, previous: number | undefined;
    for (;;) {
        const s = await route.maintain();
        if (!at(s, x, z) || !ready(s) || s.player.lifeId !== returned.player.lifeId ||
            eelCount(s, 2148) !== 1 || eelCount(s, 1585) !== 1 || eelCount(s, 313) !== eelCount(returned, 313))
            throw new Error('Lost the Lava Maze return tile or fishing supplies.');
        const { inCombat, lastDamageTick } = s.player.combat;
        if (route.blocked(s) || inCombat || previous === undefined || s.tick !== previous + 1 ||
            lastDamageTick >= (since ?? s.tick)) since = undefined;
        previous = s.tick;
        if (route.blocked(s)) {
            await route.clear(s);
        } else if (!inCombat && lastDamageTick < s.tick) {
            since ??= s.tick;
            auditEvent('check', 'heroes-eel-maze-clear', { since, lastDamageTick, ...frame(s) });
            if (s.tick - since >= 16) return s;
        }
        await route.observe(s.tick);
    }
}

async function approach(ctx: QuestContext, route: EelDungeon) {
    await crossWeb(ctx, route, true);
    await route.walk(3070, 3838);
    for (;;) {
        const s = await route.maintain();
        if (!at(s, 3070, 3838) || !ready(s) || eelCount(s, 1585) !== 1 || !eelCount(s, 313))
            throw new Error('Lost the Lava Maze fishing approach or supplies.');
        if (route.blocked(s)) {
            await route.clear(s);
            await route.observe(s.tick);
            continue;
        }
        const spot = (await ctx.sdk.scanNearbyLocs(3)).find(l => l.id === 2630 && l.level === 0 &&
            l.x === 3070 && l.z === 3839 && l.reachable === true &&
            l.optionsWithIndex.some(o => o.opIndex === 1 && /^bait$/i.test(o.text)));
        if (!visibleHeroesPlayer(ctx.sdk.getState()) || ctx.sdk.getStateAge() >= 2000) continue;
        const current = await route.current();
        if (current.tick !== s.tick || route.blocked(current)) continue;
        if (!spot) throw new Error('No reachable Bait option at the Lava Maze fishing spot.');
        return current;
    }
}

export async function catchHeroesMazeEel(ctx: QuestContext, route: EelDungeon) {
    // Verify the real return journey before committing a bait. The static
    // web tile splits the navigation grid even when the live web is open.
    const site = await approach(ctx, route);
    auditEvent('check', 'heroes-eel-maze-site', { id: 2630, x: 3070, z: 3839, optionIndex: 1, ...frame(site) });
    await leaveHeroesMaze(ctx);
    const start = await approach(ctx, route);
    const bait = eelCount(start, 313);
    let cast: { x: number; z: number; tick: number } | undefined;
    let partial: number | undefined;
    for (;;) {
        const s = await route.maintain();
        if (!at(s, 3070, 3838) || !ready(s) || eelCount(s, 1585) !== 1 || eelCount(s, 2149))
            throw new Error('Lava Maze fishing supplies or location changed.');
        const spent = bait - eelCount(s, 313), acquired = eelCount(s, 2148);
        if (cast && acquired === 1 && spent === 1) {
            auditEvent('milestone', 'heroes-eel-caught', { cast, source: 'lava-maze', itemId: 2148,
                acquired, spent, ...frame(s) });
            // Walking cancels the repeating location action immediately.
            await leaveHeroesMaze(ctx);
            return;
        }
        if (spent || acquired) {
            partial ??= s.tick;
            if (!cast || s.tick >= partial + 6 || acquired > 1 || spent > 1 || spent < 0)
                throw new Error('Unconfirmed Lava Maze eel and bait balances.');
        } else if (route.blocked(s)) {
            await route.clear(s);
        } else if (!cast || s.tick >= cast.tick + 12 && s.player.animId !== 622 && s.player.animId !== 623) {
            if (partial !== undefined) throw new Error('Lost a partially observed Lava Maze catch.');
            if ((s.skills.find(v => v.name === 'Fishing')?.level ?? 0) < 53)
                throw new Error('Need Fishing 53 for a lava eel.');
            cast = { x: 3070, z: 3839, tick: s.tick };
            const sent = await ctx.sdk.sendInteractLoc(cast.x, cast.z, 2630, 1);
            auditEvent('check', 'heroes-eel-cast', { locId: 2630, optionIndex: 1, cast, success: sent.success,
                ...frame(s) });
        }
        await route.observe(s.tick);
    }
}
