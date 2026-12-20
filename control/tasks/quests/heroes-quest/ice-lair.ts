import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { enterable, planRoute } from '../../../../sdk/navgrid/index';
import { usableTeleports } from '../../../../sdk/navgrid/teleports';
import { travelCapabilities } from '../../../../sdk/navgrid/travel-capabilities';
import { PRAYER_INDICES, PRAYER_LEVELS, type BotWorldState, type PlayerState } from '../../../../sdk/types';
import { mealCount } from '../../food';
import { eligibleMiningPickaxes } from '../../supply-requirements';
import { questPhase, type QuestContext } from '../shared';
import { prepareHeroesIceKit } from './ice-kit';
import { crossHeroesRockslide, leaveHeroesRockslide } from './rockslide';
import { freshHeroesState, visibleHeroesPlayer } from './state';

type Tile = { x: number; z: number };
type Ladder = Tile & { id: 1759 | 1755; option: string; landing: Tile; next: number };
type Leg = { stand: Tile; ladder?: Ladder };
const melee = PRAYER_INDICES.protect_from_melee;

// m44_54 and m44_154. All three 1759 ladders face east (forceapproach).
// ladders.rs2 offsets the player's tile, so use the east face for 1755 too.
function passage(id: Ladder['id'], x: number, z: number, next: number): Leg {
    const stand = { x: x + 1, z };
    const landing = { x: stand.x, z: z + (id === 1759 ? 6400 : -6400) };
    return { stand, ladder: { x, z, id, option: id === 1759 ? 'climb-down' : 'climb-up', landing, next } };
}
const cavern: Leg = { stand: { x: 2866, z: 9954 } }; // Two tiles south of the Queen’s spawn in m44_155.
const route: Leg[] = [
    passage(1759, 2848, 3513, 1), passage(1755, 2824, 9907, 2),
    passage(1759, 2827, 3510, 3), passage(1755, 2857, 9917, 4),
    passage(1759, 2859, 3519, 5),
    cavern,
];
// A landing on the outward route is the east-face approach to the
// matching ladder on the return. Keep the same component indices both ways.
const retreat: Leg[] = [
    { stand: { x: 2840, z: 3517 } },
    ...route.slice(0, -1).map(({ ladder }, i) => passage(ladder!.id === 1759 ? 1755 : 1759,
        ladder!.x, ladder!.landing.z, i)),
];
// The other three down ladders on the first two ledges enter separate
// tunnels. Leave by their matching up ladders before rejoining the route.
const branches = [passage(1755, 2845, 9916, 0), passage(1755, 2848, 9919, 0), passage(1755, 2823, 9913, 2)];
const at = (p: PlayerState, t: Tile) => p.level === 0 && p.worldX === t.x && p.worldZ === t.z;

function path(p: PlayerState, leg: Leg) {
    const { worldX: x, worldZ: z, level } = p;
    if (level !== 0 || x < 2816 || x >= 2944 ||
        !((x <= 2864 && z >= 3456 && z < 3520) || (z >= 9856 && z < 9984)) || !enterable(0, x, z)) return;
    return planRoute(x, z, leg.stand.x, leg.stand.z, { level, arrive: 0, maxExpansions: 4096 });
}

// The long tunnel winds around the Queen's chamber. Nearby coordinates alone
// cannot identify the next ladder. A wrong branch has its own return leg.
function locate(p: PlayerState) {
    return [...route, ...branches].find(leg => path(p, leg));
}

export function heroesIceLairStep(s: BotWorldState | null | undefined) {
    if (!visibleHeroesPlayer(s)) return;
    const leg = locate(s.player);
    if (leg) return { stand: leg.stand, ladder: leg.ladder, returning: branches.includes(leg) };
}

class Resupply extends Error {}

function loadout(s: BotWorldState & { player: PlayerState }) {
    const objective = !!(countItems(s.inventory, 1583) || countItems(s.inventory, 1580) ||
        s.equipment.some(i => i.slot === 9 && i.id === 1580));
    const mining = s.skills.find(skill => skill.name === 'Mining')?.level ?? 0;
    const pickaxe = eligibleMiningPickaxes(s).find(p => countItems(s.inventory, p.id) ||
        s.equipment.some(i => i.id === p.id && i.slot === 3))?.id;
    const meals = mealCount(s.inventory), freeSlots = 28 - s.inventory.length;
    const { prayerLevel, prayerPoints: prayer, activePrayers } = s.prayers;
    return { mining, pickaxe, meals, freeSlots, prayer, protected: !!activePrayers[melee],
        trained: prayerLevel >= PRAYER_LEVELS[melee]! && mining >= 50, objective };
}

function ready(s: BotWorldState & { player: PlayerState }, kit: ReturnType<typeof loadout>) {
    if (kit.objective) throw new Resupply('Check existing ice gloves or fire feather before entering the lair.');
    if (!kit.trained) throw new Error('Need Mining 50 and Prayer 43 for the Heroes’ ice lair.');
    if (!kit.pickaxe || kit.freeSlots < 1 || kit.meals < 8 || s.player.hp <= s.player.maxHp * 0.7 || kit.prayer <= 0)
        throw new Resupply('Incomplete ice kit in the Heroes’ ice lair.');
}

// The journal can close on every melee hit, including zeroes. Protect a
// returning fighter before the first read. A nearby tunnel is a different
// walking component, even where its coordinates overlap the chamber.
export async function protectHeroesCavernResume(ctx: QuestContext, lifeId: number) {
    const entry = await freshHeroesState(ctx);
    if (entry.player.lifeId !== lifeId || entry.questJournal?.[7363] !== 'in-progress' ||
        !entry.player.combat.inCombat || entry.player.worldZ < 9856) return;
    // Avoid loading collision data under fire at the exact checkpoint.
    if (!at(entry.player, cavern.stand) && !path(entry.player, cavern)) return;
    const verify = sameLife(ctx, entry);
    const before = await verify();
    const kit = loadout(before);
    if (!at(before.player, { x: entry.player.worldX, z: entry.player.worldZ }) ||
        !before.player.combat.inCombat || kit.protected || !kit.trained || kit.prayer <= 0 ||
        kit.objective || !kit.pickaxe || kit.meals < 8 || kit.freeSlots < 1) return;
    const result = await ctx.bot.activatePrayer(melee);
    const after = await verify();
    const observed = loadout(after);
    auditEvent(observed.protected ? 'check' : 'setback', 'heroes-cavern-resume-protection', {
        lifeId, tick: after.tick, before: kit.prayer, ...observed, success: result.success, state: auditState(after),
    });
    if (!observed.protected && observed.prayer > 0) throw new Error('Unconfirmed Protect from Melee before the cavern journal.');
}

// Run in the existing controller's life scope. It owns death recovery and
// must reconcile the journal and supplies again after any life change.
async function walkLair(ctx: QuestContext, returning: boolean, conservePrayer = false) {
    const { sdk, bot } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    const { pickaxe } = loadout(entry);
    const legs = returning ? retreat : route;
    let pending: number | undefined;
    const carried = [...entry.inventory, ...entry.equipment];
    const starting = new Map(carried.map(i => [i.id, countItems(carried, i.id)]));
    const observe = (after?: number) => executionWait<void>(resolve => sdk.onStateUpdate(s => {
        if (after === undefined || s.tick > after) resolve();
    }));
    const blocked = (s: BotWorldState) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen ||
        s.modalInterface !== -1 || sdk.isBankOpen();
    const needsMeal = (p: PlayerState, meals: number) => returning && meals > 0 && p.hp <= p.maxHp * 0.7;
    function needsProtection(s: typeof entry, ladder?: Ladder) {
        // Never cross into the Queen's chamber or approach her unprotected.
        if (!returning && (!ladder || ladder.next === 5)) return true;
        const { combat, hp, maxHp } = s.player;
        const minimum = conservePrayer && s.prayers.prayerLevel === PRAYER_LEVELS[melee];
        // A recovering player can take two hits on the first exposed
        // walk before the ladder scan reports combat.
        if (!returning && minimum && ladder?.next === 1 && hp <= maxHp * 0.85) return true;
        if (!combat.inCombat || s.prayers.prayerPoints <= 0) return false;
        // On repeated visits the combat flag can outlast an attacker by a
        // whole tunnel. Preserve Prayer between encounters, but keep cover
        // for recent hits (including zeroes), nearby combat or low health.
        if (!conservePrayer || hp <= maxHp * (minimum ? 0.75 : 0.85) || !Number.isInteger(combat.lastDamageTick)) return true;
        // Below 85% require a known hit history and twice the quiet period.
        // The flag alone can otherwise spend the rest of a 43-point reserve.
        const hurt = hp <= maxHp * 0.85;
        return (combat.lastDamageTick < 0 ? hurt : s.tick - combat.lastDamageTick <= (hurt ? 10 : 5)) ||
            s.nearbyNpcs.some(npc => npc.inCombat && npc.distance <= 3 && npc.hp !== 0);
    }
    async function check() {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== lifeId) throw new Error('Life changed in the Heroes’ ice lair.');
        if (s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== entry.questPoints)
            throw new Error('Heroes’ Quest changed in the ice lair.');
        if (s.player.level !== 0) throw new Error('Wrong plane in the Heroes’ ice lair.');
        const kit = loadout(s);
        if (!returning && pending === undefined) ready(s, kit);
        if (returning && (!kit.pickaxe || kit.mining < 50)) throw new Error('Need a usable pickaxe for the return slide.');
        if (!returning && pending === undefined && kit.pickaxe !== pickaxe) throw new Resupply('Lost the ice lair pickaxe.');
        const current = [...s.inventory, ...s.equipment];
        for (const [id, count] of starting) {
            if (countItems(current, id) >= count) continue;
            if (pending !== undefined && (id === pickaxe || mealCount(carried.filter(i => i.id === id)))) continue;
            throw new Error('Lost item ' + id + ' in the Heroes’ ice lair.');
        }
        return { s, kit };
    }
    const start = await check();
    let leg = locate(start.s.player);
    if (!leg) throw new Error('Unknown Heroes’ ice lair approach or tunnel.');
    if (returning && route.includes(leg)) leg = retreat[route.indexOf(leg)]!;
    questPhase(returning ? 'heroes-ice-lair-retreat' : 'heroes-ice-lair', { lifeId, leg, state: auditState(start.s) },
        returning ? 'Retracing the Ice Queen’s tunnels' : 'Tracing the Ice Queen’s tunnels');
    let activated = returning && start.kit.protected;
    let checkedLastPoint = false;
    for (;;) {
        const { s, kit } = await check();
        const p = s.player;
        const ladder: Ladder | undefined = leg.ladder;
        const stand: Tile = leg.stand;
        if (pending !== undefined && ladder) {
            if (at(p, ladder.landing)) {
                if (s.tick <= pending) {
                    await observe();
                    continue;
                }
                auditEvent('check', 'heroes-ice-lair-landing', { lifeId, returning, ladder, tick: s.tick, state: auditState(s) });
                leg = legs[ladder.next]!;
                pending = undefined;
                continue;
            }
            if (!at(p, stand)) throw new Error('Unexpected Heroes’ ice lair ladder landing.');
            // A lost dispatch acknowledgement can precede the actual teleport.
            // Wait for a fresh stationary observation before considering a rescan.
            if (s.tick < pending + 6 || p.animId >= 0) {
                await observe();
                continue;
            }
        }
        if (pending !== undefined && !returning) ready(s, kit);
        const walk = path(p, leg);
        if (!walk) throw new Error('Wrong tunnel in the Heroes’ ice lair.');
        if (sdk.getStateAge() >= 2000) continue;
        if (blocked(s)) {
            await bot.closeInterface();
            if (blocked((await check()).s)) await observe();
            continue;
        }
        const protect = needsProtection(s, ladder);
        // Taking hits throughout every bite can consume the whole reserve.
        // Restore cover first unless the last point may already be gone.
        if (needsMeal(p, kit.meals) && !(protect && !kit.protected && kit.prayer > 1)) {
            const food = s.inventory.find(i => mealCount([i]));
            if (food) {
                const eaten = await bot.eatFood(food);
                await sdk.waitForTicks(3);
                const healed = await freshHeroesState(ctx);
                // Incoming damage can exceed the bite. Verify consumption
                // independently of the net HP change, including both partial
                // cake stages, then recheck the living player before moving.
                const next = food.id === 1891 ? 1893 : food.id === 1893 ? 1895 : undefined;
                const before = countItems(s.inventory, food.id);
                const after = countItems(healed.inventory, food.id);
                if (healed.tick <= s.tick || healed.player.lifeId !== lifeId || after !== before - 1 ||
                    mealCount(healed.inventory) !== kit.meals - (next ? 0 : 1) ||
                    (next && countItems(healed.inventory, next) !== countItems(s.inventory, next) + 1))
                    throw new Error('Unconfirmed meal while leaving the ice lair.');
                starting.set(food.id, after);
                if (next) starting.set(next, countItems(healed.inventory, next));
                await check();
                auditEvent('check', 'heroes-ice-lair-heal', { lifeId, id: food.id, next, countBefore: before,
                    countAfter: after, before: p.hp, after: healed.player.hp, success: eaten.success,
                    tick: healed.tick, state: auditState(healed) });
                continue;
            }
        }
        if ((protect && !kit.protected) || (!protect && activated && kit.protected)) {
            // The inactive flag can arrive one frame before the last point vanishes.
            // On the way out, recheck once before waiting for a futile activation.
            if (returning && protect && kit.prayer === 1 && !checkedLastPoint) {
                checkedLastPoint = true;
                auditEvent('check', 'heroes-ice-lair-prayer-recheck', { lifeId, tick: s.tick, ...kit });
                await observe(s.tick);
                continue;
            }
            if (protect) await bot.activatePrayer(melee);
            else await bot.deactivatePrayer(melee);
            const after = await check();
            auditEvent('check', 'heroes-ice-lair-protection', { tick: after.s.tick, protect, ...after.kit });
            // Depletion may also land while the toggle is outstanding. Re-enter
            // the ordinary zero-Prayer retreat and recheck health before moving.
            if (returning && protect && after.kit.prayer === 0 && !after.kit.protected) {
                activated = false;
                auditEvent('setback', 'heroes-ice-lair-prayer-empty', { lifeId, tick: after.s.tick, ...after.kit });
                continue;
            }
            if (after.kit.protected !== protect) throw new Error('Unconfirmed Protect from Melee in the ice lair.');
            activated = protect;
            continue;
        }
        if (!at(p, stand)) {
            // Stay on the verified walking component. Recheck the kit and the
            // remaining path during the long loop around the Queen's chamber.
            const target = walk.waypoints[Math.min(12, walk.waypoints.length - 1)]!;
            const moved = await bot.walkTo(target.x, target.z, 0);
            const after = (await check()).s;
            auditEvent('check', 'heroes-ice-lair-walk', { lifeId, target, success: moved.success, state: auditState(after) });
            if (!at(after.player, target)) await observe();
            continue;
        }
        if (!ladder) {
            if (returning) return { next: 'west' } as const;
            const result = { next: 'ice-gloves', tick: s.tick, lifeId, ...kit,
                position: { x: p.worldX, z: p.worldZ, level: p.level } } as const;
            auditEvent('milestone', 'heroes-ice-lair-ready', { ...result, state: auditState(s) });
            return result;
        }
        const loc = (await sdk.scanNearbyLocs(4)).find(l => l.level === 0 && l.x === ladder.x && l.z === ladder.z &&
            l.id === ladder.id && l.reachable !== false &&
            l.optionsWithIndex.some(o => o.opIndex === 1 && o.text.toLowerCase() === ladder.option));
        // A scan from a disconnected client must not survive a reconnect.
        if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
        const before = await check();
        if (!at(before.s.player, stand) || blocked(before.s) ||
            needsMeal(before.s.player, before.kit.meals) ||
            (pending !== undefined && before.s.player.animId >= 0) ||
            (needsProtection(before.s, ladder) && !before.kit.protected)) continue;
        if (!returning) ready(before.s, before.kit);
        if (!loc) {
            auditEvent('setback', 'heroes-ice-lair-rescan', { ladder, tick: before.s.tick, lifeId });
            await observe(before.s.tick);
            continue;
        }
        if (pending !== undefined) auditEvent('setback', 'heroes-ice-lair-retry',
            { ladder, tick: before.s.tick, lifeId, previous: pending });
        pending = before.s.tick;
        const sent = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, 1);
        auditEvent('check', 'heroes-ice-lair-ladder', { lifeId, returning, ladder, stand, optionIndex: 1,
            tick: pending, success: sent.success, state: auditState(before.s) });
    }
}

// Keep the individual traversal observable without starting a supply trip.
export async function traverseHeroesIceLair(ctx: QuestContext, conservePrayer = false) {
    const result = await walkLair(ctx, false, conservePrayer);
    if (result.next !== 'ice-gloves') throw new Error('Unexpected outbound ice lair handoff.');
    return result;
}

// A pick lost inside the mountain cannot be replaced from the bank until
// the player can leave. First try a reachable replacement in this tunnel.
async function recoverExit(ctx: QuestContext, verify: () => ReturnType<typeof freshHeroesState>) {
    const { bot, sdk } = ctx;
    const s = await verify();
    if (s.inventory.length < 28) {
        const picks = eligibleMiningPickaxes(s);
        const ground = await sdk.scanGroundItems(10);
        const drop = ground.find(item => item.reachable === true && picks.some(p => p.id === item.id));
        const now = await verify();
        if (loadout(now).pickaxe) return;
        if (drop && now.player.worldX === s.player.worldX && now.player.worldZ === s.player.worldZ) {
            await bot.pickupItem(drop);
            const received = loadout(await verify()).pickaxe;
            auditEvent('check', 'heroes-ice-lair-ground', { id: drop.id, received });
            if (received) return;
        }
    }
    const now = await verify();
    const from = { x: now.player.worldX, z: now.player.worldZ, level: now.player.level };
    const exits = usableTeleports(travelCapabilities(now).teleports, from);
    if (!exits.length) throw new Error('No reachable pickaxe or usable teleport to leave the ice lair.');
    const moved = await bot.travelTo(west, { tolerance: 0 });
    const after = await verify();
    auditEvent('check', 'heroes-ice-lair-escape', { from, success: moved.success, state: auditState(after) });
    if (!at(after.player, west)) throw new Error('Could not verify the ice lair escape.');
}

function sameLife(ctx: QuestContext, entry: Awaited<ReturnType<typeof freshHeroesState>>) {
    return async () => {
        const s = await freshHeroesState(ctx);
        if (s.player.lifeId !== entry.player.lifeId || s.player.level !== 0 ||
            s.questPoints !== entry.questPoints || s.questJournal?.[7363] !== 'in-progress')
            throw new Error('Player, floor or quest changed during ice lair resupply.');
        return s;
    };
}

const west = { x: 2837, z: 3517, level: 0 };

// Leave the mountain on this life with any already recovered objectives.
// The caller decides whether to replenish supplies or continue the quest.
export async function retreatHeroesIceLair(ctx: QuestContext) {
    const entry = await freshHeroesState(ctx);
    const verify = sameLife(ctx, entry);
    const start = await verify();
    if (!locate(start.player)) throw new Error('Unknown Heroes’ ice lair return position.');
    if (!loadout(start).pickaxe) await recoverExit(ctx, verify);
    if (!at((await verify()).player, west)) {
        await walkLair(ctx, true);
        await verify();
        await leaveHeroesRockslide(ctx);
    }
    let after = await verify();
    // A partial cake leaves all eight meal slots filled. Without a bank
    // detour the altar step can then try to disable protection while the
    // last fight still registers. Keep cover until that flag clears.
    for (;;) {
        const { player: p, tick } = after;
        if (!at(p, west) && !at(p, { x: 2837, z: 3518 })) throw new Error('Missing west rockslide landing.');
        const kit = loadout(after);
        if (kit.objective || kit.meals < 8 || !kit.protected || !p.combat.inCombat) break;
        auditEvent('check', 'heroes-ice-west-combat', { lifeId: p.lifeId, tick, prayer: kit.prayer, hp: p.hp });
        await executionWait<void>(resolve => ctx.sdk.onStateUpdate(s => {
            if (s.tick > tick || !s.inGame || s.player?.isDead) resolve();
        }));
        after = await verify();
    }
    const { player: p, tick } = after;
    for (const id of [1580, 1583]) {
        if (countItems(after.inventory, id) + countItems(after.equipment, id) <
            countItems(entry.inventory, id) + countItems(entry.equipment, id)) throw new Error('Lost ice objective ' + id);
    }
    const result = { outcome: 'west', tick, lifeId: p.lifeId, position: { x: p.worldX, z: p.worldZ, level: p.level } } as const;
    auditEvent('milestone', 'heroes-ice-lair-returned', { ...result, state: auditState(after) });
    return result;
}

export async function continueHeroesIceLair(ctx: QuestContext, conservePrayer = false) {
    const verify = sameLife(ctx, await freshHeroesState(ctx));
    for (;;) {
        try {
            return await traverseHeroesIceLair(ctx, conservePrayer);
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Resupply)) throw error;
            const s = await verify();
            if (!locate(s.player)) throw error;
            const stock = loadout(s);
            auditEvent('setback', 'heroes-ice-lair-resupply', { reason: error.message, state: auditState(s) });
            // A saved objective supersedes the trip, even without mountain
            // prerequisites. Let the kit resolver confirm the item and journal.
            if (!stock.objective && !stock.pickaxe) {
                await recoverExit(ctx, verify);
                if (loadout(await verify()).pickaxe) continue;
            } else if (stock.pickaxe && stock.mining >= 50) {
                await retreatHeroesIceLair(ctx);
            }
            await verify();
            const kit = await prepareHeroesIceKit(ctx);
            await verify();
            if (kit.next !== 'rockslide') return kit;
            const slide = await crossHeroesRockslide(ctx);
            const after = await verify();
            if (slide.next !== 'ice-lair') return slide;
            if (after.prayers.prayerLevel === PRAYER_LEVELS[melee]) conservePrayer = true;
        }
    }
}
