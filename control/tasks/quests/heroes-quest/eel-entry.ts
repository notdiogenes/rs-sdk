import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditFrame, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { PRAYER_INDICES, PRAYER_LEVELS, type PlayerState } from '../../../../sdk/types';
import { mealCount } from '../../food';
import { ensureQuestMeals } from '../../quest-meals';
import { questPhase, type QuestContext } from '../shared';
import { resolveEelBank } from './eel-kit';
import { ensureHeroesEelShield } from './eel-shield';
import { observeHeroesTick } from './quest-credit';
import { freshHeroesState, visibleHeroesPlayer } from './state';

type State = Awaited<ReturnType<typeof freshHeroesState>>;
const melee = PRAYER_INDICES.protect_from_melee;
const reserved = [1577, 1579, 1580, 1581, 1582, 1583, 1584, 1585, 1586, 1588, 2148, 2149, 97, 255, 227, 307];
const distance = (p: PlayerState, x: number, z: number) => Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z));
const shield = (s: State) => s.equipment.some(i => i.id === 1540 && i.slot === 5);
export const eelFrame = (s: State) => ({ tick: s.tick, lifeId: s.player.lifeId, questPoints: s.questPoints,
    position: { x: s.player.worldX, z: s.player.worldZ, level: s.player.level },
    shield: shield(s) ? 1540 : undefined, rod: countItems(s.inventory, 1585), bait: countItems(s.inventory, 313),
    jail: countItems(s.inventory, 1591), dusty: countItems(s.inventory, 1590), freeSlots: 28 - s.inventory.length,
    prayer: s.prayers.prayerPoints, protected: !!s.prayers.activePrayers[melee], meals: mealCount(s.inventory) });

export function heroesEelDungeonStage(p: PlayerState) {
    const { worldX: x, worldZ: z } = p;
    // The east passage bends into m46_152 before turning back to the jail.
    const bend = x <= 2952 && z >= 9771 && z <= 9801 && (z <= 9776 || z >= 9793 || x >= 2951);
    if (p.level !== 0 || x < 2880 || (x > 2943 && !bend) || z < 9664 || z >= 9856) return;
    // m45_151: two jail doors at x2931. Only the southern cell holds Velrak.
    if (x >= 2928 && x <= 2934 && z >= 9683 && z <= 9689) return 'eel-key' as const;
    if (x <= 2888 && z >= 9792) return 'eel-entry' as const;
    return 'eel-jail' as const;
}

export async function protectHeroesEelResume(ctx: QuestContext, lifeId: number) {
    const before = await freshHeroesState(ctx);
    if (before.player.lifeId !== lifeId || before.questJournal?.[7363] !== 'in-progress' ||
        !heroesEelDungeonStage(before.player) || !before.player.combat.inCombat || !shield(before) ||
        before.prayers.activePrayers[melee] || before.prayers.prayerPoints <= 0 ||
        before.prayers.prayerLevel < PRAYER_LEVELS[melee]!) return;

    const result = await ctx.bot.activatePrayer(melee);
    const after = await freshHeroesState(ctx);
    if (after.player.lifeId !== lifeId || after.questJournal?.[7363] !== 'in-progress' ||
        after.questPoints !== before.questPoints)
        throw new Error('Life or quest changed during Taverley dungeon protection.');
    const frame = eelFrame(after);
    auditEvent(frame.protected ? 'check' : 'setback', 'heroes-eel-resume-protection',
        { ...frame, success: result.success, state: auditState(after) });
    if (!frame.protected && frame.prayer > 0)
        throw new Error('Unconfirmed Protect from Melee before the Taverley dungeon journal.');
}

export class LostFishingSupply extends Error {}

export async function eelDungeon(ctx: QuestContext, { fishing = false, exiting = false } = {}) {
    const { sdk, bot } = ctx;
    const entry = await freshHeroesState(ctx);
    const observe = (tick: number) => observeHeroesTick(ctx, tick);
    const saved = [...reserved, ...(fishing ? [] : [313])].map(id => [id, countItems(entry.inventory, id)] as const);
    const blocked = (s: State) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen ||
        s.modalInterface !== -1 || sdk.isBankOpen();
    // closeInterface only acts on a main interface. A dialogue can still be
    // open after losing supplies in Velrak's cell. Leave it without choosing.
    async function clear(s: State) {
        if (s.dialog.isOpen || s.dialog.isWaiting) await sdk.sendCloseModal();
        else await bot.closeInterface();
    }
    async function current() {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== entry.player.lifeId || s.player.level !== 0 ||
            s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== entry.questPoints)
            throw new Error('Player, plane or quest changed in Taverley dungeon.');
        if (!shield(s)) throw new Error('Taverley dungeon needs a worn dragonfire shield, oily rod and bait.');
        if (!exiting && (!countItems(s.inventory, 1585) || (!fishing && !countItems(s.inventory, 313))))
            throw new LostFishingSupply('Taverley dungeon needs an oily rod and bait.');
        for (const [id, count] of saved) if (countItems(s.inventory, id) < count)
            throw new Error('Lost protected Heroes’ Quest item ' + id);
        return s;
    }
    async function maintain() {
        for (;;) {
            let s = await current();
            if (blocked(s)) return s;
            if (s.player.hp <= s.player.maxHp * 0.6) {
                const food = s.inventory.find(i => i.id !== 2149 && mealCount([i]));
                if (!food) throw new Error('No meal for low health in Taverley dungeon.');
                const before = s;
                const eaten = await bot.eatFood(food);
                await sdk.waitForTicks(3);
                s = await current();
                // An incoming hit can cancel the HP gain, and regeneration can
                // raise HP without a bite. Verify the exact food and cake stage.
                const next = food.id === 1891 ? 1893 : food.id === 1893 ? 1895 : undefined;
                const countBefore = countItems(before.inventory, food.id), countAfter = countItems(s.inventory, food.id);
                const confirmed = s.tick > before.tick && countAfter === countBefore - 1 &&
                    mealCount(s.inventory) === mealCount(before.inventory) - (next ? 0 : 1) &&
                    (!next || countItems(s.inventory, next) === countItems(before.inventory, next) + 1);
                auditEvent(confirmed ? 'check' : 'setback', 'heroes-eel-heal', { id: food.id, next, countBefore,
                    countAfter, before: before.player.hp, after: s.player.hp, success: eaten.success, confirmed, ...eelFrame(s) });
                if (!confirmed) throw new Error('Unconfirmed meal in Taverley dungeon.');
            }
            if (s.prayers.prayerPoints > 0 && s.prayers.prayerLevel >= PRAYER_LEVELS[melee]! &&
                !s.prayers.activePrayers[melee] && !blocked(s)) {
                const result = await bot.activatePrayer(melee);
                s = await current();
                if (s.prayers.prayerPoints === 0 && !s.prayers.activePrayers[melee]) {
                    auditEvent('setback', 'heroes-eel-prayer-empty', eelFrame(s));
                    return s;
                }
                if (!s.prayers.activePrayers[melee]) {
                    auditEvent('setback', 'heroes-eel-prayer-unconfirmed', { result, ...eelFrame(s) });
                    await observe(s.tick);
                    continue;
                }
                auditEvent('check', 'heroes-eel-protection', eelFrame(s));
            }
            return s;
        }
    }
    async function walkLeg(x: number, z: number, tolerance = 0) {
        for (;;) {
            const s = await maintain();
            if (blocked(s)) {
                await clear(s);
                if (blocked(await current())) await observe(s.tick);
                continue;
            }
            if (distance(s.player, x, z) <= tolerance) return s;
            const moved = await bot.walkTo(x, z, tolerance);
            const after = await current();
            auditEvent('check', 'heroes-eel-walk', { x, z, tolerance, success: moved.success,
                ...eelFrame(after), state: auditState(after) });
            if (distance(after.player, x, z) <= tolerance) return after;
            if (after.player.worldX === s.player.worldX && after.player.worldZ === s.player.worldZ) await observe(after.tick);
        }
    }
    // m45_151, (27,34) and (28,34). The long straight waypoint from
    // z9720 reaches beyond the closed double doors before either leaf is
    // in the walker's scan. Open moves the leaves south, not the player.
    async function passJailDoors(inbound: boolean) {
        const approach = inbound ? 9700 : 9696;
        const destination = inbound ? 9696 : 9700;
        let pending: { tick: number; opening: boolean } | undefined;
        for (;;) {
            const s = await maintain();
            if ((s.player.worldZ < 9698) === inbound) return;
            if (blocked(s)) {
                await clear(s);
                if (blocked(await current())) await observe(s.tick);
                continue;
            }
            if (distance(s.player, 2907, 9698) > 3) {
                await walkLeg(2907, approach);
                continue;
            }
            const locs = await sdk.scanNearbyLocs(5);
            if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
            const before = await current();
            if ((before.player.worldZ < 9698) === inbound || blocked(before)) continue;
            const closed = locs.find(l => l.level === 0 && l.z === 9698 &&
                (l.x === 2907 && l.id === 1519 || l.x === 2908 && l.id === 1516) &&
                l.reachable !== false && l.optionsWithIndex.some(o => o.opIndex === 1 && /^open$/i.test(o.text)));
            if (!pending || pending.opening !== !!closed || before.tick >= pending.tick + 6) {
                pending = { tick: before.tick, opening: !!closed };
                const sent = closed ? await sdk.sendInteractLoc(closed.x, closed.z, closed.id, 1) :
                    await sdk.sendWalk(2907, destination);
                auditEvent('check', 'heroes-eel-jail-doors', { inbound, id: closed?.id, x: closed?.x ?? 2907,
                    z: closed?.z ?? destination, success: sent.success, ...eelFrame(before), state: auditState(before) });
            }
            await observe(before.tick);
        }
    }
    async function walk(x: number, z: number, tolerance = 0) {
        const { player } = await current();
        const jail = x === 2933 && z === 9693 || x === 2931 && z === 9690;
        const passage = x === 2924 && z === 9803 || x === 2895 && z === 9831;
        if (heroesEelDungeonStage(player) && (player.worldZ >= 9698 ? jail : passage))
            await passJailDoors(jail);
        return walkLeg(x, z, tolerance);
    }
    return { current, maintain, walk, observe, blocked, clear };
}

export type EelDungeon = Awaited<ReturnType<typeof eelDungeon>>;
export class LostDungeonKey extends Error {}
export const cellDoor = { id: 2631, x: 2931, z: 9690, option: 'open', standX: 2931, destX: 2931 };
type Crossing = { id: number; x: number; z: number; option: string; standX: number; standZ: number;
    destX: number; destZ: number; use?: number };

// Validate the side and live option after every scan. An acknowledgement
// is not proof of a landing, especially when the suits of armour wake up.
export async function crossEelDoor(ctx: QuestContext, route: EelDungeon, step: Crossing) {
    const { sdk } = ctx;
    const { id, x, z, option, destX, destZ, standX, standZ } = step;
    const landing = (s: State) => distance(s.player, destX, destZ) === 0;
    let pending: number | undefined;
    for (;;) {
        const now = await route.current();
        if (landing(now)) {
            if (pending !== undefined && now.tick <= pending) {
                await route.observe(now.tick);
                continue;
            }
            if (step.use && !countItems(now.inventory, step.use))
                throw new LostDungeonKey('Lost dungeon key ' + step.use + ' during crossing.');
            auditEvent('check', 'heroes-eel-landing', { id, x, z, ...eelFrame(now), state: auditState(now) });
            return now;
        }
        if (pending !== undefined && (now.tick < pending + 6 || (id !== 2143 && now.player.animId >= 0))) {
            await route.observe(now.tick);
            continue;
        }
        if (pending !== undefined && distance(now.player, standX, standZ) > 2)
            throw new Error('Unexpected Taverley dungeon landing.');
        // Walking to the inside edge of Velrak's cell with automatic door
        // opening can already take us outside. Approach within the cell only.
        const cell = id === 2631 && !step.use && heroesEelDungeonStage(now.player) === 'eel-key';
        // Stop the route walker short of the prison leaves. The crossing
        // must own the door interaction on both sides.
        const prison = id === 2143;
        if (prison && distance(now.player, standX, standZ) > 6) {
            if (standX === 2889) await route.walk(2895, 9831);
            else await route.walk(2885, 9829);
            continue;
        }
        if ((cell || prison) && distance(now.player, standX, standZ)) {
            const before = await route.maintain();
            if (landing(before)) continue;
            if (route.blocked(before)) await route.clear(before);
            else {
                const move = await sdk.sendWalk(standX, standZ);
                auditEvent('check', cell ? 'heroes-cell-approach' : 'heroes-prison-approach', { ...eelFrame(before), x: standX, z: standZ,
                    success: move.success, state: auditState(before) });
            }
            await route.observe(before.tick);
            continue;
        }
        await route.walk(standX, standZ);
        const loc = (await sdk.scanNearbyLocs(4)).find(l => l.id === id && l.x === x && l.z === z &&
            l.level === 0 && l.reachable !== false &&
            l.optionsWithIndex.some(o => o.opIndex === 1 && o.text.toLowerCase() === option));
        if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
        const before = await route.current();
        if (distance(before.player, standX, standZ) || route.blocked(before)) continue;
        const key = step.use && before.inventory.find(i => i.id === step.use);
        if (step.use && !key) throw new LostDungeonKey('Lost dungeon key ' + step.use + ' before crossing.');
        if (!loc) {
            await route.observe(before.tick);
            continue;
        }
        pending = before.tick;
        const sent = key ? await sdk.sendUseItemOnLoc(key.slot, x, z, id) : await sdk.sendInteractLoc(x, z, id, 1);
        auditEvent('check', 'heroes-eel-cross', { id, x, z, optionIndex: key ? undefined : 1, itemId: step.use,
            itemSlot: key ? key.slot : undefined, success: sent.success, ...eelFrame(before), state: auditState(before) });
    }
}

function ladder(down: boolean): Crossing {
    const z = down ? 3397 : 9797;
    return { id: down ? 1759 : 1755, x: 2884, z, option: down ? 'climb-down' : 'climb-up',
        standX: 2885, standZ: z, destX: 2885, destZ: down ? 9797 : 3397 };
}
function prison(enter: boolean): Crossing {
    // m45_153 right leaf 2143, left leaf 2144 one tile south.
    return { id: 2143, x: 2889, z: 9831, option: 'open', standX: enter ? 2888 : 2889,
        standZ: 9831, destX: enter ? 2889 : 2888, destZ: 9831 };
}

export async function continueHeroesEelEntry(ctx: QuestContext) {
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    async function verify() {
        const s = await freshHeroesState(ctx);
        if (s.player.lifeId !== lifeId || s.questPoints !== entry.questPoints || s.questJournal?.[7363] !== 'in-progress')
            throw new Error('Player or quest changed during Taverley dungeon preparation.');
        if (!countItems(s.inventory, 1585) || !countItems(s.inventory, 313))
            throw new LostFishingSupply('Need the oily rod and fishing bait before descending.');
        return s;
    }
    questPhase('heroes-eel-entry', { lifeId, state: auditState(entry) }, 'Entering Taverley dungeon');
    const stage = heroesEelDungeonStage((await verify()).player);
    let source = 'worn', keySource = 'held';
    if (!stage) {
        source = await ensureHeroesEelShield(ctx);
        const equipped = await verify();
        if (!shield(equipped)) throw new Error('Missing equipped dragonfire shield at Taverley.');
        const key = await resolveEelBank(ctx, [1590, 1591]);
        keySource = !key ? 'missing' : countItems(equipped.inventory, key) ? 'held' : 'bank';
        const s = await verify();
        // Reserve a slot for each missing key and one for the raw eel.
        const slots = countItems(s.inventory, 1590) ? 1 : countItems(s.inventory, 1591) ? 2 : 3;
        if (mealCount(s.inventory) < 8 || 28 - s.inventory.length < slots)
            await ensureQuestMeals(ctx, 8, { protectIds: [...reserved, 313, 1540, 1590, 1591], freeSlots: slots });
        const approach = { x: 2885, z: 3397, level: 0 };
        let atLadder = await verify();
        while (distance(atLadder.player, approach.x, approach.z) > 3) {
            const before = auditFrame(atLadder);
            const began = performance.now();
            const moved = await ctx.bot.travelTo(approach, { tolerance: 1 });
            auditEvent('check', 'quest-travel', {
                outcome: moved.success ? 'complete' : 'failed', elapsedMs: Math.round(performance.now() - began),
                destination: { ...approach, tolerance: 1 }, before, after: auditFrame(ctx.sdk.getState()),
                message: moved.message, reason: moved.reason,
            });
            if (!moved.success && moved.reason !== 'stale_state')
                throw new Error(`Could not travel to ${approach.x}, ${approach.z} on floor ${approach.level}: ${moved.message}`);
            atLadder = await verify();
            if (moved.success) break;
        }
        if (atLadder.player.level !== 0 || distance(atLadder.player, 2885, 3397) > 3)
            throw new Error('Could not confirm the Taverley dungeon approach.');
    }
    const route = await eelDungeon(ctx);
    if (!stage) await crossEelDoor(ctx, route, ladder(true));
    let after = await route.current();
    if (heroesEelDungeonStage(after.player) === 'eel-entry') after = await crossEelDoor(ctx, route, prison(true));
    if (!heroesEelDungeonStage(after.player) || route.blocked(after))
        throw new Error('Could not confirm entry beyond the Taverley prison doors.');
    const next = heroesEelDungeonStage(after.player) === 'eel-key' ? 'eel-key' :
        countItems(after.inventory, 1590) ? 'eel-gate' : 'eel-jail';
    const result = { next, source, keySource, ...eelFrame(after) } as const;
    auditEvent('milestone', 'heroes-eel-entry-ready', { ...result, state: auditState(after) });
    return result;
}

export async function leaveHeroesEelDungeon(ctx: QuestContext) {
    const route = await eelDungeon(ctx, { exiting: true });
    const s = await route.current();
    const stage = heroesEelDungeonStage(s.player);
    if (!stage) throw new Error('Return to the east dungeon passage before leaving.');
    // The inside of the southern cell opens without a key. Leave it before
    // retracing the prison passage if a supply disappeared in Velrak's room.
    if (stage === 'eel-key') await crossEelDoor(ctx, route, { ...cellDoor, standZ: 9689, destZ: 9690 });
    if (stage !== 'eel-entry') await crossEelDoor(ctx, route, prison(false));
    const after = await crossEelDoor(ctx, route, ladder(false));
    auditEvent('milestone', 'heroes-eel-surface', { ...eelFrame(after), state: auditState(after) });
    return after;
}
