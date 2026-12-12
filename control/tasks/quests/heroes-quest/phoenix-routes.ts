import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { travel, walk, type QuestContext } from '../shared';
import { freshHeroesState } from './state';

type State = Awaited<ReturnType<typeof freshHeroesState>>;
type Tile = readonly [number, number];
export const phoenixCount = (s: State, id: number) => countItems(s.inventory, id);
export const phoenixTick = (ctx: QuestContext, tick: number) => executionWait<void>(resolve =>
    ctx.sdk.onStateUpdate(s => { if (!s.inGame || s.player?.isDead || s.tick > tick) resolve(); }));
export const phoenixTile = (s: State) => [s.player.worldX, s.player.worldZ, s.player.level] as const;
const at = (s: State, t: Tile) => s.player.level === 0 && s.player.worldX === t[0] && s.player.worldZ === t[1];
export async function phoenixReader(ctx: QuestContext, protectedIds = [1583, 2149, 1586, 1577, 1579]) {
    const entry = await freshHeroesState(ctx);
    const saved = protectedIds.map(id => [id, phoenixCount(entry, id)] as const);
    return async () => {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== entry.questPoints ||
            s.player.lifeId !== entry.player.lifeId || s.player.level !== 0)
            throw new Error('Phoenix route requires the same life, floor and Heroes’ Quest.');
        for (const [id, amount] of saved)
            if (phoenixCount(s, id) < amount) throw new Error('Lost Phoenix objective ' + id);
        return s;
    };
}

type Read = Awaited<ReturnType<typeof phoenixReader>>;
type Passage = { id: number; loc: Tile; outside: Tile; inside: Tile };
const kitchen: Passage = { id: 2628, loc: [2788, 3189], outside: [2788, 3189], inside: [2788, 3190] };
const panel: Passage = { id: 2629, loc: [2787, 3190], outside: [2787, 3190], inside: [2786, 3190] };
const side: Passage = { id: 2622, loc: [2781, 3197], outside: [2781, 3196], inside: [2781, 3197] };
const cellar: Passage = { id: 1754, loc: [3244, 3383], outside: [3244, 3382], inside: [3244, 9782] };
const exit: Passage = { ...cellar, id: 2405, loc: [3244, 9783] };
const inner: Passage = { id: 2397, loc: [3247, 9779], outside: [3247, 9780], inside: [3247, 9779] };

async function cross(ctx: QuestContext, current: Read, door: Passage, entering: boolean) {
    const [x, z] = door.loc;
    const from = entering ? door.outside : door.inside;
    const to = entering ? door.inside : door.outside;
    const useKey = door.id === side.id && entering;
    for (;;) {
        let s = await current();
        if (at(s, to)) return;
        if (!at(s, from)) {
            // Generic pathing may open a locked door before reaching its
            // approach tile. These short walks stay inside the current room.
            if ([kitchen, panel, side].includes(door)) {
                // The ordinary east-west door (1530) separates the two
                // garden paths. Let the walker open only that door en route.
                if (door === panel && !entering && s.player.worldX <= 2782) {
                    await walk(ctx, 2784, 3194, 0);
                    continue;
                }
                if (door === side && entering && s.player.worldX >= 2783) {
                    await walk(ctx, 2782, 3195, 0);
                    continue;
                }
                const moved = await ctx.sdk.sendWalk(...from);
                auditEvent('check', 'heroes-phoenix-approach', { id: door.id, from,
                    tick: s.tick, success: moved.success, state: auditState(s) });
                await phoenixTick(ctx, s.tick);
                continue;
            }
            await walk(ctx, ...from, 0);
        }
        const loc = (await ctx.sdk.scanNearbyLocs(5)).find(l => l.id === door.id && l.x === x && l.z === z &&
            l.level === 0 && l.reachable !== false && l.optionsWithIndex.some(o => o.opIndex === 1));
        s = await current();
        if (at(s, to)) return;
        if (!at(s, from)) throw new Error('Unexpected approach to Phoenix passage ' + door.id);
        if (s.modalInterface !== -1 || s.dialog.isOpen || s.dialog.isWaiting) {
            await ctx.bot.closeInterface();
            continue;
        }
        if (!loc) { await phoenixTick(ctx, s.tick); continue; }
        const key = s.inventory.find(i => i.id === 1586);
        if (useKey && !key) throw new Error('Missing miscellaneous key for the side room.');
        const sent = useKey ? await ctx.sdk.sendUseItemOnLoc(key!.slot, x, z, loc.id) :
            await ctx.sdk.sendInteractLoc(x, z, loc.id, 1);
        auditEvent('check', 'heroes-phoenix-cross', { id: loc.id, x, z, entering, useKey,
            tick: s.tick, lifeId: s.player.lifeId, success: sent.success, state: auditState(s) });
        for (;;) {
            const after = await current();
            if (at(after, to) && after.tick > s.tick) {
                auditEvent('milestone', 'heroes-phoenix-crossed', { id: loc.id, entering,
                    tick: after.tick, lifeId: after.player.lifeId, state: auditState(after) });
                return;
            }
            if (after.tick >= s.tick + 6 && after.player.animId < 0) {
                if (!at(after, from)) throw new Error('Unverified Phoenix landing for ' + loc.id);
                auditEvent('setback', 'heroes-phoenix-cross-retry', { id: loc.id, previous: s.tick, tick: after.tick });
                break;
            }
            await phoenixTick(ctx, after.tick);
        }
    }
}

export function inHeroesHideout(s: State) {
    const [x, z, plane] = phoenixTile(s);
    return plane === 0 && x >= 3235 && x <= 3254 && z >= 9760 && z <= 9787;
}

export async function reachHeroesStraven(ctx: QuestContext) {
    const current = await phoenixReader(ctx);
    if (!inHeroesHideout(await current())) {
        await travel(ctx, ...cellar.outside, 0);
        await cross(ctx, current, cellar, true);
    }
    if ((await current()).player.worldZ <= 9779) await cross(ctx, current, inner, false);
    await walk(ctx, 3246, 9781, 0);
    if (!at(await current(), [3246, 9781])) throw new Error('Could not reach Straven.');
}

export async function leaveHeroesStraven(ctx: QuestContext) {
    const current = await phoenixReader(ctx);
    const s = await current();
    if (!inHeroesHideout(s)) return;
    if (s.player.worldZ <= 9779) await cross(ctx, current, inner, false);
    await cross(ctx, current, exit, false);
}

// m43_49 contains three separate controlled crossings. A player inside
// the side room opens door 2622 without spending the transferred key.
export function phoenixRoom(s: State) {
    const [x, z, plane] = phoenixTile(s);
    if (plane !== 0) return;
    if (x >= 2780 && x <= 2782 && z >= 3197 && z <= 3199) return 'side';
    if (x >= 2780 && x <= 2786 && z >= 3190 && z <= 3199) return 'garden';
    if (x >= 2787 && x <= 2800 && z >= 3190 && z <= 3193) return 'kitchen';
    if (x >= 2787 && x <= 2800 && z >= 3182 && z <= 3189) return 'restaurant';
}

export async function reachHeroesKitchen(ctx: QuestContext) {
    const current = await phoenixReader(ctx);
    if (phoenixRoom(await current()) === 'restaurant') await cross(ctx, current, kitchen, true);
    if (phoenixRoom(await current()) !== 'kitchen') throw new Error('Expected the Shrimp and Parrot kitchen.');
}

export async function reachHeroesSideRoom(ctx: QuestContext) {
    const current = await phoenixReader(ctx);
    if (!phoenixCount(await current(), 1586)) throw new Error('Need the named partner’s miscellaneous key.');
    if (phoenixRoom(await current()) === 'restaurant') await cross(ctx, current, kitchen, true);
    if (phoenixRoom(await current()) === 'kitchen') await cross(ctx, current, panel, true);
    if (phoenixRoom(await current()) === 'garden') await cross(ctx, current, side, true);
    if (phoenixRoom(await current()) !== 'side') throw new Error('Missing Phoenix side-room entry.');
    await walk(ctx, 2780, 3198, 0);
    if (!at(await current(), [2780, 3198])) throw new Error('Missing side-room window.');
}

export async function leaveHeroesSideRoom(ctx: QuestContext) {
    const current = await phoenixReader(ctx);
    if (phoenixRoom(await current()) === 'side') await cross(ctx, current, side, false);
    if (phoenixRoom(await current()) === 'garden') await cross(ctx, current, panel, false);
    if (phoenixRoom(await current()) === 'kitchen') await cross(ctx, current, kitchen, false);
}
