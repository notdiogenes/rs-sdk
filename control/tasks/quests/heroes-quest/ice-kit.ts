import { countItems } from '../../../../sdk/action-quantity';
// The executable is still awaiting this route. A dynamic import of it would wait on itself.
import { readResumedHeroesJournal } from '../heroes-quest';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { PRAYER_INDICES, PRAYER_LEVELS, type BotWorldState } from '../../../../sdk/types';
import { mealCount, mealItems } from '../../food';
import { onEntrana } from '../../food-ingredients';
import { ensureUsablePickaxe, type PickaxeOptions } from '../../mining-pickaxes';
import { ensureQuestMeals, type QuestMealOptions } from '../../quest-meals';
import { eligibleMiningPickaxes, miningPickaxes } from '../../supply-requirements';
import { itemNamed, prepareQuestStep, questPhase, travel, type QuestContext } from '../shared';

const feather = 1583, gloves = 1580, meals = 8;
const meleePrayer = PRAYER_LEVELS[PRAYER_INDICES.protect_from_melee]!;
const west = [2837, 3517] as const;
// Retain the other objectives, both gang kits and the active eel ingredients.
const reserved = [
    1577, 1579, gloves, 1581, 1582, feather, 1584, 1585, 1586, 1588, 1590, 1591,
    2148, 2149, 97, 255, 227, 307, 313, 1540, 1165, 1125, 1077, 556, 558,
];
const protectedKit = [...reserved, ...miningPickaxes.map(pick => pick.id)];
const mining = (s: BotWorldState) => s.skills.find(skill => skill.name === 'Mining')?.level ?? 0;
const atSlide = (s: BotWorldState) => s.player?.worldX === west[0] && s.player.worldZ === west[1] && s.player.level === 0;
type IceKitOptions = {
    pickaxe?: Pick<PickaxeOptions, 'itemId' | 'unavailable' | 'trailCasketId'>;
    meals?: Pick<QuestMealOptions, 'unavailable'>;
};
const gloveSource = (s: BotWorldState) => s.equipment.some(i => i.slot === 9 && i.id === gloves)
    ? 'worn' : countItems(s.inventory, gloves) ? 'pack' : undefined;

function checkLevels(s: BotWorldState) {
    // The slide checks current Mining. Protection is the chosen combat plan.
    if (mining(s) < 50) throw new Error('The rockslide requires 50 current Mining.');
    if (s.prayers.prayerLevel < meleePrayer) throw new Error('The ice route uses Protect from Melee at Prayer 43.');
}

async function restorePrayer(ctx: QuestContext, current: () => BotWorldState) {
    const { sdk, bot } = ctx;
    if (current().prayers.activePrayers.some(Boolean)) {
        if (current().player?.combat.inCombat) throw new Error('Cannot suspend protection during combat.');
        const result = await bot.deactivateAllPrayers();
        if (current().prayers.activePrayers.some(Boolean)) throw new Error(result.message);
    }
    const before = current().prayers;
    if (before.prayerPoints >= before.prayerLevel) return;
    // m45_54, local (45,27). Approach the outdoor 2x2 Guthix altar from
    // the south. The Chaos altar at (2932,3513) triggers wilderness_warning.
    questPhase('heroes-ice-prayer', 'Restoring Prayer at the altar of Guthix in Taverley');
    await travel(ctx, 2925, 3482, 0);
    function atAltar() {
        const s = current();
        if (s.player?.level !== 0 || s.player.worldX !== 2925 || s.player.worldZ !== 3482 ||
            s.modalInterface !== -1 || s.modalOpen || s.dialog.isOpen || s.dialog.isWaiting || sdk.isBankOpen())
            throw new Error('Could not verify the south approach to the Guthix altar.');
        return s;
    }
    atAltar();
    const altar = (await sdk.scanNearbyLocs(8)).find(loc =>
        loc.id === 410 && loc.level === 0 && loc.x === 2925 && loc.z === 3483 && loc.reachable === true &&
        loc.optionsWithIndex.some(o => o.opIndex === 1 && /^pray-at$/i.test(o.text)));
    const start = atAltar();
    if (!altar) throw new Error('Could not find a reachable Guthix altar.');
    const action = await bot.interactLoc(altar, /^pray-at$/i);
    await sdk.waitForCondition(s => s.prayers.prayerPoints >= s.prayers.prayerLevel, 8000,
        { expectedTimeout: true }).catch(() => null);
    const after = current().prayers;
    auditEvent('check', 'heroes-ice-prayer', { before: before.prayerPoints, after: after.prayerPoints,
        loc: altar.id, x: altar.x, z: altar.z, lifeId: start.player?.lifeId, state: auditState(start),
        message: action.message, tick: current().tick });
    if (after.prayerPoints < after.prayerLevel) throw new Error('Guthix altar did not restore Prayer.');
}

// The caller owns the life-scoped executionContext and restarts on a new life.
// Pass only the journal page just read during the same acceptance/resume attempt.
export async function prepareHeroesIceKit(ctx: QuestContext, page?: string, options: IceKitOptions = {}) {
    const usablePick = (s: BotWorldState) => eligibleMiningPickaxes(s).find(pick =>
        (!options.pickaxe?.itemId || pick.id === options.pickaxe.itemId) &&
        (countItems(s.inventory, pick.id) || s.equipment.some(i => i.slot === 3 && i.id === pick.id)));
    const { sdk, bot } = ctx;
    const lifeId = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 ||
            s.player.lifeId !== lifeId || sdk.getStateAge() >= 2000)
            throw new Error('Heroes’ ice kit requires a fresh state from the same living player.');
        if (s.questJournal?.[7363] !== 'in-progress') throw new Error('Heroes’ Quest must be active.');
        return s;
    }
    const entry = current();
    questPhase('heroes-ice-kit', { state: auditState(entry), lifeId }, 'Checking ice gloves and mountain supplies');
    const saved = reserved.map(id => ({ id, pack: countItems(entry.inventory, id), worn: countItems(entry.equipment, id) }))
        .filter(item => item.pack || item.worn);
    function verify() {
        const s = current();
        const lost = saved.find(i => countItems(s.inventory, i.id) < i.pack || countItems(s.equipment, i.id) < i.worn);
        if (lost) throw new Error('Lost protected Heroes’ Quest item ' + lost.id);
        return s;
    }
    function ready(next: 'eel-kit' | 'entrana' | 'rockslide', source: string) {
        const s = verify();
        if (sdk.isBankOpen() || s.dialog.isOpen || s.modalInterface !== -1)
            throw new Error('Interface still open at the Heroes’ ice kit handoff.');
        const result = { next, source, tick: s.tick, lifeId,
            itemId: next === 'eel-kit' ? feather : next === 'entrana' ? gloves : usablePick(s)?.id,
            position: { x: s.player!.worldX, z: s.player!.worldZ, level: s.player!.level },
            mining: mining(s), pickaxe: usablePick(s)?.id, meals: mealCount(s.inventory),
            prayer: s.prayers.prayerPoints, freeSlots: 28 - s.inventory.length };
        auditEvent('decision', 'heroes-ice-kit-route', result);
        auditEvent('milestone', 'heroes-ice-kit-ready', { ...result, state: auditState(s) });
        return result;
    }
    if (entry.modalOpen || entry.dialog.isOpen) await bot.closeInterface();
    if (countItems(verify().inventory, feather)) return ready('eel-kit', 'pack');

    const keep = new RegExp(['^(?:Coins|Bread)$', ...mealItems.map(i => itemNamed(i.name).source),
        ...entry.inventory.filter(i => protectedKit.includes(i.id)).map(i => itemNamed(i.name).source)].join('|'), 'i');
    const space = { bank: 'nearest' as const, slots: 1, keep,
        bankIfNeeded: (item: BotWorldState['inventory'][number]) =>
            !!mealCount([item]) && mealCount(verify().inventory) - item.count >= meals };

    // hero_journal.rs2 uses obj_gettotal (inventory + worn + bank). Its explicit
    // absence lines avoid a bank detour on a stocked start. Verify positive
    // claims with the real item before skipping any part of the route.
    if (page === undefined) {
        // The final hit can interrupt this page after returning west. Keep
        // the retry inside the read, before any supply or bank action.
        verify();
        page = await readResumedHeroesJournal(ctx);
    }
    const held = gloveSource(verify());
    const missingFeather = /Entranan firebird feather\./i.test(page) && !/Entranan firebird feather - I now have one!/i.test(page);
    if (!missingFeather || (!held && !/where I can find an Entrana firebird/i.test(page))) {
        const withdrawals = [{ id: feather, name: 'Fire feather', count: 1 }];
        if (!held) withdrawals.push({ id: gloves, name: 'Ice gloves', count: 1 });
        for (let attempt = 1; ; attempt++) {
            let requested: number | undefined;
            try {
                await prepareQuestStep(ctx, { ...space, withdraw: withdrawals, withdrawAny: true,
                    selectWithdrawals(stock) {
                        verify();
                        const item = withdrawals.find(option => stock.some(i => i.id === option.id && i.count > 0));
                        requested = item?.id;
                        auditEvent('check', 'heroes-ice-bank', { requested, attempt, tick: current().tick,
                            stock: stock.filter(i => i.id === feather || i.id === gloves) });
                        return item ? [item] : [];
                    },
                });
            } catch (error) {
                throwIfExecutionAborted();
                if (!requested || !(error instanceof Error) || !error.message.startsWith('Could not withdraw ')) throw error;
            }
            if (!requested || countItems(verify().inventory, requested)) break;
            auditEvent('setback', 'heroes-ice-withdraw-missing', { requested, attempt, state: auditState(verify()) });
            if (attempt >= 2) throw new Error('Unconfirmed quest withdrawal ' + requested);
            await sdk.waitForTicks(2);
            if (countItems(verify().inventory, requested)) break;
        }
        if (countItems(verify().inventory, feather)) return ready('eel-kit', 'bank');
    }
    if (gloveSource(verify())) return ready('entrana', held ?? 'bank');

    // Recounting meals after a heal must retain the acquisition that supplied
    // this pickaxe. A lost or changed tool needs its own resolver receipt.
    let tool: { itemId: number; source: string } | undefined;
    for (;;) {
        checkLevels(verify());
        // Pickaxes cannot board for Entrana. Resolve a local meal shortage before leaving for the tool.
        if (onEntrana(ctx) && !usablePick(current()) && mealCount(current().inventory) < meals) {
            await ensureQuestMeals(ctx, meals, { ...options.meals, protectIds: protectedKit, freeSlots: 1 });
            verify();
        }
        if (!usablePick(current()) && current().inventory.length === 28) await prepareQuestStep(ctx, space);
        const carried = usablePick(verify());
        if (!tool || carried?.id !== tool.itemId) {
            const { itemId, source } = await ensureUsablePickaxe(ctx, { ...options.pickaxe, keep });
            tool = { itemId, source };
        }
        verify();
        await ensureQuestMeals(ctx, meals, { ...options.meals, protectIds: protectedKit, freeSlots: 1 });
        const stocked = verify();
        if (stocked.player!.hp <= stocked.player!.maxHp * 0.7) {
            const food = stocked.inventory.find(i => mealCount([i]));
            if (!food) throw new Error('Missing meal for mountain approach.');
            const eaten = await bot.eatFood(food);
            auditEvent('check', 'heroes-ice-heal', { id: food.id, before: stocked.player!.hp,
                after: verify().player!.hp, message: eaten.message });
            await sdk.waitForTicks(3);
            continue; // Recount the meal reserve even when the bite only reduced a cake.
        }
        await restorePrayer(ctx, verify);
        checkLevels(verify());
        if (!atSlide(current())) {
            questPhase('heroes-ice-approach', 'Approaching the west side of the rockslide');
            await travel(ctx, ...west, 0);
            if (!atSlide(verify())) {
                auditEvent('setback', 'heroes-ice-arrival-missing', { state: auditState(verify()) });
                await sdk.waitForTicks(2);
                if (!atSlide(verify())) {
                    const walked = await bot.walkTo(...west, 0);
                    auditEvent('check', 'heroes-ice-walk', { success: walked.success, state: auditState(verify()) });
                }
            }
        }
        verify();
        await sdk.waitForTicks(1);
        const arrival = verify();
        checkLevels(arrival);
        auditEvent('check', 'heroes-ice-position', { expected: { x: west[0], z: west[1], level: 0 },
            arrived: atSlide(arrival), state: auditState(arrival) });
        if (!atSlide(arrival)) throw new Error('Did not reach the west side of the rockslide on plane 0.');
        if (usablePick(arrival)?.id === tool.itemId && mealCount(arrival.inventory) >= meals && arrival.inventory.length < 28 &&
            arrival.prayers.prayerPoints >= arrival.prayers.prayerLevel &&
            arrival.player!.hp > arrival.player!.maxHp * 0.7) return ready('rockslide', tool.source);
        auditEvent('setback', 'heroes-ice-kit-changed', { state: auditState(arrival) });
    }
}
