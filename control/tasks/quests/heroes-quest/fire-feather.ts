import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { PlayerState } from '../../../../sdk/types';
import { fightHeroesTarget, heroesTarget, observeHeroesTick as observe } from './quest-credit';
import { journalText, questPhase, type QuestContext } from '../shared';
import { freshHeroesState, visibleHeroesPlayer } from './state';

const bird = 139, feather = 1583;
const nest = { x: 2847, z: 3386 }; // m44_52, 0 31 58
type State = Awaited<ReturnType<typeof freshHeroesState>>;
type Verify = () => Promise<State>;
type Source = 'fire-bird' | 'replace-feather' | 'held';
const held = (s: State) => countItems(s.inventory, feather);
const frame = (s: State) => ({ tick: s.tick, lifeId: s.player.lifeId, state: auditState(s),
    gloves: s.equipment.find(i => i.slot === 9)?.id, freeSlots: 28 - s.inventory.length });
const busy = (s: State) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen || s.modalInterface !== -1;
// The bird's spawn and northern wandering range (maxrange 17 in quest_hero.npc)
// extend beyond the egg spawns used by the cooking route.
export function onHeroesEntrana(p: PlayerState) {
    return p.level === 0 && p.worldX >= 2800 && p.worldX <= nest.x + 17 &&
        p.worldZ >= 3320 && p.worldZ <= nest.z + 17;
}

async function encounter(ctx: QuestContext, current: Verify, source: Source) {
    const { sdk, bot } = ctx;
    const stale = () => !visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000;
    // After a loss, let the old pile clear before establishing a new baseline.
    // A feather already lying under the next kill cannot prove the drop.
    const old = (await sdk.scanGroundItems(15)).some(g => g.id === feather);
    if (stale()) return;
    const start = await current();
    if (held(start) || busy(start)) return;
    const npc = heroesTarget(start, bird);
    if (!npc || old) {
        await observe(ctx, start.tick);
        return;
    }
    const defeat = await fightHeroesTarget(ctx, start, npc.index, { npcId: bird, event: 'heroes-fire-bird',
        current, inScene: onHeroesEntrana, stop: s => !!held(s) || busy(s), frame });
    if (!defeat) return;
    const { index, x, z } = defeat;
    const details = { index, x, z, itemId: feather, before: 0, source };
    let pending: { tick: number; success: boolean } | undefined;
    for (;;) {
        const drop = (await sdk.scanGroundItems(15)).find(g => g.id === feather && g.x === x && g.z === z &&
            g.count === 1 && g.reachable === true);
        if (stale()) {
            await current();
            continue;
        }
        const s = await current();
        if (held(s)) {
            if (!pending || held(s) !== 1) throw new Error('Unexpected fire feather balance after pickup.');
            auditEvent('check', 'heroes-fire-feather-pickup', { ...details, after: 1, success: pending.success,
                scanTick: pending.tick, delayed: s.tick > pending.tick + 1, ...frame(s) });
            auditEvent('milestone', 'heroes-fire-feather-received', { ...details, after: 1, ...frame(s) });
            return true;
        }
        if (busy(s) || sdk.isBankOpen()) {
            await bot.closeInterface();
            if (busy(await current())) await observe(ctx, s.tick);
            continue;
        }
        if (pending && s.tick < pending.tick + 6) {
            await observe(ctx, s.tick);
            continue;
        }
        if (!drop) {
            // A disappearance can precede the inventory update. Re-enter
            // combat only when another bird is actually available.
            if (heroesTarget(s, bird)) {
                auditEvent('setback', 'heroes-fire-feather-missing', { ...details, ...frame(s) });
                await observe(ctx, s.tick);
                return;
            }
            await observe(ctx, s.tick);
            continue;
        }
        auditEvent('check', 'heroes-fire-feather-drop', { ...details, ...frame(s) });
        // fire_feather.rs2 checks worn ice gloves at Take. Dispatch directly
        // from the fresh guarded frame without an intervening walk or wait.
        const sent = await sdk.sendPickup(x, z, feather);
        pending = { tick: s.tick, success: sent.success };
        await observe(ctx, s.tick);
    }
}

export async function continueHeroesFireFeather(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    async function current() {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== lifeId || !onHeroesEntrana(s.player) || s.questPoints !== entry.questPoints ||
            s.questJournal?.[7363] !== 'in-progress') throw new Error('Player, island or quest changed at the fire bird.');
        if (!s.equipment.some(i => i.slot === 9 && i.id === 1580))
            throw new Error('Missing equipped ice gloves on Entrana.');
        if (!held(s) && s.inventory.length >= 28) throw new Error('Need one free slot for the fire feather.');
        for (const i of entry.inventory) if (i.id !== feather && countItems(s.inventory, i.id) < countItems(entry.inventory, i.id))
            throw new Error('Lost protected Heroes’ Quest item ' + i.id);
        return s;
    }
    questPhase('heroes-fire-feather', frame(entry), 'Recovering an Entranan firebird feather');
    let source: Source = held(entry) ? 'held' : 'fire-bird';
    let received = held(entry) === 1;
    for (;;) {
        const s = await current();
        if (busy(s) || sdk.isBankOpen()) {
            await bot.closeInterface();
            if (busy(await current())) await observe(ctx, s.tick);
            continue;
        }
        if (held(s)) {
            if (!received || held(s) !== 1) throw new Error('Unexpected fire feather without a verified pickup.');
            const page = await journalText(ctx, 7363, /^Heroes' Quest$/i);
            const after = await current();
            if (held(after)) {
                if (held(after) !== 1 || busy(after) || sdk.isBankOpen() ||
                    !/Entranan firebird feather - I now have one!/i.test(page))
                    throw new Error('Could not verify the fire feather and Heroes’ Quest journal.');
                const { worldX: x, worldZ: z, level } = after.player;
                const result = { next: 'sarim-return', itemId: feather, count: 1, source, lifeId, tick: after.tick,
                    position: { x, z, level }, page, gloves: 1580, freeSlots: 28 - after.inventory.length } as const;
                auditEvent('milestone', 'heroes-fire-feather-ready', { ...result, state: auditState(after) });
                return result;
            }
        }
        if (received) {
            source = 'replace-feather';
            received = false;
            auditEvent('setback', 'heroes-fire-feather-lost', { source, itemId: feather, before: 1, after: 0,
                ...frame(await current()) });
            continue;
        }
        const distance = Math.max(Math.abs(s.player.worldX - nest.x), Math.abs(s.player.worldZ - nest.z));
        if (distance <= 12 && heroesTarget(s, bird)) {
            received = !!await encounter(ctx, current, source);
            continue;
        }
        if (distance > 2) {
            const moved = await bot.walkTo(nest.x, nest.z, 2);
            const after = await current();
            auditEvent('check', 'heroes-fire-feather-walk', { ...nest, success: moved.success, ...frame(after) });
            if (after.player.worldX !== s.player.worldX || after.player.worldZ !== s.player.worldZ) continue;
        }
        await observe(ctx, s.tick);
    }
}
