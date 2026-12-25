import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { executionContext, executionWait, throwIfExecutionAborted } from '../../../sdk/execution-context';
import { defineFleetTask, taskEnv } from '../../fleet-task';
import { inMerlinWilderness, leaveMerlinWilderness, prepareMerlinWilderness } from './merlins-crystal-wilderness';
import type { BotWorldState, NearbyNpc } from '../../../sdk/types';
import { carriedCandle, findMerlinCandle } from '../merlin-candles';
import { ensureBread } from '../bread';
import { collectMerlinsBatBones, collectMerlinsWax, merlinsLoadoutReady, merlinsTinderboxId, merlinsWaxPage,
    nearMerlinsBatGround, nearMerlinsBeehives, prepareMerlinsCrystal, recoverMerlinsTinderbox } from './merlins-crystal-supplies';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood } from './quest-combat';
import { changeFloor, continueDialog, journalText, prepareQuestStep, questPhase, readQuest, travel, walk, waitForQuestJournal, type QuestContext } from './shared';
import { toolkitLoc } from './toolkit-quest';

const journal = 7368;
const title = /^Merlin's Crystal$/i;
const yes = /^yes\.?$/i;
const crateInterior = [2778, 9839] as const;
const catherbyLanding = [2802, 3441] as const;
const outboundCrateId = 63;
const outboundCrateTile = [2801, 3442] as const;
const outboundApproaches = [catherbyLanding, [2801, 3441]] as const;
const candleShop = [2800, 3439] as const;
const candleMakerId = 562;
const askBlackCandle = /^have you got any black candles\?$/i;
const waxReminder = /have you got any wax yet\?/i;
const waxOffer = /if you can bring me a bucket\s+full of wax/i;
const waxAnswer = /yes,\s+i have some now\./i;
const waxExchange = /you exchange the wax with the candle maker for a black candle/i;
const waxBucketId = 30;
const unlitBlackCandleId = 38;
const litBlackCandleId = 32;
const candleContinue = /^click here to continue$/i;
const candleRequestPages = /would you be interested|have you got any black candles|black candles\?+|bad luck|i will pay good money|i still dunno|i'll supply you with a black candle/i;
const ladyLake = [2924, 3405] as const;
const ladyId = 250;
const seekExcalibur = /^i seek the sword excalibur\.$/i;
const ladyTestDirections = /travel to port sarim.*upstairs room of the jeweller/i;
const ladyTestFinished = /that seems easy enough/i;
const ladyTestPages = /good day to you|i seek the sword excalibur|artefact in my possession|not an artefact to be given away|one who is worthy and good|how am i meant to prove|i shall set a test for you/i;
const jewellerLadder = [3013, 3244] as const;
const jewellerLanding = [3013, 3245] as const;
const jewellerApproaches = [[3014, 3244], jewellerLanding] as const;
const jewellerRefusal = /am here for excalibur|don't think you are worthy enough|come back when you are a better person/i;
const jewellerLastPage = /come back when you are a better person/i;
const jewellerTransitions = {
    up: { id: 60, option: 'Climb-up', plane: 0, targetPlane: 1, approaches: jewellerApproaches },
    down: { id: 1746, option: 'Climb-down', plane: 1, targetPlane: 0, approaches: [jewellerLanding] },
} as const;
const keepLanding = [2778, 3401] as const;
const returnCrateTile = [2779, 3401] as const;
const returnCrateId = 64;
const returnCrateApproaches = [keepLanding, [2779, 3400]] as const;
const pierKnightId = 237;
const pierKnightFight = { name: 'Renegade Knight', hitpoints: 48, incomingHit: 5, minimumFood: 0, meleeLevel: 1 };
const hideInCrate = /would you like to hide inside the crate/i;
const keepStairs = [
    { plane: 0, tile: [2769, 3404], approach: [2769, 3403], landing: [2769, 3407] },
    { plane: 1, tile: [2769, 3398], approach: [2769, 3397], landing: [2769, 3401] },
] as const;
const keepDescent = [
    { id: 1723, option: 'Climb-down', plane: 2, tile: [2769, 3399], approach: [2769, 3401], landing: [2769, 3397], landingPlane: 1 },
    { id: 1723, option: 'Climb-down', plane: 1, tile: [2769, 3405], approach: [2769, 3407], landing: [2769, 3403], landingPlane: 0 },
] as const;
const keepDoor = [
    { id: 71, option: 'Open', plane: 0, tile: [2763, 3402], approach: [2764, 3402], landing: [2763, 3402], landingPlane: 0 },
    { id: 72, option: 'Open', plane: 0, tile: [2763, 3401], approach: [2764, 3401], landing: [2763, 3401], landingPlane: 0 },
] as const;
type KeepExitTransition = (typeof keepDescent)[number] | (typeof keepDoor)[number];
const mordredRoom = [2769, 3403] as const;
const mordredFightApproaches = [[2769, 3402], [2768, 3403], mordredRoom] as const;
const mordredId = 247;
const morganId = 248;
const mordredFight = { name: 'Sir Mordred', hitpoints: 38, incomingHit: 4, minimumFood: 1, meleeLevel: 1 };
const mordredMeals = new RegExp(`(?!bread$)${questFood.source}`, questFood.flags);
const askMorgan = /^tell me how to untrap Merlin and I might\.?$/i;
const finishMorgan = /^ok i will go do all that\.?$/i;
const mordredLoadoutBlock = 'merlins-crystal-combat-loadout';
const ritualSymbol = [2780, 3515] as const;
const ritualApproaches = [ritualSymbol, [2779, 3515]] as const;
const ritualRetreat = [2768, 3515] as const;
const ritualLanding = [2778, 3515] as const;
const bindingAltar = [3239, 3608] as const;
const bindingAltarId = 61;
const bindingAltarApproaches = [[3239, 3607], [3240, 3607]] as const;
const wordsMemorised = /magic words from the Chaos Altar memorised/i;
const altarInscription = /small inscription at the bottom of the altar.*snarthon candtrick termanto/i;
const thrantaxId = 238;
const bindingWords = /^snarthon candtrick termanto$/i;
const ritualPages = /suddenly a mighty spirit|what were those magic words|snarthon|candtrick|termanto|graaa+|grant thee a boon|wish to free merlin|the deed is done|snarthtrick|candato|termon|snarthanto|candon|termtrick/i;
const excalibur = { id: 35, name: 'Excalibur', count: 1 };
const breadForSword = { id: 2309, name: 'Bread', count: 1 };
const jewellerDoor = { id: 59, tile: [3016, 3246] as const, approach: [3018, 3248] as const };
const breadDoorApproach = [3017, 3246] as const;
const alternateBreadApproach = [3017, 3247] as const;
const jewellerDoorInside = [3015, 3246] as const;
const beggarId = 252;
const acceptBreadOffer = /^(?:yes certainly\.|yes, here you go\.)$/i;
const declineBreadOffer = /^no i don't have any bread with me\.$/i;
const breadRequestText = /family and i are starving|spare me a simple loaf of bread|have you got any bread for me yet|yes, certainly\.|yes, here you go\./i;
const breadRewardText = /the beggar has turned into the lady of the lake|you have passed my test|here is excalibur, guard it well/i;
const crystal = { id: 62, tile: [2767, 3493] as const, plane: 2 };
const crystalApproaches = [[2767, 3492], [2768, 3492]] as const;
const crystalLadders = [
    { tile: [2769, 3493], approaches: [[2769, 3492], [2768, 3493]] },
    { tile: [2767, 3491], approaches: [[2767, 3492], [2768, 3491]] },
] as const;
const merlinScene = /thank you! thank you! thank you!|not fun being trapped in a giant crystal|go speak to King Arthur, I.m sure he.ll reward you|you have set Merlin free|already freed Merlin from the crystal/i;
const shatterText = /and it shatters under the force of Excalibur/i;
const retainCrystalSupplies = /^(?:Excalibur|Bat bones|(?:Lit )?Black candle|Bread|Coins)$/i;
const retainRitualSupplies = new RegExp(`${retainCrystalSupplies.source}|${questFood.source}|^(?:Tinderbox|Bucket(?: of wax)?|Insect repellent|Law rune|Air rune)$`, 'i');
const kingArthur = { id: 251, name: 'King Arthur', key: 'arthur', plane: 0, approaches: [[2764, 3515], [2764, 3514]] } as const;
const sirGawain = { id: 240, name: 'Sir Gawain', key: 'gawain', plane: 0, approaches: [[2763, 3506], [2763, 3505]] } as const;
const sirLancelot = { id: 239, name: 'Sir Lancelot', key: 'lancelot', plane: 1, approaches: [[2759, 3515], [2759, 3514]] } as const;
type CourtNpc = typeof kingArthur | typeof sirGawain | typeof sirLancelot;
const grailJournal = 7364;
const questScroll = 297;
const rewardPoints = 6;
const royalRewardPage = /have freed Merlin from his crystal|I dub thee a Knight Of The Round Table/i;
const acceptArthurChoice = /^I want to become a Knight of the Round Table!$/i;
const arthurOfferPages = /welcome to my court|I want to become a Knight of the Round Table|prove yourself worthy|my knights all appreciate a good quest|our current quest is to rescue Merlin|back in England|I will see what I can do then|talk to my knights if you need any help/i;
const askGawain = /^Do you know how Merlin got trapped\?$/i;
const thankGawain = /^Thank you for the information\.$/i;
const gawainPages = /Sir Gawain\s+good day to you|do you know how Merlin got trapped|the work of the evil Morgan Le Faye|where could I find her|guarded by some renegade knights led by Sir Mordred|thank you for the information|it is the least I can do/i;
const askLancelot = /^Any ideas on how to get into Morgan Le Faye's stronghold\?$/i;
const lancelotPages = /I am Sir Lancelot, the greatest knight in the land|any ideas on how to get into Morgan Le Faye.s stronghold|that stronghold is built in a strong defensive position|a big rock sticking out into the sea|there are two ways in that I know of|they get all their deliveries by boat from Catherby/i;
const journalTextByStage = [
    [6, /now that Merlin is freed/i],
    [5, /using Excalibur on the crystal/i],
    [4, /I need to summon the spirit Thrantax at a magic symbol/i],
    [3, /enter with a delivery by sea/i],
    [2, /impenetrable fortress south of here/i],
    [1, /ask the other Knights/i],
] as const;
async function stage(ctx: QuestContext) {
    const status = readQuest(ctx, journal);
    if (status === 'not-started') return 0;
    if (status === 'complete') return 7;
    const { sdk } = ctx;
    const before = sdk.getState();
    let text: string;
    try {
        text = await journalText(ctx, journal, title);
    } catch (error) {
        throwIfExecutionAborted();
        const state = sdk.getState();
        const player = state?.player;
        if (!(error instanceof Error) || error.message !== 'waitForCondition timed out' ||
            !state || !player || player.isDead || player.lifeId !== before?.player?.lifeId ||
            !(player.combat.inCombat || before?.player?.combat.inCombat)) throw error;
        const lowerKeep = player.level < 2 && inKeep(state);
        if (lowerKeep) {
            // Renegade Knights can keep attacking on both lower floors. Read from the upper landing.
            for (const stairs of keepStairs.slice(player.level)) await advanceKeepStairs(ctx, stairs);
        } else if (player.worldX >= 2734 && player.worldX < 2763 && nearMerlinsBatGround(state)) {
            await travel(ctx, 2752, 3424, 0);
        } else {
            throw error;
        }
        const sheltered = await sdk.waitForCondition(fresh => !!fresh.player && fresh.player.lifeId === player.lifeId &&
            !fresh.player.isDead && !fresh.player.combat.inCombat, 15_000);
        auditEvent('setback', lowerKeep ? 'merlins-crystal-keep-journal-retry' : 'merlins-crystal-bat-journal-retry', {
            before: auditState(state), after: auditState(sheltered),
        });
        text = await journalText(ctx, journal, title);
    }
    const match = journalTextByStage.find(([, pattern]) => pattern.test(text));
    if (!match) throw new Error("Could not identify the current Merlin's Crystal journal stage.");
    return match[0];
}

function atTile(state: BotWorldState | null | undefined, [x, z]: readonly [number, number], plane = 0) {
    const player = state?.player;
    return player?.worldX === x && player.worldZ === z && player.level === plane;
}

function inKeep(state: BotWorldState | null | undefined) {
    const p = state?.player;
    if (!p || p.level > 2) return false;
    const rooms = p.worldX >= 2764 && p.worldX <= 2775 && p.worldZ >= 3396 && p.worldZ <= 3407;
    const entry = p.level === 0 && p.worldX >= 2776 && p.worldX <= 2778 && (p.worldZ === 3400 || p.worldZ === 3401);
    return rooms || entry;
}

const outsideKeepDoor = (state: BotWorldState | null | undefined) => keepDoor.some(door => atTile(state, door.landing));
const insideCrate = (state: BotWorldState | null | undefined) => atTile(state, crateInterior);
const leftCrate = (state: BotWorldState | null | undefined) => atTile(state, keepLanding) || atTile(state, catherbyLanding);
function questDialogueText(state: BotWorldState | null | undefined) {
    const dialog = state?.dialog;
    return dialog?.isOpen ? [dialog.text, ...dialog.allComponents?.map(component => component.text) ?? []].join(' ') : '';
}

function boardingNarration(state: BotWorldState | null | undefined) {
    return /you climb inside the crate and wait/i.test(questDialogueText(state));
}

function crateBoardingPage(state: BotWorldState) {
    if (state.dialog?.isWaiting) return undefined;
    const text = questDialogueText(state);
    if (hideInCrate.test(text)) return 'choice';
    if (boardingNarration(state)) return 'boarding';
    if (/the crate is empty/i.test(text)) return 'description';
}

function onKeepPier(state: BotWorldState | null | undefined) {
    const player = state?.player;
    return !!player && player.level === 0 && player.worldX >= 2777 && player.worldX <= 2780 &&
        player.worldZ >= 3399 && player.worldZ <= 3402;
}

function handoff(state: BotWorldState, step: string, journalStage: number, evidence: object = {}) {
    auditEvent('check', 'merlins-crystal-handoff', {
        step, journalStage, tick: state.tick, evidence: { ...evidence, state: auditState(state) },
    });
}

async function boardOutbound(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-board-outbound', "Boarding the crate in Catherby");
    const initial = await sdk.waitForTicks(1);
    if (insideCrate(initial)) return initial;
    if (!initial.dialog.isOpen && !initial.dialog.isWaiting) await healBeforeKeepWalk(ctx);

    let approachIndex = atTile(initial, outboundApproaches[1]) ? 1 : 0;
    for (let attempt = 1; attempt <= 7; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (insideCrate(before)) return before;
        let promptSeen = !!crateBoardingPage(before);
        try {
            if (!before.dialog.isOpen && !before.dialog.isWaiting) {
                const approach = outboundApproaches[approachIndex === 0 ? 0 : 1];
                if (!atTile(before, approach)) await travel(ctx, approach[0], approach[1], 0);
                const ready = await sdk.waitForTicks(1);
                if (insideCrate(ready)) return ready;
                if (!atTile(ready, approach) || ready.player?.isDead) {
                    throw new Error("Could not reach the outbound crate approach on the Catherby pier.");
                }
                if (!ready.dialog.isOpen && !ready.dialog.isWaiting) {
                    const crate = await toolkitLoc(ctx, ...outboundCrateTile, [outboundCrateId]);
                    const opened = await sdk.sendInteractLoc(crate.x, crate.z, crate.id, 2);
                    auditEvent('check', 'merlins-crystal-outbound-hide', { crateId: crate.id, option: 2,
                        success: opened.success, reason: opened.reason, state: auditState(ready) });
                    if (!opened.success && opened.reason !== 'timeout') throw new Error(opened.message);
                }
            }
            let ready = await sdk.waitForCondition(state => insideCrate(state) || !!crateBoardingPage(state), 3_000,
                { expectedTimeout: true });
            for (let click = 0; click < 3; click++) {
                if (insideCrate(ready)) return ready;
                const page = crateBoardingPage(ready);
                if (!page) throw new Error("The outbound crate prompt closed before boarding.");
                promptSeen = true;
                const chosen = await sdk.clickDialogByText(page === 'choice' ? yes : candleContinue);
                auditEvent('check', 'merlins-crystal-outbound-page', { page,
                    success: chosen.success, reason: chosen.reason, state: auditState(ready) });
                const beforeClick = ready.tick;
                ready = await sdk.waitForCondition(state => {
                    const next = crateBoardingPage(state);
                    return insideCrate(state) || !!next && next !== page ||
                        state.tick >= beforeClick + 2 && !state.dialog.isOpen && !state.dialog.isWaiting;
                }, chosen.success || chosen.reason === 'timeout' ? 4_000 : 900, { expectedTimeout: true });
            }
            if (insideCrate(ready)) return ready;
            throw new Error("The outbound crate dialogue did not lead to boarding.");
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (insideCrate(fresh)) return fresh;
            if (attempt === 7 || fresh.player?.isDead) throw error;
            if (!promptSeen && !crateBoardingPage(fresh)) approachIndex = approachIndex === 0 ? 1 : 0;
            auditEvent('setback', 'merlins-crystal-outbound-retry', { attempt, message: String(error), state: auditState(fresh) });
        }
    }
    throw new Error("The Catherby crate did not move the player into its interior.");
}

async function leaveCrate(ctx: QuestContext) {
    const { sdk } = ctx;
    for (let attempt = 1; attempt <= 4; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (leftCrate(before)) return before;
        if (!insideCrate(before)) throw new Error("Lost the crate interior before observing a landing.");
        try {
            if (!sdk.getDialog()?.isOpen) {
                const wall = await toolkitLoc(ctx, 2778, 9838, [65]);
                const opened = await sdk.sendInteractLoc(wall.x, wall.z, wall.id, 1);
                if (!opened.success) throw new Error(opened.message);
                await sdk.waitForCondition(state => state.dialog?.isOpen || leftCrate(state), 3_000,
                    { expectedTimeout: true });
            }
            // Allow the complete outbound scene, including pages that repeat the same text.
            await continueDialog(ctx, [yes], 32);
            return await sdk.waitForCondition(state => leftCrate(state) && !state.dialog?.isOpen, 5_000,
                { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (leftCrate(fresh)) return fresh;
            if (attempt === 4 || !insideCrate(fresh)) throw error;
            auditEvent('setback', 'merlins-crystal-crate-exit-retry', {
                attempt, message: String(error), state: auditState(fresh),
            });
        }
    }
    throw new Error("The crate exit did not produce a landing.");
}

async function landKeep(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-land-keep', "Landing at Morgan Le Faye's Keep");
    let state = sdk.getState()!;
    if (atTile(state, keepLanding)) return state;
    if (insideCrate(state)) state = await leaveCrate(ctx);
    if (atTile(state, catherbyLanding)) {
        auditEvent('setback', 'merlins-crystal-returned-to-catherby', { state: auditState(state) });
        const reboarded = await boardOutbound(ctx);
        auditEvent('milestone', 'merlins-crystal-reboarded-outbound', { state: auditState(reboarded) });
        questPhase('merlins-crystal-land-keep', "Landing at Morgan Le Faye's Keep");
        state = await leaveCrate(ctx);
    }
    if (!atTile(state, keepLanding)) throw new Error("The outbound crate did not land at the Keep.");
    return state;
}

async function healBeforeKeepWalk({ bot, sdk }: QuestContext) {
    let player = sdk.getState()!.player!;
    const minimum = Math.ceil(player.maxHp / 2);
    while (player.hp < minimum) {
        if (player.isDead) throw new Error("The player died in the Keep.");
        const food = sdk.getInventory().find(item => item.id !== 2309 && questFood.test(item.name));
        if (!food) throw new Error("The player needs food before continuing through the Keep.");
        const before = player.hp;
        const eaten = await bot.eatFood(food);
        if (!eaten.success) throw new Error(eaten.message);
        const healed = await sdk.waitForCondition(state => (state.player?.hp ?? 0) > before, 4_000);
        player = healed.player!;
        auditEvent('milestone', 'merlins-crystal-keep-healed', { foodId: food.id, before, after: player.hp });
    }
}

async function climbKeepStairs(ctx: QuestContext, stairs: (typeof keepStairs)[number]) {
    const { sdk } = ctx;
    const arrived = (state: BotWorldState | null | undefined) => atTile(state, stairs.landing, stairs.plane + 1);
    for (let attempt = 1; attempt <= 4; attempt++) {
        const initial = await sdk.waitForTicks(1);
        if (arrived(initial)) return initial;
        try {
            const approach = [stairs.approach[0] + (attempt - 1) % 2, stairs.approach[1]] as const;
            await walk(ctx, ...approach, 0);
            const ready = await sdk.waitForTicks(1);
            if (arrived(ready)) return ready;
            if (!atTile(ready, approach, stairs.plane)) throw new Error("The player did not reach the stairs' south approach.");
            const staircase = await toolkitLoc(ctx, stairs.tile[0], stairs.tile[1], [1722]);
            const up = staircase.optionsWithIndex.find(option => /^climb-up$/i.test(option.text));
            if (!up) throw new Error("The Keep staircase does not offer Climb-up.");
            const action = await sdk.sendInteractLoc(staircase.x, staircase.z, staircase.id, up.opIndex);
            if (!action.success) throw new Error(action.message);
            return await sdk.waitForCondition(arrived, 4_000, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (arrived(fresh)) return fresh;
            if (attempt === 4 || fresh.player?.level !== stairs.plane || fresh.player.isDead) throw error;
            auditEvent('setback', 'merlins-crystal-keep-stairs-retry', {
                stairs: stairs.tile, plane: stairs.plane, attempt, message: String(error), state: auditState(fresh),
            });
        }
    }
    throw new Error("The Keep stairs did not produce the expected landing.");
}

async function advanceKeepStairs(ctx: QuestContext, stairs: (typeof keepStairs)[number]) {
    await healBeforeKeepWalk(ctx);
    const arrived = await climbKeepStairs(ctx, stairs);
    auditEvent('milestone', 'merlins-crystal-keep-stairs-climbed', {
        stairs: stairs.tile, fromPlane: stairs.plane, state: auditState(arrived),
    });
    return arrived;
}

async function reachMordred(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-reach-mordred', "Reaching Sir Mordred's room");
    let state = sdk.getState()!;
    for (const stairs of keepStairs) {
        if (state.player?.level !== stairs.plane) continue;
        state = await advanceKeepStairs(ctx, stairs);
    }
    if (state.player?.level !== 2) throw new Error("The player is outside Sir Mordred's floor.");
    if (!atTile(state, mordredRoom, 2)) {
        await healBeforeKeepWalk(ctx);
        await walk(ctx, ...mordredRoom, 0);
    }
    return sdk.waitForCondition(observed => atTile(observed, mordredRoom, 2), 5_000);
}

function morganDialogue(state: BotWorldState | null | undefined) {
    const dialog = state?.dialog;
    return !!dialog?.isOpen && !!state && (state.nearbyNpcs.some(npc => npc.id === morganId) ||
        dialog.options.some(option => askMorgan.test(option.text)) ||
        [dialog.text, ...(dialog.allComponents ?? []).map(component => component.text)]
            .some(text => /spare my son|Morgan Le Faye vanishes/i.test(text ?? '')));
}

async function prepareMordredFight(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    try {
        const plan = planQuestFight(ctx, mordredFight, { meals: mordredMeals });
        if (plan.style === 'melee' && !sdk.getEquipment().some(item => item.slot === 3)) {
            const mace = sdk.getInventory().find(item => /^(?:adamant|steel|iron) mace$/i.test(item.name));
            if (!mace) throw new Error("Bring a melee weapon to the Keep.");
            const equipped = await bot.equipItem(mace);
            if (!equipped.success || !sdk.getEquipment().some(item => item.slot === 3 && item.id === mace.id)) {
                throw new Error(equipped.message);
            }
            auditEvent('milestone', 'merlins-crystal-mordred-weapon', { id: mace.id, slot: 3, state: auditState(sdk.getState()!) });
        }
        return plan;
    } catch (error) {
        throwIfExecutionAborted();
        auditEvent('check', mordredLoadoutBlock, { outcome: 'blocked', details: String(error), state: auditState(sdk.getState()!) });
        throw new Error(`${mordredLoadoutBlock}: ${String(error)}`);
    }
}

async function releaseMordredAfterOffer(ctx: QuestContext) {
    const { sdk } = ctx;
    const facing = sdk.getNearbyNpcs().find(npc => npc.id === mordredId && npc.targetIndex !== -1 && npc.distance <= 1);
    if (!facing) return;
    // Mordred keeps facing the player after Morgan leaves. Out of range he resumes his normal mode.
    const stepBack = facing.x <= 2769 ? [2772, 3400] as const : [2767, 3400] as const;
    await walk(ctx, stepBack[0], stepBack[1], 0);
    const released = await sdk.waitForCondition(state =>
        !state.nearbyNpcs.some(npc => npc.index === facing.index && npc.id === mordredId && npc.targetIndex !== -1),
    6_000);
    auditEvent('milestone', 'merlins-crystal-mordred-released', {
        npc: { index: facing.index, x: facing.x, z: facing.z }, steppedTo: stepBack, state: auditState(released),
    });
}

async function changeMordredApproach({ sdk }: QuestContext, target: NearbyNpc, retry: number) {
    const before = sdk.getState();
    if (before?.player?.level !== 2 || morganDialogue(before)) return;
    const targetX = target.tileX ?? target.x;
    const targetZ = target.tileZ ?? target.z;
    const alternatives = mordredFightApproaches.filter(tile =>
        !atTile(before, tile, 2) && (tile[0] !== targetX || tile[1] !== targetZ));
    const approach = alternatives[(retry - 1) % alternatives.length];
    if (!approach) return;
    const moved = await sdk.sendWalk(approach[0], approach[1]);
    const after = moved.success ? await sdk.waitForTicks(3) : sdk.getState();
    if (after) {
        auditEvent('setback', 'merlins-crystal-mordred-reposition', {
            retry, target: target.index, approach, arrived: atTile(after, approach, 2),
            before: auditState(before), after: auditState(after),
        });
    }
}

async function spareMordred(ctx: QuestContext) {
    const { sdk } = ctx;
    const retreat = async () => {
        await walk(ctx, 2769, 3401, 0);
        await changeFloor(ctx, 'down', 2769, 3399, 0);
    };
    const offerOpen = () => morganDialogue(sdk.getState());
    questPhase('merlins-crystal-spare-mordred', "Fighting Sir Mordred and hearing Morgan's instructions");
    for (let attempt = 1; attempt <= 3; attempt++) {
        await sdk.waitForTicks(1);
        if (!offerOpen()) {
            const plan = await prepareMordredFight(ctx);
            await healBeforeKeepWalk(ctx);
            const ready = await sdk.waitForCondition(state => morganDialogue(state) || !!availableQuestTarget(state, mordredId),
                30_000);
            const target = availableQuestTarget(ready, mordredId);
            if (target && !morganDialogue(ready)) {
                await fightQuestNpc(ctx, target, mordredFight, plan, {
                    won: offerOpen, retreat, meals: mordredMeals, maxAttempts: 350, maxNoDamageChecks: 12,
                    reposition: (npc, retry) => changeMordredApproach(ctx, npc, retry),
                });
            }
        }
        const scene = await sdk.waitForCondition(morganDialogue, 8_000, { expectedTimeout: true }).catch(error => {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || !/timed out/i.test(error.message)) throw error;
            return null;
        });
        if (scene) {
            auditEvent('milestone', 'merlins-crystal-morgan-arrived', { attempt, state: auditState(scene) });
            await continueDialog(ctx, [askMorgan, finishMorgan], 24);
        }
        const current = await stage(ctx);
        if (current === 4) return sdk.getState()!;
        if (current !== 3) throw new Error("The journal changed unexpectedly during Morgan's scene.");
        auditEvent('setback', 'merlins-crystal-morgan-retry', { attempt, journalStage: current, state: auditState(sdk.getState()!) });
        if (scene && attempt < 3) await releaseMordredAfterOffer(ctx);
    }
    throw new Error("Morgan's rescue instructions did not advance Merlin's Crystal.");
}

async function crossKeepExit(ctx: QuestContext, transitions: readonly KeepExitTransition[]) {
    const { sdk } = ctx;
    const arrived = (state: BotWorldState | null | undefined) =>
        transitions.some(hop => atTile(state, hop.landing, hop.landingPlane));
    for (let attempt = 1; attempt <= 4; attempt++) {
        const hop = transitions[(attempt - 1) % transitions.length];
        if (!hop) throw new Error('No Keep exit transition is available.');
        const initial = await sdk.waitForTicks(1);
        if (arrived(initial)) return initial;
        try {
            const atApproach = (state: BotWorldState | null | undefined) => atTile(state, hop.approach, hop.plane);
            if (!atApproach(initial)) {
                if (hop.plane === 0) {
                    // The door-aware walker can open the exit while approaching it.
                    const movement = await sdk.sendWalk(hop.approach[0], hop.approach[1]);
                    if (!movement.success) throw new Error(movement.message);
                    await sdk.waitForCondition(state => atApproach(state) || arrived(state), 6_000, { expectedTimeout: true });
                } else {
                    await walk(ctx, hop.approach[0], hop.approach[1], 0);
                }
            }
            const ready = await sdk.waitForTicks(1);
            if (arrived(ready)) return ready;
            const loc = await toolkitLoc(ctx, hop.tile[0], hop.tile[1], [hop.id]);
            const option = loc.optionsWithIndex.find(entry => entry.text.toLowerCase() === hop.option.toLowerCase());
            if (!option) throw new Error(`The Keep location does not offer ${hop.option}.`);
            const before = sdk.getState();
            if (before && arrived(before)) return before;
            if (!atApproach(before) || before?.player?.isDead) {
                throw new Error(`The player did not reach the inside approach for ${hop.option}.`);
            }
            const action = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, option.opIndex);
            if (!action.success) throw new Error(action.message);
            return await sdk.waitForCondition(arrived, 4_000, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (arrived(fresh)) return fresh;
            if (attempt === 4 || fresh.player?.level !== hop.plane || fresh.player.isDead) throw error;
            auditEvent('setback', 'merlins-crystal-keep-exit-retry', {
                id: hop.id, attempt, message: String(error), state: auditState(fresh),
            });
        }
    }
    throw new Error("The Keep exit did not produce the expected landing.");
}

async function descendKeep(ctx: QuestContext) {
    let state = ctx.sdk.getState()!;
    for (const stairs of keepDescent) {
        if (state.player?.level !== stairs.plane) continue;
        state = await crossKeepExit(ctx, [stairs]);
        auditEvent('milestone', 'merlins-crystal-keep-stairs-descended', {
            fromPlane: stairs.plane, id: stairs.id, state: auditState(state),
        });
    }
}

async function leaveKeepDoor(ctx: QuestContext) {
    questPhase('merlins-crystal-leave-keep-door', "Leaving the Keep by its west door");
    const state = ctx.sdk.getState()!;
    if (outsideKeepDoor(state)) return state;
    await descendKeep(ctx);
    return crossKeepExit(ctx, keepDoor);
}

async function clearPierAttacker(ctx: QuestContext, state: BotWorldState) {
    const player = state.player;
    if (!player || player.isDead) return;
    const target = state.nearbyNpcs.find(npc => npc.id === pierKnightId && npc.hp !== 0 &&
        npc.reachable !== false && npc.distance <= 2 &&
        (player.combat.targetType === 'npc' && player.combat.targetIndex === npc.index ||
            state.combatEvents.some(event => event.type === 'damage_taken' && event.sourceType === 'npc' &&
                event.sourceIndex === npc.index && state.tick - event.tick <= 8)));
    if (!target) return;
    auditEvent('check', 'merlins-crystal-pier-attacker', {
        target: target.index, id: target.id, state: auditState(state),
        combatTarget: player.combat.targetIndex,
        hit: state.combatEvents.findLast(event => event.type === 'damage_taken' &&
            event.sourceType === 'npc' && event.sourceIndex === target.index && state.tick - event.tick <= 8),
    });
    await fightQuestNpc(ctx, target, pierKnightFight, planQuestFight(ctx, pierKnightFight, { meals: mordredMeals }), {
        retreat: async () => { await leaveKeepDoor(ctx); }, meals: mordredMeals, maxAttempts: 350,
    });
    auditEvent('milestone', 'merlins-crystal-pier-clear', { target: target.index, state: auditState(ctx.sdk.getState()!) });
}

async function boardReturn(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-board-return', "Boarding the Keep's return crate");
    const initial = sdk.getState();
    if (initial && insideCrate(initial)) return initial;
    if (!inKeep(initial) && !onKeepPier(initial)) throw new Error("The return crate is on the Keep pier.");
    await descendKeep(ctx);
    await healBeforeKeepWalk(ctx);

    let approachIndex: 0 | 1 = 0;
    for (let attempt = 1; attempt <= 7; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (insideCrate(before)) return before;
        let promptSeen = !!crateBoardingPage(before);
        try {
            if (!before.dialog?.isOpen) {
                const approach = returnCrateApproaches[approachIndex];
                if (!atTile(before, approach)) await walk(ctx, approach[0], approach[1], 0);
                const ready = await sdk.waitForTicks(1);
                if (insideCrate(ready)) return ready;
                if (!atTile(ready, approach)) throw new Error("Could not reach the return crate approach on the Keep pier.");
                // Lite indexes the bridge crate on the map's raw plane. The game registers it on the pier below.
                const opened = await sdk.sendInteractLoc(returnCrateTile[0], returnCrateTile[1], returnCrateId, 2);
                if (!opened.success) throw new Error(opened.message);
            }
            let ready = await sdk.waitForCondition(state => insideCrate(state) || !!crateBoardingPage(state), 3_000,
                { expectedTimeout: true });
            for (let click = 0; click < 3; click++) {
                if (insideCrate(ready)) return ready;
                const page = crateBoardingPage(ready);
                if (!page) throw new Error("The return crate prompt closed before boarding.");
                promptSeen = true;
                if (page === 'boarding') auditEvent('check', 'merlins-crystal-return-boarding-continue', { state: auditState(ready) });
                const chosen = await sdk.clickDialogByText(page === 'choice' ? yes : /^click here to continue$/i);
                if (!chosen.success) throw new Error(chosen.message);
                const beforeClick = ready.tick;
                ready = await sdk.waitForCondition(state => {
                    const next = crateBoardingPage(state);
                    return insideCrate(state) || !!next && next !== page || state.tick >= beforeClick + 2 && !state.dialog?.isOpen;
                }, 4_000, { expectedTimeout: true });
            }
            if (insideCrate(ready)) return ready;
            throw new Error("The return crate dialogue did not lead to boarding.");
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (insideCrate(fresh)) return fresh;
            if (attempt === 7 || !onKeepPier(fresh)) throw error;
            // Retry a rejected crate interaction from the other side. A closed prompt can reopen in place.
            if (!promptSeen) approachIndex = approachIndex === 0 ? 1 : 0;
            auditEvent('setback', 'merlins-crystal-return-boarding-retry', { attempt, message: String(error), state: auditState(fresh) });
            if (promptSeen && !fresh.dialog?.isOpen) await clearPierAttacker(ctx, fresh);
        }
    }
    throw new Error("The return crate did not move the player into its interior.");
}

async function landCatherby(ctx: QuestContext) {
    const { sdk } = ctx;
    let state = sdk.getState()!;
    questPhase('merlins-crystal-land-catherby', 'Landing at Catherby');
    if (insideCrate(state)) state = await leaveCrate(ctx);
    if (atTile(state, keepLanding)) {
        auditEvent('setback', 'merlins-crystal-return-interrupted-at-keep', { state: auditState(state) });
        const reboarded = await boardReturn(ctx);
        auditEvent('milestone', 'merlins-crystal-reboarded-return', { state: auditState(reboarded) });
        questPhase('merlins-crystal-land-catherby', 'Finishing the return voyage to Catherby');
        state = await leaveCrate(ctx);
    }
    if (!atTile(state, catherbyLanding)) throw new Error("The return crate did not land at Catherby.");
    return sdk.waitForCondition(fresh => atTile(fresh, catherbyLanding) && !fresh.player?.isDead &&
        !fresh.dialog?.isOpen && fresh.modalInterface === -1, 5_000, { expectedTimeout: true });
}

function nearCandleShop(state: BotWorldState | null | undefined, distance: number) {
    const player = state?.player;
    return !!player && player.level === 0 &&
        Math.max(Math.abs(player.worldX - candleShop[0]), Math.abs(player.worldZ - candleShop[1])) <= distance;
}

async function requestBlackCandle(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    questPhase('merlins-crystal-request-candle', 'Requesting a black candle');
    await travel(ctx, ...candleShop, 1);
    let state = await sdk.waitForTicks(1);
    for (let attempt = 1; attempt <= 24; attempt++) {
        if (!state.player || state.player.isDead) throw new Error("Lost the player before verifying the wax request.");
        try {
            const dialog = state.dialog;
            const text = questDialogueText(state).replace(/\s+/g, ' ');
            if (dialog?.isWaiting) {
                state = await sdk.waitForTicks(1);
                continue;
            }
            if (!dialog?.isOpen) {
                const maker = sdk.getNearbyNpcs().find(npc => npc.id === candleMakerId);
                if (!maker) throw new Error("The candle maker is not visible.");
                const opened = await bot.talkTo(maker);
                if (!opened.success) throw new Error(opened.message);
                state = await sdk.waitForCondition(next => next.dialog.isOpen && !next.dialog.isWaiting, 4_000,
                    { expectedTimeout: true });
                continue;
            }
            if (waxReminder.test(text)) {
                const closed = await sdk.sendCloseModal();
                if (!closed.success) throw new Error(closed.message);
                const ready = await sdk.waitForCondition(next => !next.dialog.isOpen && next.modalInterface === -1, 4_000,
                    { expectedTimeout: true });
                auditEvent('check', 'merlins-crystal-wax-reminder', {
                    npcId: candleMakerId, pageId: dialog.pageId, observedTick: state.tick,
                    text: 'Have you got any wax yet?',
                    wax: ready.inventory.reduce((count, item) => item.id === 30 ? count + item.count : count, 0),
                    state: auditState(ready),
                });
                return ready;
            }
            const isOffer = waxOffer.test(text);
            const choice = dialog.options.some(option => askBlackCandle.test(option.text)) ? askBlackCandle
                : (isOffer || candleRequestPages.test(text)) && dialog.options.some(option => candleContinue.test(option.text))
                    ? candleContinue : null;
            if (!choice) throw new Error("The candle maker showed an unexpected request page.");
            const chosen = await sdk.clickDialogByText(choice);
            if (!chosen.success) throw new Error(chosen.message);
            state = await sdk.waitForCondition(next => !next.dialog.isWaiting &&
                (next.dialog.isOpen ? next.dialog.pageId !== dialog.pageId : isOffer), 4_000, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt === 24) throw error;
            auditEvent('setback', 'merlins-crystal-candle-request-retry', { attempt, message: String(error) });
            state = await sdk.waitForTicks(1);
        }
    }
    throw new Error("The candle maker did not confirm the wax request.");
}

const candleTradeCount = (state: BotWorldState | null | undefined, id: number) =>
    state?.inventory.reduce((total, item) => total + (item.id === id ? item.count : 0), 0) ?? 0;

function waxTradePage(state: BotWorldState | null | undefined) {
    if (!state?.dialog.isOpen || state.dialog.isWaiting) return;
    const text = questDialogueText(state).replace(/\s+/g, ' ');
    if (waxReminder.test(text)) return 'reminder';
    if (waxAnswer.test(text)) return 'answer';
    if (waxExchange.test(text)) return 'exchange';
}

async function closeWaxDialogue(ctx: QuestContext) {
    const { sdk } = ctx;
    const closed = await sdk.sendCloseModal();
    if (!closed.success) throw new Error(closed.message);
    await sdk.waitForCondition(state => !state.dialog.isOpen && !state.dialog.isWaiting && state.modalInterface === -1,
        5_000, { expectedTimeout: true });
}

async function tradeMerlinsWax(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    questPhase('merlins-crystal-trade-wax', 'Exchanging wax for a black candle');
    let state = await sdk.waitForTicks(1);
    if (carriedCandle(state)) return state;
    if (!candleTradeCount(state, waxBucketId)) {
        state = await collectMerlinsWax(ctx);
        auditEvent('milestone', 'merlins-crystal-trade-recovered-wax', {
            wax: candleTradeCount(state, waxBucketId), state: auditState(state),
        });
    }
    if (merlinsWaxPage(state) || nearMerlinsBeehives(state) && state.dialog.isWaiting) await closeWaxDialogue(ctx);
    await travel(ctx, ...candleShop, 1);
    const baseline = await sdk.waitForTicks(1);
    const wax = candleTradeCount(baseline, waxBucketId);
    const candles = candleTradeCount(baseline, unlitBlackCandleId);
    if (!wax || !baseline.player || baseline.player.isDead) throw new Error("Bring a bucket of wax to the candle maker.");
    const swapped = (fresh: BotWorldState | null | undefined) =>
        candleTradeCount(fresh, waxBucketId) === wax - 1 && candleTradeCount(fresh, unlitBlackCandleId) === candles + 1;
    const settled = (fresh: BotWorldState) => swapped(fresh) && !fresh.dialog.isOpen && !fresh.dialog.isWaiting &&
        fresh.modalInterface === -1;
    for (let attempt = 1; attempt <= 12; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (!before.player || before.player.isDead || before.player.lifeId !== baseline.player.lifeId) {
            throw new Error("Player life changed before the wax exchange.");
        }
        if (swapped(before)) {
            return settled(before) ? before : sdk.waitForCondition(settled, 5_000, { expectedTimeout: true });
        }
        try {
            if (candleTradeCount(before, waxBucketId) !== wax || candleTradeCount(before, unlitBlackCandleId) !== candles) {
                throw new Error("The wax exchange changed the inventory by an unexpected amount.");
            }
            const page = waxTradePage(before);
            if (page) {
                const clicked = await sdk.clickDialogByText(candleContinue);
                auditEvent('check', 'merlins-crystal-wax-trade-page', {
                    page, pageId: before.dialog.pageId, success: clicked.success, reason: clicked.reason,
                    state: auditState(before),
                });
                const observed = sdk.getState();
                if (observed && swapped(observed)) {
                    return settled(observed) ? observed : sdk.waitForCondition(settled, 5_000, { expectedTimeout: true });
                }
                if (!clicked.success && clicked.reason !== 'timeout') throw new Error(clicked.message);
                const next = await sdk.waitForCondition(fresh => swapped(fresh) || !fresh.dialog.isWaiting &&
                    (!fresh.dialog.isOpen || fresh.dialog.pageId !== before.dialog.pageId), 3_400, { expectedTimeout: true });
                if (swapped(next)) return settled(next) ? next : sdk.waitForCondition(settled, 5_000, { expectedTimeout: true });
                continue;
            }
            if (before.dialog.isWaiting) continue;
            if (before.dialog.isOpen || before.modalInterface !== -1) {
                throw new Error("The candle maker is showing a different dialogue. Confirm the wax request before exchanging.");
            }
            const maker = sdk.getNearbyNpcs().find(npc => npc.id === candleMakerId && npc.reachable !== false);
            if (!maker) throw new Error("The candle maker is not reachable.");
            const talked = await bot.talkTo(maker);
            auditEvent('check', 'merlins-crystal-wax-trade-talk', {
                npcId: maker.id, npcIndex: maker.index, success: talked.success, state: auditState(before),
            });
            if (!talked.success) throw new Error(talked.message);
            await sdk.waitForCondition(fresh => swapped(fresh) || !!waxTradePage(fresh), 3_400, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt === 12) throw error;
            auditEvent('setback', 'merlins-crystal-wax-trade-retry', { attempt, reason: String(error), state: auditState(sdk.getState()!) });
        }
    }
    throw new Error("Could not verify the candle maker's wax exchange.");
}

// The bank may have a finished candle even when the saved checkpoint expects wax.
// Re-open the request only after checking for a committed exchange.
async function recoverBlackCandle(ctx: QuestContext, checked = false) {
    const { sdk } = ctx;
    if (!checked) await findMerlinCandle(ctx, retainRitualSupplies);
    if (carriedCandle(sdk.getState()!)) return sdk.getState()!;
    await requestBlackCandle(ctx);
    return tradeMerlinsWax(ctx);
}

async function lightMerlinsCandle(ctx: QuestContext, checked = false) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-light-candle', 'Lighting the black candle');
    let entry = await sdk.waitForTicks(1);
    const life = entry.player?.lifeId;
    const alive = (fresh: BotWorldState) => !!fresh.player && !fresh.player.isDead && fresh.player.lifeId === life;
    if (!alive(entry)) throw new Error("No living player available to light the black candle.");
    if (!carriedCandle(entry)) entry = await recoverBlackCandle(ctx, checked);
    if (!alive(entry)) throw new Error('Player life changed during candle recovery.');
    if (candleTradeCount(entry, litBlackCandleId)) return entry;
    const unlit = candleTradeCount(entry, unlitBlackCandleId);
    if (!unlit) throw new Error("Bring an unlit black candle before lighting it.");
    const baseline = candleTradeCount(entry, merlinsTinderboxId) ? entry : await recoverMerlinsTinderbox(ctx);
    const tools = candleTradeCount(baseline, merlinsTinderboxId);
    const swapped = (state: BotWorldState) => alive(state) &&
        candleTradeCount(state, unlitBlackCandleId) === unlit - 1 &&
        candleTradeCount(state, litBlackCandleId) === 1 && candleTradeCount(state, merlinsTinderboxId) === tools;

    for (let attempt = 1; attempt <= 3; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (swapped(before)) return before;
        if (!alive(before)) throw new Error("Player life changed before the black candle was lit.");
        const tinderbox = before.inventory.find(item => item.id === merlinsTinderboxId);
        const candle = before.inventory.find(item => item.id === unlitBlackCandleId);
        if (!tinderbox || !candle || candleTradeCount(before, merlinsTinderboxId) !== tools ||
            candleTradeCount(before, unlitBlackCandleId) !== unlit || candleTradeCount(before, litBlackCandleId)) {
            throw new Error("The candle lighting supplies changed before dispatch.");
        }
        const lit = await sdk.sendUseItemOnItem(tinderbox.slot, candle.slot);
        auditEvent('check', 'merlins-crystal-candle-light-dispatch', {
            attempt, sourceId: tinderbox.id, targetId: candle.id, sourceSlot: tinderbox.slot, targetSlot: candle.slot,
            success: lit.success, reason: lit.reason, before: auditState(before),
        });
        try {
            return await sdk.waitForCondition(swapped, 3_400, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out' || attempt === 3) throw error;
            auditEvent('setback', 'merlins-crystal-candle-light-retry', {
                attempt, reason: lit.reason ?? 'candle inventory unchanged', state: auditState(sdk.getState()!),
            });
        }
    }
    throw new Error("Could not verify the black candle was lit.");
}

function nearLadyLake(state: BotWorldState | null | undefined, distance: number) {
    const player = state?.player;
    return !!player && player.level === 0 &&
        Math.max(Math.abs(player.worldX - ladyLake[0]), Math.abs(player.worldZ - ladyLake[1])) <= distance;
}

async function approachLadyLake(ctx: QuestContext) {
    for (let attempt = 1; ; attempt++) {
        try {
            await travel(ctx, ...ladyLake, 1);
            await ctx.sdk.waitForCondition(state => nearLadyLake(state, 1), 3_400, { expectedTimeout: true });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt === 3) throw error;
            auditEvent('setback', 'merlins-crystal-lake-approach-retry', { attempt, message: String(error) });
            await ctx.sdk.waitForTicks(1);
        }
    }
}

async function requestExcalibur(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    questPhase('merlins-crystal-request-excalibur', 'Requesting the Lady of the Lake’s test');
    await approachLadyLake(ctx);
    let state = await sdk.waitForTicks(1);
    let directionsObserved = false;
    for (let attempt = 1; attempt <= 24; attempt++) {
        if (!state.player || state.player.isDead) throw new Error("Lost the player before completing the Lady's test request.");
        try {
            const dialog = state.dialog;
            if (dialog.isWaiting) {
                state = await sdk.waitForTicks(1);
                continue;
            }
            if (!dialog.isOpen) {
                const lady = sdk.getNearbyNpcs().find(npc => npc.id === ladyId);
                if (!lady) throw new Error("The Lady of the Lake is not visible.");
                const opened = await bot.talkTo(lady);
                if (!opened.success) throw new Error(opened.message);
                directionsObserved = false;
                state = await sdk.waitForCondition(next => next.dialog.isOpen && !next.dialog.isWaiting, 4_000,
                    { expectedTimeout: true });
                continue;
            }

            const options = dialog.options.map(option => option.text);
            const openingChoice = options.some(option => seekExcalibur.test(option));
            if (!openingChoice && options.length === 2 && options.includes('Who are you?') && options.includes('Good day.')) {
                const closed = await sdk.sendCloseModal();
                if (!closed.success) throw new Error(closed.message);
                const ready = await sdk.waitForCondition(next => !next.dialog.isOpen && next.modalInterface === -1, 4_000,
                    { expectedTimeout: true });
                auditEvent('check', 'merlins-crystal-excalibur-already-owned', { npcId: ladyId, options, state: auditState(ready) });
                return null;
            }

            const text = questDialogueText(state).replace(/\s+/g, ' ');
            const directions = ladyTestDirections.test(text);
            const final = ladyTestFinished.test(text);
            const choice = openingChoice ? seekExcalibur
                : (directions || final || ladyTestPages.test(text)) && options.some(option => candleContinue.test(option))
                    ? candleContinue : null;
            if (!choice || final && !directionsObserved) throw new Error("The Lady of the Lake showed an unexpected test page.");
            if (directions && !directionsObserved) {
                directionsObserved = true;
                auditEvent('check', 'merlins-crystal-excalibur-directions', { pageId: dialog.pageId, text, state: auditState(state) });
            }
            const chosen = await sdk.clickDialogByText(choice);
            if (!chosen.success && !(final && chosen.reason === 'timeout')) throw new Error(chosen.message);
            if (final) {
                const ready = await sdk.waitForCondition(next => next.tick > state.tick && !next.dialog.isOpen &&
                    !next.dialog.isWaiting && next.modalInterface === -1, 5_000, { expectedTimeout: true });
                auditEvent('check', 'merlins-crystal-excalibur-test-closed', {
                    finalPageId: dialog.pageId, outcome: chosen.success ? 'dispatched' : 'observed-after-timeout', state: auditState(ready),
                });
                return ready;
            }
            state = await sdk.waitForCondition(next => next.dialog.isOpen && !next.dialog.isWaiting &&
                next.dialog.pageId !== dialog.pageId, 4_000, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt === 24) throw error;
            auditEvent('setback', 'merlins-crystal-excalibur-request-retry', { attempt, message: String(error) });
            state = await sdk.waitForTicks(1);
        }
    }
    throw new Error("The Lady of the Lake's test dialogue did not finish.");
}

async function requestExcaliburStage(ctx: QuestContext) {
    const test = await requestExcalibur(ctx);
    if (!test) {
        // The Lady suppresses the offer for worn and banked copies as well.
        // Bring the owned copy forward so a resumed quest can continue past the exchange.
        await readyCrystalSword(ctx);
        return;
    }
    handoff(test, 'request-excalibur', 4, { npcId: ladyId, destination: 'Port Sarim jeweller' });
}

function insideJeweller(state: BotWorldState | null | undefined, plane?: number) {
    const player = state?.player;
    return !!player && (plane === undefined ? player.level <= 1 : player.level === plane) &&
        player.worldX >= 3013 && player.worldX <= 3015 && player.worldZ >= 3244 && player.worldZ <= 3248;
}

function upstairsLady(state: BotWorldState) {
    return insideJeweller(state, 1) && state.nearbyNpcs.find(npc => npc.id === ladyId &&
        Math.max(Math.abs((npc.tileX ?? npc.x) - 3012), Math.abs((npc.tileZ ?? npc.z) - 3248)) <= 2);
}

async function crossJewellerLadder(ctx: QuestContext, direction: 'up' | 'down') {
    const { sdk } = ctx;
    const hop = jewellerTransitions[direction];
    const landed = (state: BotWorldState | null | undefined) => atTile(state, jewellerLanding, hop.targetPlane);
    for (let attempt = 1; attempt <= 4; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (landed(before)) return before;
        if (!insideJeweller(before, hop.plane) || before.player?.isDead) {
            throw new Error("The jeweller's ladder must be approached from inside the shop.");
        }
        const approach = hop.approaches[(attempt - 1) % hop.approaches.length] ?? jewellerLanding;
        try {
            if (!atTile(before, approach, hop.plane)) {
                const movement = await sdk.sendWalk(approach[0], approach[1]);
                if (!movement.success) throw new Error(movement.message);
                await sdk.waitForCondition(next => atTile(next, approach, hop.plane), 4_000, { expectedTimeout: true });
            }
            const ladder = await toolkitLoc(ctx, ...jewellerLadder, [hop.id]);
            const option = ladder.optionsWithIndex.find(entry => entry.text.toLowerCase() === hop.option.toLowerCase());
            const ready = sdk.getState();
            if (ready && landed(ready)) return ready;
            if (!option || !atTile(ready, approach, hop.plane) || ready?.player?.isDead) {
                throw new Error("The mapped ladder option is unavailable from this tile.");
            }
            const climbed = await sdk.sendInteractLoc(ladder.x, ladder.z, ladder.id, option.opIndex);
            if (!climbed.success) throw new Error(climbed.message);
            return await sdk.waitForCondition(landed, 5_000, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (landed(fresh)) return fresh;
            if (attempt === 4 || !insideJeweller(fresh, hop.plane) || fresh.player?.isDead) throw error;
            auditEvent('setback', 'merlins-crystal-jeweller-ladder-retry', {
                attempt, direction, message: String(error), state: auditState(fresh),
            });
        }
    }
    throw new Error("The jeweller's ladder did not reach the expected floor.");
}

async function finishJewellerRefusal(ctx: QuestContext, state: BotWorldState) {
    const { sdk } = ctx;
    for (let attempt = 1; attempt <= 12; attempt++) {
        const page = state.dialog;
        if (page.isWaiting) {
            state = await sdk.waitForTicks(1);
            continue;
        }
        if (!page.isOpen && state.modalInterface === -1) return state;
        const text = questDialogueText(state).replace(/\s+/g, ' ');
        if (!jewellerRefusal.test(text)) throw new Error("An unexpected dialogue blocked the jeweller's ladder stage.");
        const clicked = await sdk.clickDialogByText(candleContinue);
        try {
            if (!clicked.success) throw new Error(clicked.message);
            state = await sdk.waitForCondition(next => !next.dialog.isWaiting && (next.dialog.isOpen
                ? next.dialog.pageId !== page.pageId : jewellerLastPage.test(text)), 4_000, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt === 12) throw error;
            auditEvent('setback', 'merlins-crystal-jeweller-dialogue-retry', {
                attempt, reason: clicked.reason, message: String(error), state: auditState(state),
            });
            state = await sdk.waitForTicks(1);
        }
    }
    throw new Error("The upstairs conversation did not close.");
}

async function climbJeweller(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-climb-jeweller', "Climbing the Port Sarim jeweller's ladder");
    let state = await sdk.waitForTicks(1);
    if (!insideJeweller(state)) state = await enterJewellerForLadder(ctx);
    if (insideJeweller(state, 1) && (!atTile(state, jewellerLanding, 1) || !upstairsLady(state))) {
        state = await crossJewellerLadder(ctx, 'down');
        auditEvent('check', 'merlins-crystal-jeweller-resumed-from-ground', { state: auditState(state) });
    }
    const climbed = !atTile(state, jewellerLanding, 1);
    if (climbed) {
        state = await crossJewellerLadder(ctx, 'up');
        auditEvent('check', 'merlins-crystal-jeweller-upstairs', { state: auditState(state) });
    }
    const observed = await sdk.waitForCondition(next => atTile(next, jewellerLanding, 1) && !!upstairsLady(next) &&
        (!climbed || next.dialog.isOpen && jewellerRefusal.test(questDialogueText(next))), 6_000, { expectedTimeout: true });
    const ready = await finishJewellerRefusal(ctx, observed);
    const lady = upstairsLady(ready);
    if (!lady || !atTile(ready, jewellerLanding, 1)) throw new Error("The Lady was no longer visible on the upstairs landing.");
    auditEvent('check', 'merlins-crystal-jeweller-lady-observed', {
        npcId: lady.id, npcIndex: lady.index, npcTile: [lady.tileX ?? lady.x, lady.tileZ ?? lady.z, 1],
        observedDialogue: observed.dialog.isOpen, state: auditState(ready),
    });
    return ready;
}

function ritualArea(state: BotWorldState | null | undefined, radius: number) {
    const player = state?.player;
    return !!player && player.level === 0 &&
        Math.max(Math.abs(player.worldX - ritualSymbol[0]), Math.abs(player.worldZ - ritualSymbol[1])) <= radius;
}

function ritualDialogue(state: BotWorldState) {
    return state.dialog.isOpen && (state.dialog.options.some(option => bindingWords.test(option.text)) ||
        ritualPages.test(questDialogueText(state)));
}

function ritualCount(state: BotWorldState, id: number) {
    return state.inventory.reduce((total, item) => total + (item.id === id ? item.count : 0), 0);
}

async function restoreRitualSupplies(ctx: QuestContext) {
    const { sdk } = ctx;
    const before = sdk.getState()!;
    if (inMerlinWilderness(before)) throw new Error("Cannot retrieve ritual supplies inside the Wilderness.");
    if (!ritualCount(before, litBlackCandleId) && ritualCount(before, unlitBlackCandleId) &&
        ritualCount(before, merlinsTinderboxId)) {
        const lit = await lightMerlinsCandle(ctx);
        auditEvent('check', 'merlins-crystal-ritual-candle-lit', { state: auditState(lit) });
    }
    const supplies = [{ name: 'Lit black candle', id: 32, count: 1 }, { name: 'Bat bones', id: 530, count: 1 }];
    const missing = supplies.filter(item => !ritualCount(sdk.getState()!, item.id));
    if (!missing.length) return;
    await prepareQuestStep(ctx, {
        bank: ritualArea(before, 65) ? [2725, 3493] : 'nearest', keep: retainRitualSupplies, withdraw: missing,
        selectWithdrawals: stock => {
            // Recover the banked sword in this visit. The existing replacement
            // exchange still handles a sword lost before this trip.
            const take = missing.map(item =>
                item.id === litBlackCandleId && !ritualCount(before, unlitBlackCandleId) &&
                !stock.some(entry => entry.id === litBlackCandleId && entry.count > 0)
                    ? { name: 'Black candle', id: unlitBlackCandleId, count: 1 } : item);
            if (!ritualCount(before, excalibur.id) && !before.equipment.some(i => i.id === excalibur.id) &&
                stock.some(i => i.id === excalibur.id && i.count > 0)) take.push(excalibur);
            return take;
        },
    });
    const banked = sdk.getState()!;
    const withdrawn = missing.filter(item => ritualCount(banked, item.id));
    if (withdrawn.length) {
        auditEvent('check', 'merlins-crystal-ritual-bank-supplies', { items: withdrawn.map(item => item.id), state: auditState(banked) });
    }
    const stillMissing = missing.filter(item => !ritualCount(banked, item.id));
    if (!stillMissing.length) return;

    questPhase('merlins-crystal-rebuild-ritual-supplies', 'Rebuilding the ritual supplies');
    auditEvent('check', 'merlins-crystal-ritual-supplies-missing', {
        items: stillMissing.map(item => item.id), state: auditState(banked),
    });
    if (!ritualCount(banked, 530)) await collectMerlinsBatBones(ctx, true);
    if (!ritualCount(sdk.getState()!, litBlackCandleId)) await lightMerlinsCandle(ctx, true);
    const ready = await sdk.waitForTicks(1);
    if (!ready.player || ready.player.isDead || ready.player.lifeId !== before.player?.lifeId ||
        supplies.some(item => !ritualCount(ready, item.id))) {
        throw new Error("Could not verify the rebuilt ritual supplies on the same life.");
    }
    auditEvent('check', 'merlins-crystal-ritual-supplies-rebuilt', { state: auditState(ready) });
}

function nearBindingAltar(state: BotWorldState | null | undefined, radius: number) {
    const player = state?.player;
    return !!player && player.level === 0 && Math.max(Math.abs(player.worldX - bindingAltar[0]),
        Math.abs(player.worldZ - bindingAltar[1])) <= radius;
}

function readingAltarInscription(state: BotWorldState | null | undefined) {
    return nearBindingAltar(state, 4) && !state?.dialog.isWaiting &&
        altarInscription.test(questDialogueText(state).replace(/\s+/g, ' '));
}

async function leaveJewellerAfterExchange(ctx: QuestContext, entry: BotWorldState) {
    if (!insideJeweller(entry, 0) || !ritualCount(entry, excalibur.id)) return;
    const { sdk } = ctx;
    const life = entry.player?.lifeId;
    const alive = (s: BotWorldState) => !!s.player && !s.player.isDead && s.player.lifeId === life;
    // The scripted door moves the player onto its outside tile. Normal walking cannot cross it.
    if (!atTile(entry, jewellerDoorInside)) await walk(ctx, ...jewellerDoorInside, 0);
    const before = await sdk.waitForTicks(1);
    if (!alive(before) || !atTile(before, jewellerDoorInside)) {
        throw new Error("Could not approach the jeweller's door from inside.");
    }
    const door = await toolkitLoc(ctx, ...jewellerDoor.tile, [jewellerDoor.id]);
    const opened = await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
    if (!opened.success && opened.reason !== 'timeout') throw new Error(opened.message);
    const outside = await sdk.waitForCondition(next => alive(next) && atTile(next, jewellerDoor.tile) &&
        !next.dialog.isOpen && !next.dialog.isWaiting, 5_000, { expectedTimeout: true });
    auditEvent('check', 'merlins-crystal-jeweller-exited', { doorId: door.id, state: auditState(outside) });
}

async function reachBindingAltar(ctx: QuestContext) {
    const { sdk } = ctx;
    await prepareMerlinWilderness(ctx);
    if (!nearBindingAltar(sdk.getState(), 6)) await walk(ctx, ...bindingAltarApproaches[0], 3);
    for (const approach of bindingAltarApproaches) {
        const before = await sdk.waitForTicks(1);
        if (atTile(before, approach)) return;
        try {
            const walked = await sdk.sendWalk(approach[0], approach[1]);
            if (!walked.success) throw new Error(walked.message);
            await sdk.waitForCondition(state => atTile(state, approach), 3_500, { expectedTimeout: true });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            if (approach === bindingAltarApproaches[1]) throw error;
            auditEvent('setback', 'merlins-crystal-altar-walk-retry', {
                approach, reason: String(error), before: auditState(before), after: auditState(sdk.getState()!),
            });
        }
    }
}

async function readBindingWords(ctx: QuestContext, entryJournal?: string) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-read-altar', 'Reading the Chaos altar inscription');
    const entry = await sdk.waitForTicks(1);
    const life = entry.player?.lifeId;
    const alive = (state: BotWorldState) => !!state.player && !state.player.isDead && state.player.lifeId === life;
    const closed = (state: BotWorldState) => !state.dialog.isOpen && !state.dialog.isWaiting && state.modalInterface === -1;
    if (!alive(entry)) throw new Error("No living player available to read the altar.");
    await leaveJewellerAfterExchange(ctx, entry);
    let source = 'inscription';
    let learned = entryJournal;
    if (!readingAltarInscription(entry)) {
        learned ??= await journalText(ctx, journal, title);
        if (!journalTextByStage[2][1].test(learned)) throw new Error("Reading the altar requires Morgan's instructions.");
        if (wordsMemorised.test(learned)) source = 'saved-journal';
        else await reachBindingAltar(ctx);
    }
    if (source === 'inscription') {
        let observed = readingAltarInscription(entry) ? entry : undefined;
        for (let attempt = 1; !observed && attempt <= 5; attempt++) {
            const before = await sdk.waitForTicks(1);
            if (!alive(before)) throw new Error("Player life changed before the altar was read.");
            if (readingAltarInscription(before)) {
                observed = before;
                break;
            }
            if (before.dialog.isWaiting) continue;
            if (!closed(before)) throw new Error("An unrelated interface blocked the altar.");
            try {
                const target = await toolkitLoc(ctx, ...bindingAltar, [bindingAltarId]);
                const check = target.optionsWithIndex.find(option => option.text === 'Check');
                if (!check) throw new Error("The mapped altar does not expose Check.");
                const sent = await sdk.sendInteractLoc(target.x, target.z, target.id, check.opIndex);
                auditEvent('check', 'merlins-crystal-altar-check', { altarId: target.id, option: check.opIndex,
                    success: sent.success, reason: sent.reason, before: auditState(before) });
                if (!sent.success && sent.reason !== 'timeout') throw new Error(sent.message);
                observed = await sdk.waitForCondition(readingAltarInscription, 4_000, { expectedTimeout: true });
            } catch (error) {
                throwIfExecutionAborted();
                if (attempt === 5) throw error;
                auditEvent('setback', 'merlins-crystal-altar-check-retry', {
                    attempt, reason: String(error), state: auditState(sdk.getState()!),
                });
            }
        }
        if (!observed) throw new Error("The altar did not show the binding inscription.");
        auditEvent('check', 'merlins-crystal-binding-words-read', { altarId: bindingAltarId, text: questDialogueText(observed),
            state: auditState(observed) });
        for (let attempt = 1; attempt <= 4; attempt++) {
            const before = await sdk.waitForTicks(1);
            if (closed(before)) break;
            if (!alive(before) || !readingAltarInscription(before)) throw new Error("The inscription is no longer open.");
            const clicked = await sdk.clickDialogByText(/^click here to continue$/i);
            auditEvent('check', 'merlins-crystal-altar-continue', { attempt, pageId: before.dialog.pageId,
                success: clicked.success, reason: clicked.reason, state: auditState(before) });
            try {
                if (!clicked.success && clicked.reason !== 'timeout' && !closed(sdk.getState()!)) throw new Error(clicked.message);
                await sdk.waitForCondition(closed, 3_500, { expectedTimeout: true });
                break;
            } catch (error) {
                throwIfExecutionAborted();
                if (attempt === 4) throw error;
                auditEvent('setback', 'merlins-crystal-altar-continue-retry', {
                    attempt, reason: String(error), state: auditState(sdk.getState()!),
                });
            }
        }
    }
    // Leave as soon as the inscription closes. Journal and bank interactions
    // wait until the southbound walk has cleared the Wilderness.
    const returned = await leaveMerlinWilderness(ctx);
    if (source === 'inscription') learned = await journalText(ctx, journal, title);
    const state = await sdk.waitForTicks(1);
    if (!learned || !wordsMemorised.test(learned) || !journalTextByStage[2][1].test(learned) || !alive(state) || !closed(state)) {
        throw new Error("The journal did not confirm the binding words with the inscription closed.");
    }
    auditEvent('check', 'merlins-crystal-altar-verified', {
        source, clause: learned.match(wordsMemorised)?.[0], state: auditState(state),
    });
    if (returned) await restoreRitualSupplies(ctx);
    return sdk.getState()!;
}

async function summonThrantax(ctx: QuestContext) {
    const { sdk } = ctx;
    for (let attempt = 1; attempt <= 4; attempt++) {
        const state = await sdk.waitForTicks(1);
        if (ritualDialogue(state)) return state;
        const approach = ritualApproaches[(attempt - 1) % ritualApproaches.length] ?? ritualSymbol;
        try {
            if (!atTile(state, approach)) await travel(ctx, approach[0], approach[1], 0);
            const ready = await sdk.waitForTicks(1);
            if (ritualDialogue(ready)) return ready;
            const bones = ready.inventory.find(item => item.id === 530);
            if (!bones || !ritualCount(ready, 32) || !atTile(ready, approach) || ready.player?.isDead) {
                throw new Error("Thrantax requires the ritual tile, bat bones and a lit black candle.");
            }
            const sent = await sdk.sendDropItem(bones.slot);
            auditEvent('check', 'merlins-crystal-ritual-drop', { itemId: bones.id, slot: bones.slot,
                success: sent.success, reason: sent.reason, state: auditState(ready) });
            if (!sent.success) throw new Error(sent.message);
            const scene = await sdk.waitForCondition(ritualDialogue, 5_000, { expectedTimeout: true });
            auditEvent('check', 'merlins-crystal-ritual-summoned', { state: auditState(scene) });
            return scene;
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (ritualDialogue(fresh)) return fresh;
            if (attempt === 4) throw error;
            auditEvent('setback', 'merlins-crystal-ritual-summon-retry', { attempt, message: String(error), state: auditState(fresh) });
        }
    }
    throw new Error("The ritual did not summon Thrantax.");
}

async function finishThrantaxDialogue(ctx: QuestContext, state: BotWorldState) {
    const { sdk } = ctx;
    for (let attempt = 1; attempt <= 24; attempt++) {
        if (state.dialog.isWaiting) {
            state = await sdk.waitForTicks(1);
            continue;
        }
        if (!state.dialog.isOpen) return state;
        const dialog = state.dialog;
        const text = questDialogueText(state);
        const selected = dialog.options.find(option => bindingWords.test(option.text));
        if (!selected && !ritualPages.test(text)) throw new Error("An unexpected dialogue interrupted the binding ritual.");
        if (selected) {
            auditEvent('check', 'merlins-crystal-binding-choice', { pageId: dialog.pageId, option: selected.text, index: selected.index,
                offered: dialog.options.map(option => option.text), state: auditState(state) });
        }
        const chosen = await sdk.clickDialogByText(selected ? bindingWords : candleContinue);
        try {
            if (!chosen.success) throw new Error(chosen.message);
            state = await sdk.waitForCondition(next => !next.dialog.isWaiting &&
                (!next.dialog.isOpen || next.dialog.pageId !== dialog.pageId), 4_000, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt === 24) throw error;
            auditEvent('setback', 'merlins-crystal-binding-dialogue-retry', { attempt, reason: chosen.reason, message: String(error) });
            state = await sdk.waitForTicks(1);
        }
    }
    throw new Error("Thrantax's dialogue did not finish.");
}

async function bindThrantax(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-bind-thrantax', 'Binding Thrantax at Camelot');
    let state = sdk.getState()!;
    if (!ritualDialogue(state)) {
        const text = await journalText(ctx, journal, title);
        if (journalTextByStage[1][1].test(text)) return sdk.getState()!;
        if (!journalTextByStage[2][1].test(text)) throw new Error("The ritual requires Morgan's rescue instructions.");
        if (!wordsMemorised.test(text) || inMerlinWilderness(sdk.getState()!)) await readBindingWords(ctx, text);
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
        state = sdk.getState()!;
        if (!ritualDialogue(state)) {
            await restoreRitualSupplies(ctx);
            questPhase('merlins-crystal-bind-thrantax', 'Binding Thrantax at Camelot');
            state = await summonThrantax(ctx);
        }
        const litBefore = ritualCount(state, 32);
        const settled = await finishThrantaxDialogue(ctx, state);
        if (ritualCount(settled, 32) < litBefore) {
            const hostile = await sdk.waitForTicks(1);
            const npc = hostile.nearbyNpcs.find(npc => npc.id === thrantaxId);
            auditEvent('setback', 'merlins-crystal-ritual-candle-lost', { attempt, litBefore, litAfter: ritualCount(hostile, 32),
                npc: npc && { id: npc.id, index: npc.index, inCombat: npc.inCombat, targetIndex: npc.targetIndex },
                state: auditState(hostile) });
            await travel(ctx, ...ritualRetreat, 1);
            const retryStage = await stage(ctx);
            if (retryStage !== 4) throw new Error("The interrupted ritual changed the expected journal.");
            auditEvent('check', 'merlins-crystal-ritual-retreated', { journalStage: retryStage, state: auditState(sdk.getState()!) });
            await sdk.waitForTicks(Math.max(0, state.tick + 104 - (sdk.getState()?.tick ?? 0)));
            continue;
        }
        if (await stage(ctx) !== 5) throw new Error("The journal did not confirm Thrantax's binding.");
        const reached = sdk.getState()!;
        if (!atTile(reached, ritualLanding) || reached.dialog.isOpen || reached.player?.isDead) {
            throw new Error("The ritual did not stop at the expected Camelot handoff.");
        }
        return reached;
    }
    throw new Error("Thrantax remained unbound after the ritual retries.");
}

function inCrystalRoom(state: BotWorldState) {
    return state.player?.level === crystal.plane &&
        Math.max(Math.abs(state.player.worldX - crystal.tile[0]), Math.abs(state.player.worldZ - crystal.tile[1])) <= 2;
}

function releasingMerlin(state: BotWorldState) {
    return inCrystalRoom(state) && state.dialog.isOpen && merlinScene.test(questDialogueText(state));
}

async function crossCrystalLadder(ctx: QuestContext, from: 0 | 1 | 2, direction: 'up' | 'down') {
    const { sdk } = ctx;
    const to = from + (direction === 'up' ? 1 : -1);
    const ladder = from === 0 || to === 0 ? crystalLadders[0] : crystalLadders[1];
    const id = direction === 'up' ? 1747 : 1746;
    for (let attempt = 0; attempt < 4; attempt++) {
        const approach = ladder.approaches[attempt % 2 === 0 ? 0 : 1];
        const onLanding = (state: BotWorldState) => atTile(state, approach, to);
        try {
            await travel(ctx, approach[0], approach[1], 0, from);
            const loc = await toolkitLoc(ctx, ladder.tile[0], ladder.tile[1], [id]);
            const state = await sdk.waitForTicks(1);
            if (!atTile(state, approach, from) || state.player?.isDead) throw new Error("Left the ladder approach.");
            const sent = await sdk.sendInteractLoc(loc.x, loc.z, id, 1);
            auditEvent('check', 'merlins-crystal-tower-climb', { id, from, to, tile: ladder.tile,
                success: sent.success, reason: sent.reason, state: auditState(state) });
            const arrived = await sdk.waitForCondition(onLanding, sent.success || sent.reason === 'timeout' ? 4_000 : 900,
                { expectedTimeout: true });
            auditEvent('check', 'merlins-crystal-tower-landing', { id, from, to, state: auditState(arrived) });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (onLanding(fresh)) {
                auditEvent('check', 'merlins-crystal-tower-landing', { id, from, to, state: auditState(fresh) });
                return;
            }
            if (attempt === 3 || fresh.player?.isDead || fresh.player?.level !== from) throw error;
            auditEvent('setback', 'merlins-crystal-tower-retry', { id, from, attempt: attempt + 1,
                message: String(error), state: auditState(fresh) });
        }
    }
}

async function leaveCrystalTower(ctx: QuestContext) {
    const floor = ctx.sdk.getState()?.player?.level;
    if (floor === 2 && inCrystalRoom(ctx.sdk.getState()!)) await crossCrystalLadder(ctx, 2, 'down');
    if (ctx.sdk.getState()?.player?.level === 1) await crossCrystalLadder(ctx, 1, 'down');
}

function nearJewellerDoor(state: BotWorldState | null | undefined, radius: number) {
    const player = state?.player;
    return !!player && player.level === 0 && Math.max(Math.abs(player.worldX - jewellerDoor.tile[0]),
        Math.abs(player.worldZ - jewellerDoor.tile[1])) <= radius;
}

function breadPage(state: BotWorldState | null | undefined) {
    if (!nearJewellerDoor(state, 5) || !state?.dialog.isOpen || state.dialog.isWaiting) return;
    const text = questDialogueText(state).replace(/\s+/g, ' ').trim();
    if (state.dialog.options.some(option => acceptBreadOffer.test(option.text))) return { kind: 'offer', text };
    if (!state.dialog.options.some(option => candleContinue.test(option.text))) return;
    if (/you give bread to the beggar/i.test(text)) return { kind: 'payment', text };
    if (breadRewardText.test(text) || /thank you very much/i.test(text) &&
        state.nearbyNpcs.some(npc => npc.id === beggarId)) return { kind: 'paid', text };
    if (breadRequestText.test(text)) return { kind: 'request', text };
}

function nearbyBreadBeggar(state: BotWorldState) {
    return state.nearbyNpcs.find(npc => npc.id === beggarId &&
        Math.max(Math.abs((npc.tileX ?? npc.x) - jewellerDoor.tile[0]),
            Math.abs((npc.tileZ ?? npc.z) - jewellerDoor.tile[1])) <= 2);
}

async function approachBreadDoor(ctx: QuestContext) {
    const { sdk } = ctx;
    if (insideJeweller(sdk.getState(), 0)) return;
    if (!nearJewellerDoor(sdk.getState(), 6)) await travel(ctx, ...breadDoorApproach, 4);
    const approaches = [breadDoorApproach, alternateBreadApproach];
    for (const destination of approaches) {
        const before = await sdk.waitForTicks(1);
        if (atTile(before, destination)) return;
        try {
            const sent = await sdk.sendWalk(destination[0], destination[1]);
            if (!sent.success) throw new Error(sent.message);
            await sdk.waitForCondition(next => atTile(next, destination), 3_800, { expectedTimeout: true });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            if (destination === alternateBreadApproach) throw error;
            auditEvent('setback', 'merlins-crystal-bread-walk-retry', { destination, reason: String(error),
                before: auditState(before), after: auditState(sdk.getState()!) });
        }
    }
}

async function enterJewellerForLadder(ctx: QuestContext) {
    const { sdk } = ctx;
    await approachBreadDoor(ctx);
    const before = await sdk.waitForTicks(1);
    const door = await toolkitLoc(ctx, ...jewellerDoor.tile, [jewellerDoor.id]);
    const opened = await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
    if (!opened.success && opened.reason !== 'timeout') throw new Error(opened.message);
    const settledInside = (state: BotWorldState) => insideJeweller(state, 0) && !state.dialog.isOpen &&
        !state.dialog.isWaiting && state.modalInterface === -1;
    const observed = await sdk.waitForCondition(state => settledInside(state) ||
        !!breadPage(state), 5_000, { expectedTimeout: true });
    if (!settledInside(observed)) await continueDialog(ctx, [declineBreadOffer], 8);
    const inside = await sdk.waitForCondition(settledInside, 5_000, { expectedTimeout: true });
    auditEvent('check', 'merlins-crystal-jeweller-entered', {
        doorId: door.id, before: auditState(before), state: auditState(inside),
    });
    return inside;
}

async function giveBreadForExcalibur(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    questPhase('merlins-crystal-give-bread', "Giving the Port Sarim beggar a loaf of bread");
    let entry = await sdk.waitForTicks(1);
    const life = entry.player?.lifeId;
    const alive = (state: BotWorldState) => !!state.player && !state.player.isDead && state.player.lifeId === life;
    const closed = (state: BotWorldState) => !state.dialog.isOpen && !state.dialog.isWaiting && state.modalInterface === -1;
    if (!alive(entry)) throw new Error("No living player available to offer bread.");
    if (ritualCount(entry, excalibur.id)) return closed(entry) ? entry : sdk.waitForCondition(closed, 5_000);
    if (insideJeweller(entry, 1)) {
        entry = await crossJewellerLadder(ctx, 'down');
        auditEvent('check', 'merlins-crystal-bread-ground', { state: auditState(entry) });
    }
    const inherited = breadPage(entry);
    if (!inherited && !ritualCount(entry, breadForSword.id)) {
        const acquired = await ensureBread(ctx, 1, { keep: retainCrystalSupplies });
        entry = await sdk.waitForTicks(1);
        auditEvent('milestone', 'merlins-crystal-bread-recovered', { ...acquired, state: auditState(entry) });
    }
    const expectedBread = ritualCount(entry, breadForSword.id) - (inherited?.kind === 'paid' ? 0 : 1);
    if (expectedBread < 0) throw new Error("Bring a loaf of bread before making the offer.");
    if (!inherited) await approachBreadDoor(ctx);
    const completed = (state: BotWorldState) => alive(state) && closed(state) &&
        ritualCount(state, breadForSword.id) === expectedBread && ritualCount(state, excalibur.id) === 1;
    const arrived = (state: BotWorldState) => !!breadPage(state) || !state.dialog.isWaiting && !!nearbyBreadBeggar(state);

    let setbacks = 0;
    let openedDoor = false;
    let crossedBack = false;
    for (let attempt = 1; attempt <= 24; attempt++) {
        const before = await sdk.waitForTicks(1);
        if (!alive(before)) throw new Error("Player life changed during the bread exchange.");
        if (completed(before)) return before;
        const page = breadPage(before);
        try {
            if (page) {
                if (page.kind === 'offer' && ritualCount(before, breadForSword.id) !== expectedBread + 1) {
                    throw new Error("The loaf of bread is no longer available for the offer.");
                }
                const clicked = await sdk.clickDialogByText(page.kind === 'offer' ? acceptBreadOffer : candleContinue);
                auditEvent('check', 'merlins-crystal-bread-page', { page: page.kind, text: page.text, pageId: before.dialog.pageId,
                    success: clicked.success, reason: clicked.reason, state: auditState(before) });
                const observed = sdk.getState();
                if (observed && completed(observed)) return observed;
                if (!clicked.success && clicked.reason !== 'timeout') throw new Error(clicked.message);
                const pageAdvanced = (next: BotWorldState) => completed(next) || !next.dialog.isWaiting &&
                    (!next.dialog.isOpen || next.dialog.pageId !== before.dialog.pageId);
                const progressed = await sdk.waitForCondition(pageAdvanced, 3_800, { expectedTimeout: true }).catch(error => {
                    throwIfExecutionAborted();
                    if (clicked.success && (sdk.getState()?.tick ?? before.tick) === before.tick &&
                        error instanceof Error && error.message === 'waitForCondition timed out') {
                        return sdk.waitForCondition(pageAdvanced, 4_200, { expectedTimeout: true });
                    }
                    throw error;
                });
                if (completed(progressed)) return progressed;
                setbacks = 0;
                continue;
            }
            if (before.dialog.isWaiting) continue;
            if (!closed(before) || ritualCount(before, breadForSword.id) !== expectedBread + 1) {
                throw new Error("The beggar's exchange closed before the reward was verified.");
            }
            const beggar = openedDoor ? nearbyBreadBeggar(before) : undefined;
            if (beggar && beggar.reachable !== false) {
                const talked = await bot.talkTo(beggar);
                auditEvent('check', 'merlins-crystal-bread-beggar', { npcId: beggar.id, npcIndex: beggar.index,
                    success: talked.success, state: auditState(before) });
                if (!talked.success) throw new Error(talked.message);
                await sdk.waitForCondition(next => !!breadPage(next), 4_500, { expectedTimeout: true });
            } else {
                if (beggar && !atTile(before, jewellerDoorInside)) {
                    throw new Error("The beggar is temporarily out of reach.");
                }
                if (beggar && crossedBack) throw new Error("Could not return outside to the beggar.");
                const door = await toolkitLoc(ctx, ...jewellerDoor.tile, [jewellerDoor.id]);
                if (beggar) {
                    auditEvent('check', 'merlins-crystal-bread-exit-for-beggar', {
                        npcId: beggar.id, npcIndex: beggar.index, reachable: beggar.reachable, state: auditState(before),
                    });
                }
                const opened = await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
                auditEvent('check', 'merlins-crystal-bread-door', { id: door.id, tile: jewellerDoor.tile,
                    success: opened.success, reason: opened.reason, state: auditState(before) });
                if (!opened.success && opened.reason !== 'timeout') throw new Error(opened.message);
                if (beggar) {
                    await sdk.waitForCondition(next => atTile(next, jewellerDoor.tile) &&
                        nearbyBreadBeggar(next)?.index === beggar.index && nearbyBreadBeggar(next)?.reachable !== false,
                    4_500, { expectedTimeout: true });
                    crossedBack = true;
                    setbacks = 0;
                    continue;
                }
                const observed = await sdk.waitForCondition(arrived, 4_500, { expectedTimeout: true });
                if (!breadPage(observed)) {
                    // The scripted crossing can still be in flight when the beggar first appears.
                    const settled = await sdk.waitForTicks(2);
                    if (atTile(settled, jewellerDoorInside)) await sdk.waitForTicks(3);
                }
                openedDoor = true;
            }
            setbacks = 0;
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = sdk.getState();
            if (fresh && completed(fresh)) return fresh;
            if (++setbacks === 4) throw error;
            auditEvent('setback', 'merlins-crystal-bread-retry', { attempt, reason: String(error), state: fresh && auditState(fresh) });
        }
    }
    throw new Error("Could not verify the bread-for-Excalibur exchange.");
}

async function replaceCrystalSword(ctx: QuestContext) {
    const { sdk } = ctx;
    if (!ritualCount(sdk.getState()!, breadForSword.id)) {
        const acquired = await ensureBread(ctx, 1, { keep: retainCrystalSupplies,
            unavailable: new Map([['bank', 'No sword or bread after bank withdrawal']]) });
        auditEvent('check', 'merlins-crystal-replacement-bread', { itemId: breadForSword.id,
            ...acquired, state: auditState(sdk.getState()!) });
    }
    const offer = await requestExcalibur(ctx);
    if (!offer) throw new Error("The Lady of the Lake detected an owned Excalibur.");
    await travel(ctx, ...jewellerDoor.approach, 0);
    const door = await toolkitLoc(ctx, ...jewellerDoor.tile, [jewellerDoor.id]);
    const before = sdk.getState()!;
    const offered = await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
    if (!offered.success) throw new Error(offered.message);
    const scene = await sdk.waitForCondition(next => next.dialog.isOpen &&
        /family and I are starving|spare me a simple loaf of bread|have you got any bread/i.test(questDialogueText(next)), 5_000);
    auditEvent('check', 'merlins-crystal-replacement-beggar', { doorId: door.id, text: questDialogueText(scene),
        state: auditState(scene) });
    await continueDialog(ctx, [/^yes certainly\.$/i, /^yes, here you go\.$/i], 14);
    const replaced = await sdk.waitForCondition(next => ritualCount(next, excalibur.id) === 1 &&
        ritualCount(next, breadForSword.id) === ritualCount(before, breadForSword.id) - 1, 5_000);
    auditEvent('check', 'merlins-crystal-replacement-exchanged', { itemId: excalibur.id, paidItem: breadForSword.id,
        state: auditState(replaced) });
}

async function readyCrystalSword(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    if (sdk.getInventory().some(item => item.id === excalibur.id)) return;
    const worn = sdk.getEquipment().find(item => item.id === excalibur.id);
    if (!worn || sdk.getInventory().length === 28) {
        await leaveCrystalTower(ctx);
        await prepareQuestStep(ctx, { bank: 'nearest', keep: retainCrystalSupplies, slots: 1,
            withdraw: worn ? [] : [excalibur], selectWithdrawals: worn ? undefined : stock =>
                stock.some(item => item.id === excalibur.id) ? [excalibur] : [breadForSword] });
    }
    if (worn) {
        const takenOff = await bot.unequipItem(worn);
        if (!takenOff.success) throw new Error(takenOff.message);
    }
    const needsReplacement = !sdk.getInventory().some(item => item.id === excalibur.id);
    if (needsReplacement) await replaceCrystalSword(ctx);
    const ready = await sdk.waitForTicks(1);
    if (!ready.inventory.some(item => item.id === excalibur.id) ||
        ready.equipment.some(item => item.id === excalibur.id)) throw new Error("Excalibur is missing from the backpack.");
    auditEvent('check', 'merlins-crystal-sword-ready', { itemId: excalibur.id,
        source: worn ? 'equipment' : needsReplacement ? 'beggar' : 'bank', state: auditState(ready) });
}

async function shatterMerlinsCrystal(ctx: QuestContext) {
    const { sdk } = ctx;
    for (let attempt = 0; attempt < 4; attempt++) {
        const approach = crystalApproaches[attempt % 2 === 0 ? 0 : 1];
        try {
            await travel(ctx, approach[0], approach[1], 0, crystal.plane);
            const target = await toolkitLoc(ctx, ...crystal.tile, [crystal.id]);
            const ready = await sdk.waitForTicks(1);
            const sword = ready.inventory.find(item => item.id === excalibur.id);
            if (!sword || !atTile(ready, approach, crystal.plane) || ready.player?.isDead) {
                throw new Error("The crystal needs a living player with Excalibur on its floor.");
            }
            const previous = ready.gameMessages.at(-1)?.observationId ?? 0;
            const sent = await sdk.sendUseItemOnLoc(sword.slot, target.x, target.z, target.id);
            auditEvent('check', 'merlins-crystal-strike', { itemId: sword.id, locId: target.id, target: crystal.tile,
                slot: sword.slot, success: sent.success, reason: sent.reason, state: auditState(ready) });
            const scene = await sdk.waitForCondition(next => releasingMerlin(next) || next.gameMessages.some(message =>
                message.type === 0 && !message.sender &&
                (message.observationId === undefined ? message.tick > ready.tick : message.observationId > previous) &&
                shatterText.test(message.text)), sent.success || sent.reason === 'timeout' ? 5_000 : 900, { expectedTimeout: true });
            auditEvent('check', 'merlins-crystal-shattered', { locId: target.id, state: auditState(scene),
                text: questDialogueText(scene), message: scene.gameMessages.find(message => shatterText.test(message.text))?.text });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (releasingMerlin(fresh)) {
                auditEvent('check', 'merlins-crystal-shattered', { locId: crystal.id, state: auditState(fresh),
                    text: questDialogueText(fresh) });
                return;
            }
            if (fresh.player?.isDead) throw error;
            if (await stage(ctx) === 6) {
                auditEvent('check', 'merlins-crystal-shattered', { locId: crystal.id, state: auditState(sdk.getState()!),
                    journalStage: 6 });
                return;
            }
            if (attempt === 3) throw error;
            auditEvent('setback', 'merlins-crystal-strike-retry', { attempt: attempt + 1, message: String(error), state: auditState(fresh) });
        }
    }
}

async function freeMerlin(ctx: QuestContext, current: number) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-free-merlin', 'Freeing Merlin from the crystal');
    if (current === 5) {
        await readyCrystalSword(ctx);
        const floor = sdk.getState()?.player?.level;
        if (floor === 0) await crossCrystalLadder(ctx, 0, 'up');
        if (sdk.getState()?.player?.level === 1) await crossCrystalLadder(ctx, 1, 'up');
        await shatterMerlinsCrystal(ctx);
    }
    let scene = await sdk.waitForTicks(1);
    if (current === 5 && !scene.dialog.isOpen) {
        scene = await sdk.waitForCondition(releasingMerlin, 3_000, { expectedTimeout: true }).catch(() => {
            throwIfExecutionAborted();
            return sdk.getState()!;
        });
    }
    if (releasingMerlin(scene) || scene.dialog.isWaiting) await continueDialog(ctx, [], 12);
    if (current === 5) {
        const present = (await sdk.scanNearbyLocs(4)).some(loc => loc.id === crystal.id && loc.level === crystal.plane &&
            loc.x === crystal.tile[0] && loc.z === crystal.tile[1]);
        auditEvent('check', 'merlins-crystal-crystal-observed', { locId: crystal.id, present, state: auditState(sdk.getState()!) });
    }
    const savedStage = await stage(ctx);
    const ready = await sdk.waitForTicks(1);
    if (savedStage !== 6 || !inCrystalRoom(ready) || ready.dialog.isOpen || ready.dialog.isWaiting ||
        ready.modalInterface !== -1 || ready.player?.isDead) throw new Error("Could not verify Merlin's release in the journal.");
    handoff(ready, 'free-merlin', 6, { crystalId: crystal.id, swordId: excalibur.id, resumed: current === 6 });
}

function claimingRoyalReward(state: BotWorldState) {
    return state.dialog.isOpen && royalRewardPage.test(questDialogueText(state));
}

function acceptingArthurQuest(state: BotWorldState) {
    return state.dialog.isOpen && (arthurOfferPages.test(questDialogueText(state)) ||
        state.dialog.options.some(option => acceptArthurChoice.test(option.text)));
}

function talkingToGawain(state: BotWorldState) {
    return state.player?.level === 0 && state.dialog.isOpen &&
        Math.max(Math.abs(state.player.worldX - 2763), Math.abs(state.player.worldZ - 3506)) <= 8 &&
        (gawainPages.test(questDialogueText(state).replace(/\s+/g, ' ')) ||
            state.dialog.options.some(option => askGawain.test(option.text) || thankGawain.test(option.text)));
}

function talkingToLancelot(state: BotWorldState) {
    return state.player?.level === sirLancelot.plane && state.dialog.isOpen &&
        Math.max(Math.abs(state.player.worldX - 2759), Math.abs(state.player.worldZ - 3515)) <= 8 &&
        (lancelotPages.test(questDialogueText(state).replace(/\s+/g, ' ')) ||
            state.dialog.options.some(option => askLancelot.test(option.text)));
}

async function openCourtDialogue(ctx: QuestContext, npc: CourtNpc, expectedPage: (state: BotWorldState) => boolean) {
    const { sdk } = ctx;
    for (let attempt = 0; attempt < 4; attempt++) {
        const approach = npc.approaches[attempt % 2 === 0 ? 0 : 1];
        try {
            await travel(ctx, approach[0], approach[1], 0, npc.plane);
            const target = sdk.getNearbyNpcs().find(entry => entry.id === npc.id && entry.reachable !== false);
            const state = await sdk.waitForTicks(1);
            if (expectedPage(state)) return state;
            if (!target || !state.nearbyNpcs.some(entry => entry.id === npc.id && entry.index === target.index &&
                entry.reachable !== false)) throw new Error(`${npc.name} is not reachable from the current observation.`);
            if (!atTile(state, approach, npc.plane) || state.player?.isDead || state.dialog.isOpen || state.dialog.isWaiting) {
                throw new Error(`${npc.name}'s conversation is not ready to open.`);
            }
            const sent = await sdk.sendTalkToNpc(target.index);
            auditEvent('check', `merlins-crystal-${npc.key}-talk`, { npcId: target.id, npcIndex: target.index,
                success: sent.success, reason: sent.reason, state: auditState(state) });
            return await sdk.waitForCondition(expectedPage, sent.success || sent.reason === 'timeout' ? 4_500 : 900,
                { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (expectedPage(fresh)) return fresh;
            if (attempt === 3 || fresh.player?.isDead || fresh.dialog.isOpen) throw error;
            auditEvent('setback', `merlins-crystal-${npc.key}-retry`, { attempt: attempt + 1,
                message: String(error), state: auditState(fresh) });
        }
    }
    throw new Error(`Could not open ${npc.name}'s conversation.`);
}

async function finishCourtDialogue(ctx: QuestContext, npc: CourtNpc, expectedPage: (state: BotWorldState) => boolean,
    expectedChoices: readonly RegExp[], auditStep: 'accept' | 'gawain' | 'lancelot') {
    const { sdk } = ctx;
    let state = await sdk.waitForTicks(1);
    if (!expectedPage(state)) state = await openCourtDialogue(ctx, npc, expectedPage);
    for (let attempt = 0; attempt < 24; attempt++) {
        const dialog = state.dialog;
        if (!dialog.isOpen || dialog.isWaiting) {
            state = await sdk.waitForTicks(1);
            if (!state.dialog.isOpen && !state.dialog.isWaiting && readQuest(ctx, journal) === 'in-progress') break;
            continue;
        }
        if (!expectedPage(state)) throw new Error(`Unexpected page during ${npc.name}'s conversation.`);
        const choice = dialog.options.find(option => expectedChoices.some(expected => expected.test(option.text)))
            ?? dialog.options.find(option => candleContinue.test(option.text));
        if (!choice) throw new Error("The current offer page has no expected dialogue option.");
        const sent = await sdk.clickDialogByText(choice.text);
        auditEvent('check', `merlins-crystal-${auditStep}-page`, { choice: choice.text, page: questDialogueText(state),
            success: sent.success, reason: sent.reason, state: auditState(state) });
        state = await sdk.waitForCondition(next => !next.dialog.isWaiting &&
            (!next.dialog.isOpen || next.dialog.pageId !== dialog.pageId),
        sent.success || sent.reason === 'timeout' ? 3_000 : 800, { expectedTimeout: true }).catch(() => {
            throwIfExecutionAborted();
            return sdk.getState()!;
        });
    }
    if (state.dialog.isOpen || state.dialog.isWaiting) throw new Error(`${npc.name}'s conversation did not close.`);
}

async function acceptArthurQuest(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-start', 'Accepting the quest from King Arthur');
    await finishCourtDialogue(ctx, kingArthur, acceptingArthurQuest, [acceptArthurChoice], 'accept');
    if (await stage(ctx) !== 1) {
        throw new Error("Could not verify the closed acceptance dialogue and journal stage 1.");
    }
    const accepted = await sdk.waitForTicks(1);
    handoff(accepted, 'start', 1, { npcId: kingArthur.id, journal });
}

async function askSirGawain(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-gawain', 'Asking Sir Gawain who trapped Merlin');
    await finishCourtDialogue(ctx, sirGawain, talkingToGawain, [askGawain, thankGawain], 'gawain');
    if (await stage(ctx) !== 2) throw new Error("The journal did not record Sir Gawain's answer.");
    const informed = await sdk.waitForTicks(1);
    handoff(informed, 'gawain', 2, { npcId: sirGawain.id, journal });
}

async function askSirLancelot(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-lancelot', 'Asking Sir Lancelot about the Keep');
    await finishCourtDialogue(ctx, sirLancelot, talkingToLancelot, [askLancelot], 'lancelot');
    if (await stage(ctx) !== 3) throw new Error("The journal did not record Sir Lancelot's route into the Keep.");
    const informed = await sdk.waitForTicks(1);
    handoff(informed, 'lancelot', 3, { npcId: sirLancelot.id, journal });
}

async function closeRoyalReward({ sdk }: QuestContext) {
    const state = sdk.getState()!;
    if (state.modalInterface !== -1 || state.dialog.isOpen || state.dialog.isWaiting) {
        await sdk.sendCloseModal();
    }
    return sdk.waitForCondition(next => next.modalInterface === -1 && !next.dialog.isOpen && !next.dialog.isWaiting, 5_000);
}

async function finishCompletedRerun(ctx: QuestContext, entry: BotWorldState) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-rerun-complete', 'Verifying the completed Merlin’s Crystal journal');
    await sdk.waitForTicks(1);
    const finished = await closeRoyalReward(ctx);
    if (finished.questJournal?.[journal] !== 'complete' ||
        finished.questPoints !== entry.questPoints ||
        finished.questJournal?.[grailJournal] !== entry.questJournal?.[grailJournal]) {
        throw new Error("The completed quest or Holy Grail state changed during the rerun.");
    }
    handoff(finished, 'rerun-complete', 7, {
        journal, questPoints: finished.questPoints, grail: finished.questJournal?.[grailJournal],
    });
}

async function claimRoyalReward(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-claim-reward', 'Claiming King Arthur’s reward');
    const entry = sdk.getState()!;
    const before = entry.questPoints;
    if (before === undefined) throw new Error("Quest points are unavailable before King Arthur's reward.");
    const grail = entry.questJournal?.[grailJournal];
    const committed = (state: BotWorldState) => state.questJournal?.[journal] === 'complete' &&
        state.questPoints === before + rewardPoints && state.questJournal?.[grailJournal] === grail;
    if (!claimingRoyalReward(entry)) {
        await leaveCrystalTower(ctx);
        await openCourtDialogue(ctx, kingArthur, claimingRoyalReward);
    }
    let receiptError: unknown;
    try {
        await continueDialog(ctx, [], 6);
    } catch (error) {
        throwIfExecutionAborted();
        receiptError = error;
    }
    await sdk.waitForCondition(committed, 7_000).catch(error => { throw receiptError ?? error; });
    const reward = await sdk.waitForTicks(1);
    auditEvent('check', 'merlins-crystal-reward-observed', { npcId: kingArthur.id, pointsBefore: before,
        pointsAfter: reward.questPoints, grail, modal: reward.modalInterface,
        receiptError: receiptError === undefined ? undefined : String(receiptError), state: auditState(reward) });
    const closed = await closeRoyalReward(ctx);
    if (!committed(closed)) throw new Error("Could not verify the saved reward and unchanged Holy Grail journal.");
    handoff(closed, 'claim-reward', 7, { npcId: kingArthur.id, pointsBefore: before, pointsAfter: closed.questPoints, grail });
}

async function runMerlinsCrystal(ctx: QuestContext, route?: string) {
    const { bot, sdk } = ctx;
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    let entry = sdk.getState()!;
    if (entry.questJournal?.[journal] === 'complete') return finishCompletedRerun(ctx, entry);
    if ((nearJewellerDoor(entry, 5) || nearBindingAltar(entry, 4)) && entry.dialog.isWaiting) {
        entry = await sdk.waitForCondition(next => !next.dialog.isWaiting, 5_000);
    }
    const activeAltar = readQuest(ctx, journal) === 'in-progress' && readingAltarInscription(entry);
    const activeBread = readQuest(ctx, journal) === 'in-progress' && !!breadPage(entry);
    const activeRitual = ritualArea(entry, 8) && ritualDialogue(entry);
    const activeRelease = releasingMerlin(entry);
    const activeReward = claimingRoyalReward(entry);
    const activeAcceptance = acceptingArthurQuest(entry);
    const activeGawain = readQuest(ctx, journal) === 'in-progress' && talkingToGawain(entry);
    const activeLancelot = readQuest(ctx, journal) === 'in-progress' && talkingToLancelot(entry);
    const activeCrate = route !== 'board-return' && insideCrate(sdk.getState()) && sdk.getDialog()?.isOpen;
    if (activeCrate) {
        questPhase('merlins-crystal-land-keep', "Resuming the crate scene");
        await leaveCrate(ctx);
    }
    if (nearMerlinsBeehives(entry) && merlinsWaxPage(entry) ||
        nearCandleShop(entry, 8) && waxTradePage(entry) &&
            (candleTradeCount(entry, waxBucketId) || candleTradeCount(entry, unlitBlackCandleId))) {
        await closeWaxDialogue(ctx);
    }
    if (!activeAltar && !activeBread && !activeRitual && !activeRelease && !activeReward && !activeAcceptance && !activeGawain &&
        !activeLancelot && entry.modalInterface !== questScroll) {
        await bot.closeInterface();
    }
    const beforeJournal = sdk.getState();
    const activeMorgan = inKeep(beforeJournal) && beforeJournal?.player?.level === 2 && morganDialogue(beforeJournal);
    let current = activeAcceptance ? 0 : activeGawain ? 1 : activeLancelot ? 2 : activeMorgan ? 3
        : activeAltar || activeBread || activeRitual || route === 'bind-thrantax' ? 4
        : (activeRelease || activeReward) && readQuest(ctx, journal) !== 'complete' ? 6 : await stage(ctx);
    auditEvent('check', 'merlins-crystal-stage-selected', {
        journalStage: current, state: auditState(sdk.getState()!),
    });
    if (current === 7) return finishCompletedRerun(ctx, sdk.getState()!);
    if (current === 0) {
        if (!activeAcceptance) {
            await prepareMerlinsCrystal(ctx);
            handoff(sdk.getState()!, 'prepare', current, { loadout: true });
        }
        await acceptArthurQuest(ctx);
        current = 1;
    }
    if (current === 1) {
        await askSirGawain(ctx);
        current = 2;
    }
    if (current === 2) {
        await askSirLancelot(ctx);
        current = 3;
    }
    if (current === 3 && !activeMorgan) {
        if (!activeCrate && !insideCrate(sdk.getState()) && !inKeep(sdk.getState())) {
            if (!merlinsLoadoutReady(ctx)) await prepareMerlinsCrystal(ctx);
            const boarded = await boardOutbound(ctx);
            handoff(boarded, 'board-outbound', current, { crateId: outboundCrateId, option: 2 });
        }
        if (!inKeep(sdk.getState()) || atTile(sdk.getState(), keepLanding)) {
            const landed = await landKeep(ctx);
            handoff(landed, 'land-keep', current);
        }
        const reached = await reachMordred(ctx);
        handoff(reached, 'reach-mordred', current);
    }
    if (current === 3) {
        const spared = await spareMordred(ctx);
        current = 4;
        handoff(spared, 'spare-mordred', current);
    }
    const position = sdk.getState();
    if (current === 4 && (route === 'bind-thrantax' || !route && ritualArea(position, 8))) {
        const bound = await bindThrantax(ctx);
        current = 5;
        handoff(bound, 'bind-thrantax', current, { symbol: ritualSymbol, words: bindingWords.source });
    }
    const exchangedInside = position && insideJeweller(position, 0) && ritualCount(position, excalibur.id) > 0;
    const readAltar = current === 4 && (route === 'read-altar' || activeAltar ||
        !route && (nearBindingAltar(position, 5) || exchangedInside));
    const requestBeforeBread = route === 'give-bread' && nearLadyLake(position, 12);
    let giveBread = current === 4 && (route === 'give-bread' && !requestBeforeBread || activeBread || !route &&
        nearJewellerDoor(position, 5) && !insideJeweller(position));
    let lightCandle = current === 4 && (route === 'light-candle' || !route && nearCandleShop(position, 8) &&
        (candleTradeCount(position, unlitBlackCandleId) > 0 || candleTradeCount(position, litBlackCandleId) > 0));
    let exchangeWax = current === 4 && (route === 'trade-wax' || !route && !lightCandle && !giveBread &&
        candleTradeCount(position, waxBucketId) > 0 && !nearMerlinsBeehives(position));
    if (current === 4 && !exchangeWax && !lightCandle && !giveBread && !readAltar) {
        if (route === 'request-excalibur' || requestBeforeBread ||
            (route === 'climb-jeweller' || !route) && nearLadyLake(position, 12)) {
            await requestExcaliburStage(ctx);
            giveBread = !route || requestBeforeBread;
        }
        if (route === 'climb-jeweller' || !route && insideJeweller(position)) {
            const upstairs = await climbJeweller(ctx);
            handoff(upstairs, 'climb-jeweller', current, { ladderId: jewellerTransitions.up.id, npcId: ladyId });
            giveBread = true;
        }
        const alternateRoute = route !== 'leave-keep-door';
        let collectBones = route === 'collect-bat-bones' || !route &&
            (nearMerlinsBatGround(position) || nearCandleShop(position, 12));
        let returning = route === 'land-catherby' || alternateRoute &&
            route !== 'request-candle' && (atTile(position, catherbyLanding) || activeCrate && atTile(position, keepLanding));
        if (!returning && (route === 'board-return' || alternateRoute && (onKeepPier(position) || insideCrate(position)))) {
            const boarded = await boardReturn(ctx);
            handoff(boarded, 'board-return', current, { crateId: returnCrateId, option: 2 });
            returning = true;
        }
        if (returning) {
            const landed = await landCatherby(ctx);
            handoff(landed, 'land-catherby', current);
            collectBones = true;
        } else if (inKeep(position) || outsideKeepDoor(position)) {
            const outside = await leaveKeepDoor(ctx);
            handoff(outside, 'leave-keep-door', current);
            collectBones = true;
        }
        if (collectBones) {
            const stocks = await collectMerlinsBatBones(ctx);
            handoff(stocks, 'collect-bat-bones', current, { itemId: 530 });
        }
        const requestingCandle = collectBones || route === 'request-candle' ||
            alternateRoute && nearCandleShop(position, 8);
        if (requestingCandle || route === 'collect-wax' || !route && nearMerlinsBeehives(position)) {
            lightCandle = !!await findMerlinCandle(ctx, retainRitualSupplies);
        }
        if (!lightCandle && requestingCandle && route !== 'collect-wax') {
            const requested = await requestBlackCandle(ctx);
            handoff(requested, 'request-candle', current, { npcId: candleMakerId, waxRequest: true });
        }
        if (!lightCandle && (route === 'collect-wax' || requestingCandle || !route && nearMerlinsBeehives(position))) {
            const collected = await collectMerlinsWax(ctx);
            handoff(collected, 'collect-wax', current, { hiveId: 68, itemId: 30 });
            exchangeWax = true;
        }
    }
    if (exchangeWax) {
        const exchanged = route === 'trade-wax' || !route && candleTradeCount(position, waxBucketId)
            ? await recoverBlackCandle(ctx) : await tradeMerlinsWax(ctx);
        if (candleTradeCount(exchanged, unlitBlackCandleId)) {
            handoff(exchanged, 'trade-wax', current, { npcId: candleMakerId, itemId: unlitBlackCandleId });
        }
    }
    if (lightCandle || exchangeWax) {
        const lit = await lightMerlinsCandle(ctx);
        handoff(lit, 'light-candle', current, { sourceItemId: merlinsTinderboxId, itemId: litBlackCandleId });
        if (!route) {
            await requestExcaliburStage(ctx);
            giveBread = true;
        }
    }
    if (giveBread) {
        const sword = await giveBreadForExcalibur(ctx);
        handoff(sword, 'give-bread', current, { itemId: excalibur.id, paymentItemId: breadForSword.id });
    }
    if (readAltar || giveBread && (!route || route === 'give-bread')) {
        const words = await readBindingWords(ctx);
        handoff(words, 'read-altar', current, { altarId: bindingAltarId, words: bindingWords.source });
    }
    if (current === 4 && (!route || route === 'read-altar')) {
        const bound = await bindThrantax(ctx);
        current = 5;
        handoff(bound, 'bind-thrantax', current, { symbol: ritualSymbol, words: bindingWords.source });
    }
    if (current === 5 || current === 6 && (activeRelease || route !== 'claim-reward' && inCrystalRoom(sdk.getState()!))) {
        await freeMerlin(ctx, current);
        current = 6;
    }
    if (current !== 6) throw new Error("Could not reach the King Arthur reward stage.");
    await claimRoyalReward(ctx);
}

async function waitForMerlinLife(ctx: QuestContext, previousLife?: number) {
    const { sdk } = ctx;
    let state = sdk.getState();
    let firstAlive: BotWorldState | undefined;
    let lastCloseTick = -Infinity;
    for (;;) {
        if (state?.inGame && state.player && !state.player.isDead && state.player.lifeId !== previousLife) {
            if (previousLife === undefined || firstAlive?.player?.lifeId === state.player.lifeId && state.tick > firstAlive.tick) {
                return state;
            }
            if (firstAlive?.player?.lifeId !== state.player.lifeId) firstAlive = state;
        } else {
            firstAlive = undefined;
            // A request already in flight can open a panel after damage closes it.
            // The engine waits for the panel to close before running its death queue.
            if (state?.inGame && state.player?.isDead && (state.modalOpen || state.dialog.isOpen) && state.tick >= lastCloseTick + 2) {
                lastCloseTick = state.tick;
                const closed = await sdk.sendCloseModal();
                auditEvent('check', 'merlins-crystal-respawn-close-modal', {
                    success: closed.success, message: closed.message, state: auditState(state),
                });
            }
        }

        const tick = state?.tick;
        state = await executionWait<BotWorldState>(resolve => {
            const observe = (next: BotWorldState) => { if (next.tick !== tick) resolve(next); };
            const stop = sdk.onStateUpdate(observe);
            const latest = sdk.getState();
            if (latest) observe(latest);
            return stop;
        });
    }
}

function lostMerlinItems(before: BotWorldState, after: BotWorldState) {
    const remaining = new Map<number, number>();
    for (const item of [...after.inventory, ...after.equipment]) {
        remaining.set(item.id, (remaining.get(item.id) ?? 0) + (item.count ?? 1));
    }
    return [...before.inventory, ...before.equipment].flatMap(item => {
        const available = remaining.get(item.id) ?? 0;
        const count = item.count ?? 1;
        remaining.set(item.id, Math.max(0, available - count));
        return count > available ? [{ id: item.id, name: item.name, count: count - available }] : [];
    });
}

export const runFleetTask = defineFleetTask(async ctx => {
    const { sdk } = ctx;
    await sdk.waitForReady();
    const parent = executionContext.getStore();
    const route = taskEnv().RS_MERLINS_BENCH_ROUTE;
    let lostLife: BotWorldState | undefined;
    for (;;) {
        let lastAlive = await waitForMerlinLife(ctx, lostLife?.player?.lifeId);
        const lifeId = lastAlive.player!.lifeId;
        const recovering = !!lostLife;
        if (lostLife) {
            auditEvent('check', 'merlins-crystal-respawned', {
                previousLifeId: lostLife.player?.lifeId, lifeId, lostItems: lostMerlinItems(lostLife, lastAlive),
                state: auditState(lastAlive),
            });
        }
        const attempt = new AbortController();
        const cancel = () => attempt.abort(parent?.signal.reason);
        const interrupted = new Error('Merlin’s Crystal action interrupted by player death.');
        const stop = sdk.onStateUpdate(state => {
            if (attempt.signal.aborted || !state.inGame || !state.player) return;
            if (state.player.isDead || state.player.lifeId !== lifeId) {
                lostLife = lastAlive;
                auditEvent('setback', 'merlins-crystal-death-observed', {
                    lifeId, observedLifeId: state.player.lifeId, isDead: state.player.isDead,
                    lastDeathTick: state.player.lastDeathTick, before: auditState(lastAlive), state: auditState(state),
                });
                attempt.abort(interrupted);
            } else {
                lastAlive = state;
            }
        });
        parent?.signal.addEventListener('abort', cancel, { once: true });
        try {
            throwIfExecutionAborted();
            await executionContext.run({ ...parent, signal: attempt.signal }, async () => {
                await runMerlinsCrystal(ctx, recovering ? undefined : route);
                throwIfExecutionAborted();
            });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt.signal.reason !== interrupted) throw error;
            questPhase('merlins-crystal-wait-for-respawn', 'Waiting to respawn before resuming Merlin’s Crystal');
        } finally {
            stop();
            parent?.signal.removeEventListener('abort', cancel);
        }
    }
}, { printState: false }, run => {
    auditEvent('failure', 'merlins-crystal-controller', {
        message: run.error?.message, state: run.finalState && auditState(run.finalState),
    });
});

if (import.meta.main) await runFleetTask();
