import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { PRAYER_INDICES, PRAYER_LEVELS, type BotWorldState } from '../../../../sdk/types';
import { mealCount } from '../../food';
import { eligibleMiningPickaxes } from '../../supply-requirements';
import { questPhase, type QuestContext } from '../shared';
import { prepareHeroesIceKit } from './ice-kit';
import { freshHeroesState, visibleHeroesPlayer } from './state';

const slide = { id: 2634, x: 2838, z: 3517, level: 0, optionIndex: 2 };
const landing = { x: 2840, z: 3516, level: 0 };
const meleePrayer = PRAYER_LEVELS[PRAYER_INDICES.protect_from_melee]!;

// m44_54 places a 2×2 loc at (2838,3517). forcemove advances one tile
// per tick. Neither tile inside the slide is evidence of a completed crossing.
export function heroesRockslideSide(s: BotWorldState | null | undefined) {
    const p = s?.player;
    if (!p || p.level !== slide.level) return;
    const { worldX: x, worldZ: z } = p;
    if (x === landing.x && z >= landing.z && z <= 3518) return 'east';
    if (z !== 3517 && z !== 3518) return;
    if (x === 2837) return 'west';
    if (x === 2838 || x === 2839) return 'crossing';
}

function kit(s: BotWorldState) {
    const pickaxe = eligibleMiningPickaxes(s).find(pick => countItems(s.inventory, pick.id) ||
        s.equipment.some(i => i.slot === 3 && i.id === pick.id))?.id;
    const mining = s.skills.find(skill => skill.name === 'Mining')?.level ?? 0;
    const meals = mealCount(s.inventory), freeSlots = 28 - s.inventory.length;
    const { prayerPoints: prayer, prayerLevel } = s.prayers;
    const ready = !!pickaxe && mining >= 50 && meals >= 8 && freeSlots > 0 &&
        prayer >= prayerLevel && prayerLevel >= meleePrayer && !!s.player && s.player.hp > s.player.maxHp * 0.7;
    return { pickaxe, mining, meals, freeSlots, prayer, ready };
}

async function scanSlide({ sdk }: QuestContext) {
    return (await sdk.scanNearbyLocs(4)).find(loc =>
        loc.id === slide.id && loc.x === slide.x && loc.z === slide.z && loc.level === slide.level &&
        loc.reachable !== false && loc.optionsWithIndex.some(o => o.opIndex === slide.optionIndex && /^mine$/i.test(o.text)));
}

// The return trip starts one tile north of the outbound landing. From the
// east face white_wolf_mountain.rs2 forces -2 then (-1,+1) to (2837,3518).
// The return is deliberately independent of the food and Prayer reserves
// that a depleted player needs to replenish west of the mountain.
export async function leaveHeroesRockslide(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    const observe = () => executionWait<void>(resolve => sdk.onStateUpdate(() => resolve()));
    const blocked = (s: BotWorldState) =>
        s.modalOpen || s.modalInterface !== -1 || s.dialog.isOpen || s.dialog.isWaiting || sdk.isBankOpen();
    async function current() {
        const s = await freshHeroesState(ctx);
        if (s.player.lifeId !== lifeId || s.questPoints !== entry.questPoints || s.questJournal?.[7363] !== 'in-progress')
            throw new Error('Player or quest changed during the return crossing.');
        const { pickaxe, mining } = kit(s);
        if (!pickaxe || mining < 50) throw new Error('Missing Mining level or pickaxe on the return crossing.');
        return { s, pickaxe };
    }
    let pending: { tick: number; pickaxe: number } | undefined;
    for (;;) {
        const { s, pickaxe } = await current();
        const side = heroesRockslideSide(s);
        if (side === 'west') {
            if (s.player.worldZ !== 3518 || (pending && pickaxe !== pending.pickaxe))
                throw new Error('Unexpected return landing or lost pickaxe at the rockslide.');
            if (pending && s.tick <= pending.tick) {
                await observe();
                continue;
            }
            auditEvent('milestone', 'heroes-rockslide-west', { lifeId, pickaxe, state: auditState(s) });
            return;
        }
        if (side === 'crossing' || (pending && (s.tick < pending.tick + 10 || s.player.animId >= 0))) {
            await observe();
            continue;
        }
        if (side !== 'east' || s.player.worldZ !== slide.z)
            throw new Error('Wrong approach to the return rockslide.');
        if (blocked(s)) {
            await bot.closeInterface();
            if (blocked((await current()).s)) await observe();
            continue;
        }
        const rock = await scanSlide(ctx);
        if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
        const before = await current();
        if (heroesRockslideSide(before.s) !== 'east' || before.s.player.worldZ !== slide.z || blocked(before.s)) continue;
        if (!rock) {
            await observe();
            continue;
        }
        pending = { tick: before.s.tick, pickaxe: before.pickaxe };
        const sent = await sdk.sendInteractLoc(rock.x, rock.z, rock.id, slide.optionIndex);
        auditEvent('check', 'heroes-rockslide-return', { ...slide, ...pending, lifeId, success: sent.success });
    }
}

// Called in the controller's life scope after ice-kit, or directly on a saved
// crossing/east tile. A respawn is reconciled by the enclosing controller.
export async function crossHeroesRockslide(ctx: QuestContext, options?: Parameters<typeof prepareHeroesIceKit>[2]) {
    const { sdk, bot } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    const { questPoints } = entry;
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!visibleHeroesPlayer(s) || sdk.getStateAge() >= 2000) return;
        if (s.player.lifeId !== lifeId || s.player.isDead || s.player.hp <= 0)
            throw new Error('Life changed at the Heroes’ rockslide.');
        if (s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== questPoints)
            throw new Error('Heroes’ Quest changed at the rockslide.');
        return s;
    }
    const observe = () => executionWait<void>(resolve => sdk.onStateUpdate(() => resolve()));
    const blocked = (s: BotWorldState) =>
        s.modalOpen || s.modalInterface !== -1 || s.dialog.isOpen || sdk.isBankOpen();
    // Two p_delay(1) waits, three one-tile moves, then extra time for
    // the click and observation to arrive. This only gates a rescan.
    const rescanTicks = 10;
    let pending: { tick: number; pickaxe: number; before: BotWorldState } | undefined;
    questPhase('heroes-rockslide', { lifeId, state: auditState(entry), side: heroesRockslideSide(entry) },
        'Checking the White Wolf Mountain rockslide');
    for (;;) {
        const s = current();
        if (!s) {
            await observe();
            continue;
        }
        const side = heroesRockslideSide(s);
        if (!side) throw new Error('Unexpected tile or plane at the Heroes’ rockslide.');
        const p = s.player;
        if (side === 'crossing') {
            await observe();
            continue;
        }
        if (blocked(s)) {
            await bot.closeInterface();
            const closed = current();
            if (closed && blocked(closed)) await observe();
            continue;
        }
        // A saved account can already have an objective. Reuse the item and
        // journal checks before treating a saved east tile as a lair entry.
        if (!pending && (countItems(s.inventory, 1583) || countItems(s.inventory, 1580) ||
            s.equipment.some(i => i.slot === 9 && i.id === 1580))) {
            const route = await prepareHeroesIceKit(ctx, undefined, options);
            if (route.next !== 'rockslide') return route;
            continue;
        }
        const { ready, ...stock } = kit(s);
        if (side === 'east') {
            if (!ready || !stock.pickaxe) throw new Error('Missing ice kit east of the rockslide.');
            // A saved account may have walked a tile or two north after landing.
            // Stay on the east side and verify the exact checkpoint before handing off.
            if (!pending && p.worldZ !== landing.z) {
                await bot.walkTo(landing.x, landing.z, 0);
                const arrived = await freshHeroesState(ctx);
                if (heroesRockslideSide(arrived) !== 'east' || arrived.player.worldZ !== landing.z)
                    throw new Error('Could not reach the east landing of the Heroes’ rockslide.');
                continue;
            }
            const position = { x: p.worldX, z: p.worldZ, level: p.level };
            auditEvent('check', 'heroes-rockslide-landing', { position, expected: landing, state: auditState(s) });
            if (pending) {
                if (s.tick <= pending.tick) {
                    await observe();
                    continue;
                }
                if (p.worldZ !== landing.z || stock.pickaxe !== pending.pickaxe)
                    throw new Error('Wrong landing or lost pickaxe after mining the rockslide.');
                const before = [...pending.before.inventory, ...pending.before.equipment];
                const now = [...s.inventory, ...s.equipment];
                if (before.some(i => countItems(now, i.id) < countItems(before, i.id)))
                    throw new Error('Lost supplies while crossing the Heroes’ rockslide.');
            }
            const result = { next: 'ice-lair', source: pending ? 'mine' : 'east',
                tick: s.tick, lifeId, position, itemId: stock.pickaxe, ...stock } as const;
            auditEvent('decision', 'heroes-rockslide-route', result);
            auditEvent('milestone', 'heroes-rockslide-ready', { ...result, state: auditState(s) });
            return result;
        }
        // white_wolf_mountain.rs2 changes the loc twice, then forces +2, (+1,-1).
        // Even a rejected packet can be followed by a delayed effect. Retry only
        // after another fresh west observation and a new scan of the restored loc.
        if (pending && (s.tick < pending.tick + rescanTicks || p.animId >= 0)) {
            await observe();
            continue;
        }
        if (!ready || !stock.pickaxe || p.worldZ !== slide.z) {
            auditEvent('setback', 'heroes-rockslide-resupply', { ...stock, state: auditState(s) });
            const route = await prepareHeroesIceKit(ctx, undefined, options);
            if (route.next !== 'rockslide') return route;
            pending = undefined;
            continue;
        }
        const rock = await scanSlide(ctx);
        const before = current();
        if (!before || heroesRockslideSide(before) !== 'west' || before.player.worldZ !== slide.z ||
            blocked(before)) continue;
        const latest = kit(before);
        if (!latest.ready || latest.pickaxe !== stock.pickaxe) continue;
        if (!rock) {
            auditEvent('setback', 'heroes-rockslide-reset', { tick: before.tick, lifeId });
            await observe();
            continue;
        }
        if (pending) auditEvent('setback', 'heroes-rockslide-unconfirmed', { fromTick: pending.tick, tick: before.tick });
        pending = { tick: before.tick, pickaxe: stock.pickaxe, before };
        const action = await sdk.sendInteractLoc(rock.x, rock.z, rock.id, slide.optionIndex);
        auditEvent('check', 'heroes-rockslide-mine', { ...slide, lifeId, tick: before.tick,
            pickaxe: pending.pickaxe, success: action.success, expected: landing, state: auditState(before) });
    }
}
