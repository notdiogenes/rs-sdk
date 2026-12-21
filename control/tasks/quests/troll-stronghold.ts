import { createSupplyResolver } from '../supply-requirements';
import { resolveItemSupply } from '../supply-sources';
import { leaveGnomeStronghold } from '../gnome-stronghold';
import { auditEvent } from '../../../sdk/audit-trace';
import { PRAYER_INDICES } from '../../../sdk/types';
import { withVerifiedQuestCrossing } from '../../../sdk/obstacle';
import { crossAt, hasItem, leaveTenzingHut, openTenzingHut, position, reachDenulth, travel, type Tile } from './burthorpe-quest';
import { availableQuestTarget, bestQuestMeleeWeapon, equipQuestMeleeWeapon, fightQuestNpc, planQuestFight, questFood, questSkill, withQuestProtection } from './quest-combat';
import { continueDialog, openNearestQuestBank, prepareQuestStep, questPhase, readQuest, talk, travel as travelToDestination, waitForQuestJournal, type QuestContext } from './shared';
import { executeToolkitQuest, runToolkitQuest, toolkitJournal, toolkitLoc } from './toolkit-quest';
import { crossingPrayerPoints, crossThrowerTrolls, missilePrayerLevel, prayerPotion } from './troll-stronghold-pass';

const journal = 191;
const deathPlateau = 8438;
const boots = 3105;
const prisonKey = 3135;
const cellKey = 3136;
const dadId = 1125;
const generals = [1115, 1116, 1117];
const twigIds = [1126, 1128];
const generalHall: Tile = [2826, 10086];
const twigHall: Tile = [2834, 10079];
const doneTalking = [/i.ll be going now/i, /^nothing, thanks/i, /^no,? thanks/i, /^see you about denulth/i, /^that.s all, thanks/i];
const dadFight = { name: 'Dad', hitpoints: 120, incomingHit: 27, meleeLevel: 35, minimumFood: 4 };
const generalFight = { name: 'Troll General', hitpoints: 140, incomingHit: 38, meleeLevel: 35, minimumFood: 4 };
const twigFight = { name: 'Twig', hitpoints: 90, incomingHit: 13, meleeLevel: 30, minimumFood: 3 };
// All three fights and the obstacle/escape reserve must fit in one departure
// load; Dad alone can consume the old eight-food load.
const hillFoodReserve = 9;
const departureFood = dadFight.minimumFood + generalFight.minimumFood + twigFight.minimumFood + hillFoodReserve;
const postDadFood = generalFight.minimumFood + twigFight.minimumFood + 2;

type Region = 'south' | 'plateau' | 'band' | 'shortcut' | 'mid' | 'east' | 'arena' | 'north' |
    'pass' | 'mountain' | 'stronghold' | 'westLanding' | 'eastLanding' | 'prison' | 'unknown';

function region(ctx: QuestContext): Region {
    const p = position(ctx);
    if (!p) return 'unknown';
    const { worldX: x, worldZ: z, level } = p;
    if (z >= 10_000) {
        if (level === 0 && x >= 2880 && x <= 2935 && z <= 10045) return 'pass';
        if (x < 2816 || x > 2879 || z < 10046 || z > 10112) return 'unknown';
        if (level === 2) return 'stronghold';
        if (level === 1) return x >= 2848 && x <= 2858 && z >= 10100 ? 'eastLanding' : 'westLanding';
        if (level === 0 && (x <= 2843 || z >= 10102)) return 'prison';
        return 'unknown';
    }
    if (level !== 0 || z >= 6400) return 'unknown';
    if (x >= 2897 && x <= 2924 && z >= 3598 && z <= 3628) return 'arena';
    if (x >= 2816 && x <= 2940 && z >= 3648 && z <= 3720) return 'mountain';
    if (x >= 2880 && x <= 2935 && z >= 3629 && z <= 3647) return 'north';
    if (x >= 2880 && x <= 2896 && z >= 3612 && z <= 3628) return 'east';
    if (x >= 2861 && x <= 2877 && z >= 3615 && z <= 3628) return 'mid';
    if (x >= 2821 && x <= 2836 && z >= 3629 && z <= 3647) return 'shortcut';
    if (x >= 2826 && x <= 2858 && z >= 3612 && z <= 3628) return 'band';
    // The southern shelf and the corridor above the rocks are separate walkable regions.
    if (x >= 2830 && x <= 2885 && z >= 3585 && z <= 3611 &&
        (z >= 3607 || (z >= 3596 && (x >= 2880 || x + z >= 6478)) || z - x >= 761)) return 'plateau';
    return 'south';
}

type Passage = { from: Tile; loc: Tile; id: number | readonly number[]; to: Region; heal?: boolean };

const up: Passage = { from: [2880, 3593], loc: [2880, 3594], id: 3723, to: 'plateau' };
const down: Passage = { from: [2880, 3596], loc: [2880, 3595], id: 3722, to: 'south' };
const rockslideNorth: Passage = { from: [2856, 3611], loc: [2856, 3612], id: 3748, to: 'band', heal: true };
const rockslideSouth: Passage = { from: [2856, 3613], loc: [2856, 3612], id: 3748, to: 'plateau', heal: true };
const shortcut: Passage = { from: [2834, 3629], loc: [2834, 3628], id: 3748, to: 'band', heal: true };
const firstCliff: Passage = { from: [2858, 3626], loc: [2859, 3626], id: 3790, to: 'mid', heal: true };
const firstCliffBack: Passage = { from: [2861, 3626], loc: [2860, 3626], id: 3791, to: 'band', heal: true };
const secondCliff: Passage = { from: [2877, 3622], loc: [2878, 3622], id: 3791, to: 'east', heal: true };
const secondCliffBack: Passage = { from: [2880, 3622], loc: [2879, 3622], id: 3790, to: 'mid', heal: true };
const enterArena: Passage = { from: [2896, 3618], loc: [2897, 3618], id: 3782, to: 'arena' };
const leaveArenaWest: Passage = { from: [2897, 3618], loc: [2897, 3618], id: 3782, to: 'east' };
const leaveArenaNorth: Passage = { from: [2916, 3628], loc: [2916, 3629], id: 3785, to: 'north' };
const enterArenaNorth: Passage = { from: [2916, 3629], loc: [2916, 3629], id: 3785, to: 'arena' };
const enterPass: Passage = { from: [2904, 3643], loc: [2903, 3644], id: 3757, to: 'pass', heal: true };
const leavePass: Passage = { from: [2907, 10035], loc: [2906, 10036], id: 3758, to: 'mountain' };
const enterStronghold: Passage = { from: [2840, 3690], loc: [2839, 3689], id: 3771, to: 'stronghold', heal: true };
// m44_157: top exit 3774; quest_troll.rs2:_troll_stronghold_top_exit
// lands on (2840,3690), without the prison key or completed journal.
const leaveStrongholdTop: Passage = { from: [2837, 10090], loc: [2838, 10090], id: 3774, to: 'mountain' };
const enterPassNorth: Passage = { from: [2908, 3654], loc: [2907, 3652], id: 3757, to: 'pass' };
const leavePassSouth: Passage = { from: [2907, 10019], loc: [2906, 10017], id: 3758, to: 'north' };
const descendStronghold: Passage = { from: [2845, 10108], loc: [2843, 10108], id: 3789, to: 'westLanding' };
const ascendStronghold: Passage = { from: [2841, 10108], loc: [2842, 10108], id: 3788, to: 'stronghold' };
const prisonDoor: Passage = { from: [2847, 10107], loc: [2848, 10107], id: [3780, 3781], to: 'eastLanding' };
const descendPrison: Passage = { from: [2852, 10109], loc: [2852, 10107], id: 3789, to: 'prison' };
const leavePrison: Passage = { from: [2823, 10050], loc: [2823, 10048], id: 3761, to: 'shortcut' };

const climbRoute: Partial<Record<Region, Passage>> = {
    south: up, plateau: rockslideNorth, band: firstCliff, shortcut, mid: secondCliff, east: enterArena,
    arena: leaveArenaNorth, north: enterPass, pass: leavePass, mountain: enterStronghold,
    stronghold: descendStronghold, westLanding: prisonDoor, eastLanding: descendPrison,
};
const returnRoute: Partial<Record<Region, Passage>> = {
    prison: leavePrison, shortcut, band: rockslideSouth, plateau: down,
    arena: leaveArenaWest, east: secondCliffBack, mid: firstCliffBack,
    stronghold: leaveStrongholdTop, mountain: enterPassNorth, pass: leavePassSouth,
    north: enterArenaNorth, westLanding: ascendStronghold, eastLanding: descendPrison,
};

async function heal(ctx: QuestContext) {
    const p = position(ctx);
    if (!p || p.isDead) throw new Error('The character is unavailable or has died.');
    if (p.hp > Math.max(6, Math.ceil(p.maxHp / 2))) return;
    const food = ctx.sdk.findInventoryItem(questFood);
    if (!food) {
        if (p.hp <= 6) throw new Error('The character needs food before attempting another obstacle.');
        return;
    }
    const eaten = await ctx.bot.eatFood(food);
    if (!eaten.success) throw new Error(eaten.message);
}

async function pass(ctx: QuestContext, passage: Passage, dadDefeated?: boolean) {
    if (passage === enterStronghold) await crossThrowerTrolls(ctx);
    if (passage === enterPassNorth) await crossThrowerTrolls(ctx, 'east');
    if (passage === enterArenaNorth) {
        if (!(dadDefeated ?? (await journalState(ctx)).dadDefeated)) throw new Error('Dad has not surrendered; the arena exit is locked.');
        return withVerifiedQuestCrossing(ctx.sdk, 'troll-arena-exit-south', 'troll', () => crossPassage(ctx, passage));
    }
    if (passage === leaveArenaNorth) return crossDadArenaExit(ctx, dadDefeated);
    return crossPassage(ctx, passage);
}

function crossPassage(ctx: QuestContext, passage: Passage) {
    return crossAt(ctx, passage.from, passage.loc, passage.id, () => region(ctx) === passage.to, {
        attempts: passage.heal ? 8 : 4, recovery: passage.heal ? () => heal(ctx) : undefined, choices: doneTalking,
    });
}

export async function crossDadArenaExit(ctx: QuestContext, dadDefeated?: boolean) {
    // Read the actual surrender checkpoint, not the quest-complete colour. The
    // engine unlocks this gate at troll_defeated_dad, before Godric is rescued.
    if (!(dadDefeated ?? (await journalState(ctx)).dadDefeated)) throw new Error('Dad has not surrendered; the arena exit is locked.');
    await withVerifiedQuestCrossing(ctx.sdk, 'troll-arena-exit-north', 'troll', () => crossPassage(ctx, leaveArenaNorth));
}

async function readyBoots(ctx: QuestContext, buy: boolean) {
    const { sdk, bot } = ctx;
    if (sdk.getEquipment().some(item => item.id === boots)) return;
    if (buy) {
        await resolveItemSupply(ctx, {
            name: 'Climbing boots', itemId: boots, count: () => Number(hasItem(ctx, boots)),
            sources: [{ id: 'tenzing', async acquire() {
                await openTenzingHut(ctx);
                const shopMenu = /^can i buy some climbing boots/i;
                await talk(ctx, /^tenzing$/i, [], 35, shopMenu);
                const selected = await sdk.clickDialogByText(shopMenu);
                if (!selected.success) throw new Error(selected.message);
                await continueDialog(ctx, [/ok, sounds good/i, ...doneTalking], 35);
                await leaveTenzingHut(ctx);
            } }],
        });
    }
    const item = sdk.getInventory().find(entry => entry.id === boots);
    if (!item) throw new Error('Troll Stronghold needs climbing boots from Tenzing.');
    const result = await bot.equipItem(item);
    if (!result.success || !sdk.getEquipment().some(entry => entry.id === boots)) throw new Error(result.message);
}

async function journalState(ctx: QuestContext) {
    const text = await toolkitJournal(ctx, journal, /^troll stronghold$/i);
    return {
        accepted: /accepted the Troll Champion.s challenge/i.test(text),
        dadDefeated: /defeated the Troll Champion/i.test(text),
        prisonEntered: /found my way into the prison/i.test(text),
        godricFreed: /i.ve rescued Godric/i.test(text),
    };
}

function protectedFight(ctx: QuestContext, fight: typeof dadFight) {
    const meleePrayer = () => {
        const prayer = ctx.sdk.getPrayerState();
        return !!prayer && prayer.prayerPoints > 0 && prayer.activePrayers[PRAYER_INDICES.protect_from_melee] === true;
    };
    const usingPrayer = meleePrayer();
    const threat = usingPrayer ? { ...fight, incomingHit: 0 } : fight;
    return { threat, plan: planQuestFight(ctx, threat), stillProtected: () => !usingPrayer || meleePrayer() };
}

function prayerPoints(ctx: QuestContext) {
    return ctx.sdk.getPrayerState()?.prayerPoints ?? 0;
}

function needsPrayerRefill(ctx: QuestContext) {
    const level = questSkill(ctx, 'Prayer');
    return level >= missilePrayerLevel && prayerPoints(ctx) < (level >= 43 ? 35 : 2 * crossingPrayerPoints);
}

async function restoreHitpoints(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const player = position(ctx);
    if (!player || player.hp > player.maxHp * 0.7) return;
    while ((position(ctx)?.hp ?? 0) < player.maxHp * 0.9) {
        // Normal food can only be eaten once its two-tick cooldown has passed.
        await sdk.waitForTicks(3);
        const food = sdk.findInventoryItem(questFood);
        if (!food) break;
        const eaten = await bot.eatFood(food);
        if (!eaten.success) throw new Error(eaten.message);
    }
}

async function restoreBeforeClimb(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    if (needsPrayerRefill(ctx)) {
        questPhase('troll-stronghold-prayer', 'Recharge Prayer at the Burthorpe altar');
        const altars: readonly { tile: Tile; id: number }[] = [
            { tile: [2932, 3513], id: 411 },
            { tile: [2925, 3483], id: 410 },
        ];
        for (const { tile, id } of altars) {
            const [x, z] = tile;
            await travel(ctx, tile, 2);
            const altar = await toolkitLoc(ctx, x, z, [id]);
            const before = prayerPoints(ctx);
            const action = await bot.interactLoc(altar, /^pray-at$/i);
            await sdk.waitForCondition(() => !needsPrayerRefill(ctx), 8000, { expectedTimeout: true })
                .catch(() => null);
            const restored = !needsPrayerRefill(ctx);
            auditEvent('check', 'troll-stronghold-prayer-restored', {
                altarId: id, before, after: prayerPoints(ctx), outcome: restored ? 'complete' : 'failed', message: action.message,
            });
            if (restored) break;
        }
        if (needsPrayerRefill(ctx)) throw new Error('The Burthorpe altars did not replenish enough Prayer for the route.');
    }

    questPhase('troll-stronghold-heal', 'Restore hitpoints before climbing');
    await restoreHitpoints(ctx);
}

// Keep the confirmed journal checkpoint through this uninterrupted route.
// A redundant modal read beside the arena can time out after the climb.
export async function returnSouthForSupplies(ctx: QuestContext, dadDefeated: boolean) {
    while (region(ctx) !== 'south') {
        const current = region(ctx);
        const next = returnRoute[current];
        if (!next) throw new Error('Could not return from ' + current + ' to replenish supplies.');
        if (current === 'plateau') await readyBoots(ctx, false);
        await pass(ctx, next, dadDefeated);
    }
}

async function defeatDad(ctx: QuestContext, accepted: boolean) {
    const { sdk } = ctx;
    questPhase('troll-stronghold-dad', 'Defeat Dad in the arena');
    await equipQuestMeleeWeapon(ctx);
    await travel(ctx, [2908, 3614]);
    await withQuestProtection(ctx, ['protect_from_melee'], async () => {
        if (!accepted) {
            const beforeTalk = sdk.getState()?.tick ?? 0;
            const approached = await ctx.bot.talkTo(/^(dad|troll champion)$/i);
            if (approached.success || sdk.getDialog()?.isOpen) {
                await continueDialog(ctx, [/i accept your challenge/i, ...doneTalking]);
            } else {
                // The arena hint can hide the accepted challenge in the journal.
                const refused = sdk.getState()?.gameMessages.some(message => message.tick >= beforeTalk &&
                    /^he doesn.t seem interested in talking right now\.$/i.test(message.text));
                const alreadyFighting = sdk.getNearbyNpcs().find(npc => npc.id === dadId)?.inCombat || position(ctx)?.combat.inCombat;
                if (!refused && !alreadyFighting) throw new Error(approached.message);
                auditEvent('check', 'troll-stronghold-dad-challenge', { outcome: 'resume', refused, alreadyFighting });
            }
        }
        const { threat, plan, stillProtected } = protectedFight(ctx, dadFight);
        const state = await sdk.waitForCondition(s => !!availableQuestTarget(s, dadId), 10_000);
        const target = availableQuestTarget(state, dadId)!;
        // The journal flag is set when the surrender dialogue is queued.
        await fightQuestNpc(ctx, target, threat, plan, {
            protectedFromDamage: stillProtected,
            retreat: () => pass(ctx, leaveArenaWest),
            won: () => sdk.getDialog()?.isOpen === true,
        });
        await continueDialog(ctx, doneTalking);
    });
    if (!(await journalState(ctx)).dadDefeated) throw new Error('The journal did not confirm that Dad surrendered.');
}

async function lootKey(ctx: QuestContext, key: number, waitForDrop = false) {
    const { sdk, bot } = ctx;
    if (hasItem(ctx, key)) return true;
    for (let attempt = 0; attempt < (waitForDrop ? 6 : 1); attempt++) {
        const drop = (await sdk.scanGroundItems(16)).find(item => item.id === key && item.reachable !== false);
        if (drop) {
            const picked = await bot.pickupItem(drop);
            if (picked.success && hasItem(ctx, key)) return true;
        }
        if (waitForDrop) await sdk.waitForTicks(2);
    }
    return false;
}

async function keyFight(ctx: QuestContext, ids: number[], fight: typeof dadFight, key: number, retreat: Tile) {
    await equipQuestMeleeWeapon(ctx);
    const state = await ctx.sdk.waitForCondition(s => ids.some(id => !!availableQuestTarget(s, id)), 12_000);
    const target = ids.flatMap(id => availableQuestTarget(state, id) ?? []).sort((a, b) => a.distance - b.distance)[0]!;
    await withQuestProtection(ctx, ['protect_from_melee'], async () => {
        const { threat, plan, stillProtected } = protectedFight(ctx, fight);
        await fightQuestNpc(ctx, target, threat, plan, {
            retreat: () => travel(ctx, retreat, 0),
            protectedFromDamage: stillProtected,
            urgentFood: fight === generalFight && threat.incomingHit > 0,
            won: () => hasItem(ctx, key) || !!ctx.sdk.getState()?.groundItems.some(item => item.id === key),
        });
    });
    if (!await lootKey(ctx, key, true)) throw new Error(fight.name + ' did not yield the expected key. Check the ground and bank.');
}

async function getPrisonKey(ctx: QuestContext) {
    questPhase('troll-stronghold-prison-key', 'Get the prison key from a Troll General');
    if (await lootKey(ctx, prisonKey)) return;
    await travel(ctx, generalHall);
    if (!await lootKey(ctx, prisonKey)) await keyFight(ctx, generals, generalFight, prisonKey, [2837, 10090]);
}

async function freeGodric(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('troll-stronghold-godric', 'Free Godric from his cell');
    if (!await lootKey(ctx, cellKey)) {
        await travel(ctx, twigHall, 1);
        if (questSkill(ctx, 'Thieving') >= 30) {
            for (let attempt = 0; attempt < 6 && !hasItem(ctx, cellKey); attempt++) {
                const asleep = sdk.getNearbyNpcs().find(npc => npc.id === 1128);
                if (asleep) {
                    const action = await sdk.sendInteractNpc(asleep.index, 3);
                    if (!action.success) throw new Error(action.message);
                }
                await sdk.waitForTicks(5);
                await heal(ctx);
            }
        }
        if (!await lootKey(ctx, cellKey)) await keyFight(ctx, twigIds, twigFight, cellKey, [2839, 10086]);
    }

    await crossAt(ctx, [2832, 10078], [2832, 10078], 3767, () => !hasItem(ctx, cellKey));
    await continueDialog(ctx, doneTalking);
    if (!(await journalState(ctx)).godricFreed) throw new Error('The journal did not confirm that Godric was freed.');
}

const departureItems = /climbing boots|coins|key|rune|weapon|dagger|sword|scimitar|battleaxe|mace|claws|halberd|spear|axe|lobster|shark|swordfish|tuna|trout|salmon|cake|bread|cooked meat|cooked chicken|prayer potion/i;

export async function prepareDeparture(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('troll-stronghold-supplies', 'Prepare climbing boots and combat supplies');
    const coins = sdk.getEquipment().some(item => item.id === boots) || hasItem(ctx, boots) ? 0 : 12;
    const foodNeeded = Math.max(0, departureFood - sdk.countInventoryItems(questFood));
    const started = readQuest(ctx, journal) === 'in-progress';
    const bankForPotion = (coins > 0 || foodNeeded > 0 || started) &&
        questSkill(ctx, 'Prayer') >= missilePrayerLevel && !sdk.findInventoryItem(prayerPotion);
    await leaveTenzingHut(ctx);
    await leaveGnomeStronghold(ctx);
    await prepareQuestStep(ctx, {
        bank: [2809, 3441], slots: 4 + foodNeeded + Number(bankForPotion),
        keep: departureItems,
        withdraw: [
            { name: 'Coins', id: 995, count: coins },
            { name: 'Climbing boots', id: boots, count: Number(coins > 0) },
            { name: 'Prison key', id: prisonKey, count: Number(started) },
            { name: 'Cell key 1', id: cellKey, count: Number(started) },
            { name: 'Shark', count: foodNeeded ? sdk.countInventoryItems(/^shark$/i) + foodNeeded : 0 },
            { name: 'Prayer potion(3)', count: Number(bankForPotion) },
        ].filter(supply => supply.count > 0),
    });
    const resolver = createSupplyResolver(ctx);
    const bank = { bank: 'nearest' as const, keep: departureItems };
    if (sdk.countInventoryItems(questFood) < departureFood) {
        await resolver.ensureFood(departureFood - sdk.countInventoryItems(/^bread$/i), bank);
    }
    // Food purchases can spend the coins originally set aside for Tenzing.
    if (!hasItem(ctx, boots) && !sdk.getEquipment().some(item => item.id === boots)) {
        await resolver.ensureCoins(12, { ...bank, slots: 2 });
    }
    if (sdk.countInventoryItems(questFood) < departureFood) throw new Error('Food lost while preparing climbing boots.');
    await prepareQuestStep(ctx, { ...bank, slots: 4 });
    await readyBoots(ctx, true);
    // Use the carried melee kit before looking in the bank. An empty bank
    // does not invalidate the existing maxed-melee unarmed route.
    if (!await equipQuestMeleeWeapon(ctx)) {
        await openNearestQuestBank(ctx);
        try {
            const weapon = bestQuestMeleeWeapon(ctx, sdk.getBankItems());
            if (weapon) {
                const taken = await ctx.bot.withdrawItem(weapon, 1, { asNote: false });
                if (!taken.success) throw new Error(taken.message);
            }
        } finally {
            const closed = await ctx.bot.closeBank();
            if (!closed.success) throw new Error(closed.message);
        }
        await equipQuestMeleeWeapon(ctx);
    }
    // A previous attempt may have reached the bank with low HP and no food.
    // Heal using the newly resolved kit and replenish what was consumed.
    await restoreHitpoints(ctx);
    if (sdk.countInventoryItems(questFood) < departureFood) await resolver.ensureFood(departureFood - sdk.countInventoryItems(/^bread$/i), bank);
    if (sdk.countInventoryItems(questFood) < departureFood) throw new Error('Food lost while restoring Hitpoints.');
}

async function stagesForQuest(ctx: QuestContext) {
    if (ctx.sdk.getDialog()?.isOpen) {
        const closed = await ctx.sdk.sendCloseModal();
        if (!closed.success) throw new Error(closed.message);
        await ctx.sdk.waitForCondition(s => !s.dialog.isOpen, 5000);
    }
    await waitForQuestJournal(ctx, deathPlateau, 'available', 12_000);
    if (readQuest(ctx, deathPlateau) !== 'complete') throw new Error('Complete Death Plateau before starting Troll Stronghold.');

    let current = region(ctx);
    let stage = await journalState(ctx);
    if (current === 'unknown') {
        await travelToDestination(ctx, 2896, 3531, 0);
        current = region(ctx);
    }
    if (!stage.godricFreed && questSkill(ctx, 'Agility') < 15) throw new Error('Troll Stronghold needs 15 Agility.');
    if (!stage.dadDefeated && ['plateau', 'band', 'shortcut', 'mid', 'east', 'arena'].includes(current) && needsPrayerRefill(ctx)) {
        questPhase('troll-stronghold-prayer-retreat', 'Return from the cliffs to replenish Prayer');
        await returnSouthForSupplies(ctx, stage.dadDefeated);
        current = region(ctx);
    }
    if (current === 'south' && !stage.godricFreed) {
        await restoreBeforeClimb(ctx);
        await prepareDeparture(ctx);
        if (readQuest(ctx, journal) === 'not-started') {
            await reachDenulth(ctx);
            await talk(ctx, /^denulth$/i, [/how goes your fight with the trolls/i, /is there anything i can do to help/i, /i.ll get godric back/i, ...doneTalking]);
            if (readQuest(ctx, journal) !== 'in-progress') throw new Error('Denulth did not start Troll Stronghold.');
        }
    }

    let restocks = 0;
    async function restockCombatKit() {
        questPhase('troll-stronghold-resupply', 'Return to Burthorpe to replenish combat supplies');
        await returnSouthForSupplies(ctx, stage.dadDefeated);
        await restoreBeforeClimb(ctx);
        await prepareDeparture(ctx);
        if (++restocks > 3) throw new Error('Troll Stronghold repeatedly exhausted its combat supplies; returned to Burthorpe.');
    }
    const needsPostDadFood = () => !stage.prisonEntered && !hasItem(ctx, prisonKey) &&
        ctx.sdk.countInventoryItems(questFood) < postDadFood;
    while (!stage.godricFreed) {
        current = region(ctx);
        // Recheck at legal handoffs and on resume, before committing to the
        // thrower pass or the general fight. Never try the parent bank from
        // upstairs; retreat via the known top exit and verified passages.
        if (stage.dadDefeated && needsPostDadFood() &&
            ['arena', 'north', 'pass', 'mountain', 'stronghold', 'westLanding'].includes(current)) {
            await restockCombatKit();
            continue;
        }
        questPhase('troll-stronghold-route', { region: current }, 'Follow the route to Troll Stronghold');
        if (current === 'prison') {
            await freeGodric(ctx);
            stage = await journalState(ctx);
            break;
        }
        if (current === 'arena' && !stage.dadDefeated) {
            await defeatDad(ctx, stage.accepted);
            stage = await journalState(ctx);
            if (stage.dadDefeated && needsPostDadFood()) {
                await restockCombatKit();
                continue;
            }
        }
        if (current === 'stronghold' && !stage.prisonEntered && !hasItem(ctx, prisonKey)) await getPrisonKey(ctx);
        if (current === 'westLanding' && !stage.prisonEntered && !hasItem(ctx, prisonKey)) {
            await pass(ctx, ascendStronghold);
            continue;
        }
        if (current === 'south' || current === 'plateau') await readyBoots(ctx, current === 'south');
        const next = climbRoute[current];
        if (!next) throw new Error('Could not place the character on the Troll Stronghold route (' + current + ').');
        await pass(ctx, next, stage.dadDefeated);
    }

    questPhase('troll-stronghold-return', 'Return to Dunstan');
    if (position(ctx)?.combat.inCombat === false) await restoreHitpoints(ctx);
    while ((current = region(ctx)) !== 'south') {
        const next = returnRoute[current] ?? climbRoute[current];
        if (!next) throw new Error('Could not find the return route from ' + current + '.');
        if (current === 'plateau') await readyBoots(ctx, false);
        if (current === 'westLanding' && !stage.prisonEntered) throw new Error('The prison route is still locked.');
        await pass(ctx, next, stage.dadDefeated);
    }
    await travel(ctx, [2919, 3576]);
    await talk(ctx, /^dunstan$/i, doneTalking);
}

export function trollStronghold(ctx: QuestContext) {
    return executeToolkitQuest(ctx, 'Troll Stronghold', journal, stagesForQuest);
}

if (import.meta.main) await runToolkitQuest('Troll Stronghold', journal, stagesForQuest, null);
