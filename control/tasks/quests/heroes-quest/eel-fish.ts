import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import type { NearbyNpc } from '../../../../sdk/types';
import { readResumedHeroesJournal } from '../heroes-quest';
import { questPhase, type QuestContext } from '../shared';
import { eelDungeon, eelFrame, type EelDungeon } from './eel-entry';
import { exitHeroesEelRoute, onHeroesEelDragonSide } from './eel-gate';
import { eelJournalItems, monitorEelRoute, resolveEelBank } from './eel-kit';
import { canUseHeroesMaze, catchHeroesMazeEel, finishHeroesMaze } from './eel-maze';
import { eelCount, eelHandoff } from './eel-oil';
import { observeHeroesTick } from './quest-credit';
import { freshHeroesState } from './state';

type State = Awaited<ReturnType<typeof freshHeroesState>>;
type Read = () => Promise<State>;
const raw = 2148, cooked = 2149, rod = 1585, bait = 313;
// playerhit_n_melee closes the journal even on a zero. Retry the read on
// the same life without casting again or repeating a committed conversion.
export const readEelPage = readResumedHeroesJournal;

// The journal reads inventory, equipment and bank in descending order of
// progress. Do not take the long trip to a bank for a known carried eel.
export async function locateHeroesEel(ctx: QuestContext, current: Read) {
    const page = await readEelPage(ctx);
    const id = eelJournalItems(page)[0];
    const s = await current();
    if (id !== cooked && id !== raw) {
        if (eelCount(s, cooked) || eelCount(s, raw)) throw new Error('Eel stock disagrees with the journal.');
        return;
    }
    if (eelCount(s, id)) return { id, source: 'held' } as const;
    await exitHeroesEelRoute(ctx);
    await current();
    if (await resolveEelBank(ctx, [id]) !== id || !eelCount(await current(), id))
        throw new Error('Could not retrieve the journal’s lava eel.');
    return { id, source: 'bank' } as const;
}

export async function resupplyHeroesEel(ctx: QuestContext, current: Read, reason: string) {
    const s = await current();
    auditEvent('setback', 'heroes-eel-resupply', { reason, state: auditState(s) });
    // A resupply trip needs another east-to-west crossing. Collect the
    // reachable western key now, before the gate locks behind us.
    if (onHeroesEelDragonSide(s.player) && !eelCount(s, 1590) && !eelCount(s, raw) && !eelCount(s, cooked) &&
        (!eelCount(s, rod) || !eelCount(s, bait)) && s.inventory.length < 28) {
        const { recoverHeroesDustyKey } = await import('./eel-key');
        await recoverHeroesDustyKey(ctx);
        await current();
    }
    await exitHeroesEelRoute(ctx);
    return { next: 'eel-kit', ...eelFrame(await current()) } as const;
}

// fishing_movement_taverley_dungeon_enum. NPC 800 can change position
// without changing its slot. Only Bait is visible on this spot.
const tile = (n: NearbyNpc) => ({ x: n.tileX ?? n.x, z: n.tileZ ?? n.z });
function spot(n: NearbyNpc) {
    const { x, z } = tile(n);
    return n.id === 800 && n.reachable === true &&
        (x === 2894 && z === 9764 || x === 2884 && z === 9765 || x >= 2887 && x <= 2891 && z === 9766) &&
        n.optionsWithIndex.some(o => o.opIndex === 1 && /^bait$/i.test(o.text));
}

async function catchEel(ctx: QuestContext, route: EelDungeon, start: State) {
    const before = eelCount(start, bait), tool = eelCount(start, rod);
    const approach = await route.walk(2889, 9767);
    if (!onHeroesEelDragonSide(approach.player)) throw new Error('Lost the lava fishing approach.');
    let cast: { index: number; x: number; z: number; tick: number } | undefined;
    let partial: number | undefined;
    let searching = false;
    for (;;) {
        const s = await route.maintain();
        const spent = before - eelCount(s, bait), acquired = eelCount(s, raw);
        if (eelCount(s, rod) !== tool || eelCount(s, cooked) || !onHeroesEelDragonSide(s.player))
            throw new Error('Fishing supplies or location changed during a cast.');
        if (acquired || spent) {
            if (cast && acquired === 1 && spent === 1) {
                // A journal click can leave the server's repeating Bait action active.
                const stopped = await ctx.sdk.sendWalk(s.player.worldX, s.player.worldZ, false);
                await route.observe(s.tick);
                if (!stopped.success) continue;
                const settled = await route.current();
                if (eelCount(settled, raw) !== acquired || before - eelCount(settled, bait) !== spent)
                    throw new Error('Fishing balances changed while stopping the cast.');
                auditEvent('milestone', 'heroes-eel-caught', { cast, source: 'taverley', itemId: raw,
                    acquired, spent, ...eelFrame(s), state: auditState(s) });
                return;
            }
            // A split inventory update cannot authorize another cast.
            partial ??= s.tick;
            if (!cast || s.tick >= partial + 6 || acquired > 1 || spent > 1 || spent < 0)
                throw new Error('Unconfirmed lava eel and bait balances.');
            await route.observe(s.tick);
            continue;
        }
        if ((s.skills.find(skill => skill.name === 'Fishing')?.level ?? 0) < 53)
            throw new Error('Need Fishing 53 for a lava eel.');
        if (route.blocked(s)) {
            await route.clear(s);
            if (route.blocked(await route.current())) await route.observe(s.tick);
            continue;
        }
        if (cast) {
            const { index, x, z } = cast;
            const same = s.nearbyNpcs.some(n => n.id === 800 && n.index === index &&
                tile(n).x === x && tile(n).z === z);
            // lavafish.rs2 repeats the roll every four ticks. Leave a
            // productive cast alone, even through a long run of failed rolls.
            if (s.tick < cast.tick + 4 || (same && (s.tick < cast.tick + 12 ||
                s.player.animId === 622 || s.player.animId === 623))) {
                await route.observe(s.tick);
                continue;
            }
            auditEvent('setback', 'heroes-eel-recast', { cast, moved: !same, ...eelFrame(s) });
            cast = undefined;
        }
        const target = s.nearbyNpcs.filter(spot).sort((a, b) => a.distance - b.distance)[0];
        if (!target) {
            if (!searching) questPhase('heroes-eel-spot', eelFrame(s), 'Waiting for a reachable lava eel spot');
            searching = true;
            await route.observe(s.tick);
            continue;
        }
        searching = false;
        cast = { index: target.index, ...tile(target), tick: s.tick };
        const sent = await ctx.sdk.sendInteractNpc(target.index, 1);
        auditEvent('check', 'heroes-eel-cast', { npcId: 800, optionIndex: 1, cast, success: sent.success,
            ...eelFrame(s), state: auditState(s) });
        await route.observe(s.tick);
    }
}

export async function continueHeroesEelFish(ctx: QuestContext) {
    const current = monitorEelRoute(ctx, await freshHeroesState(ctx));
    const start = await current();
    const before = eelCount(start, bait);
    questPhase('heroes-eel-fish', { ...eelFrame(start), state: auditState(start) }, 'Checking lava eel stock and fishing supplies');
    const stock = await locateHeroesEel(ctx, current);
    const source = stock?.source ?? (canUseHeroesMaze(start) ? 'lava-maze' : 'taverley');
    if (!stock) {
        const s = await current();
        if (!eelCount(s, rod) || !eelCount(s, bait)) return resupplyHeroesEel(ctx, current, 'missing rod or bait');
        if (s.inventory.length >= 28 && eelCount(s, bait) > 1)
            return resupplyHeroesEel(ctx, current, 'no slot for a raw eel');
        if (source === 'lava-maze' ? !canUseHeroesMaze(s) : !onHeroesEelDragonSide(s.player))
            throw new Error('Need the Taverley lava eel approach or the Lava Maze web.');
        if ((s.skills.find(skill => skill.name === 'Fishing')?.level ?? 0) < 53)
            throw new Error('Need Fishing 53 for a lava eel.');
        const route = await eelDungeon(ctx, { fishing: true });
        if (source === 'lava-maze') await catchHeroesMazeEel(ctx, route);
        else await catchEel(ctx, route, s);
        await route.current();
    }
    const id = stock?.id ?? raw;
    // Verify the raw or cooked stock against the quest journal before handoff.
    const page = await readEelPage(ctx);
    let observed = await current();
    // The last unit of bait can be consumed just before another fishing cycle
    // queues a native message box. It can arrive while the journal closes.
    while (eelCount(observed, id) && (observed.dialog.isOpen || observed.dialog.isWaiting ||
        observed.modalOpen || observed.modalInterface !== -1)) {
        await ctx.sdk.sendCloseModal();
        await observeHeroesTick(ctx, observed.tick);
        observed = await current();
    }
    if (!eelCount(observed, id)) return resupplyHeroesEel(ctx, current, 'lost eel before handoff');
    const after = source === 'lava-maze' ? await finishHeroesMaze(ctx, observed) : observed;
    const spent = before - eelCount(after, bait);
    if (eelJournalItems(page)[0] !== id || spent !== Number(!stock) ||
        (!stock && (eelCount(after, raw) !== 1 || eelCount(after, rod) !== eelCount(start, rod))))
        throw new Error('Could not verify the lava eel catch and journal.');
    const result = { next: 'eel-cook', ...eelHandoff(after, id, source), spent,
        bait: eelCount(after, bait), rod: eelCount(after, rod) } as const;
    auditEvent('milestone', 'heroes-eel-fish-ready', { ...result, page, state: auditState(after) });
    return result;
}
