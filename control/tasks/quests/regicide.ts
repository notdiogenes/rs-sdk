import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { questSkill, withQuestProtection } from './quest-combat';
import {
    act, campGate, catapult, enterIsafdar, enterThroughArandar, feedbackAfter, forestWalk, inForestPit, itemCount,
    inIsafdar, inUndergroundPass, leaveIsafdar, lordCamp, phase, trackerCamp, useLoc,
} from './regicide-route';
import {
    assembleBarrel, collectForestMaterials, distilTar, hasDistillate, hasLime, hasSulphur, items,
    packRegicideJourney, pickupRegicideItem, prepareCrafting, prepareJourney, prepareLime, weaveCloth,
} from './regicide-supplies';
import { changeFloor, continueDialog, journalText, prepareQuestStep, readQuest, travel, waitForQuestJournal, walk, type QuestContext } from './shared';
import { runToolkitQuest, toolkitFight } from './toolkit-quest';
import { at, exactWalk, food, held, makeRoom, position, recoverHealth, requireEffect, travelOutOfWestArdougne, waitForEffect, worn } from './underground-pass-route';
import { equip, meleeWeapon } from './underground-pass-supplies';

export const journal = 8576;
const undergroundPassJournal = 9927;
const title = /^Regicide$/i;
const enum Stage {
    WaitingForCourier, Summoned, Commissioned, MetScouts, MetLord, MetTracker, ShowedPendant, FoundTracks,
    FollowTracks, DefeatedGuard, EnteredCamp, ReceivedBook, LaunchedBarrel, ReceivedLetter, MetArianwyn, Complete,
}

// Completed entries remain in the journal. The latest entry decides which handoff is next.
const journalStages: readonly [RegExp, Stage][] = [
    [/QUEST COMPLETE!/i, Stage.Complete],
    [/I met an elf who showed me the truth/i, Stage.MetArianwyn],
    [/to carry to King Lathas.*pass over the mountains/i, Stage.ReceivedLetter],
    [/catapult provided a great way/i, Stage.LaunchedBarrel],
    [/The book talks of things that go bang/i, Stage.ReceivedBook],
    [/I have found the camp of King Tyras/i, Stage.EnteredCamp],
    [/pushing my way through the undergrowth I encountered/i, Stage.DefeatedGuard],
    [/I asked the tracker about the tracks/i, Stage.FollowTracks],
    [/I have found some tracks leading off/i, Stage.FoundTracks],
    [/After proving that I was not a bandit/i, Stage.ShowedPendant],
    [/The tracker didn.t trust me|pendant as proof that I am not the intruder/i, Stage.MetTracker],
    [/Lord Iorwerth has offered the help/i, Stage.MetLord],
    [/I have met a elvish scout party/i, Stage.MetScouts],
    [/King Lathas has asked me to re-enter/i, Stage.Commissioned],
    [/A courier has given me a message/i, Stage.Summoned],
    [/will send word when I can start|I can start this quest by speaking/i, Stage.WaitingForCourier],
];

export function stageFromJournal(text: string): Stage {
    const entry = journalStages.find(([pattern]) => pattern.test(text));
    requireEffect(entry, `Could not identify the Regicide journal stage: ${text.slice(-240)}`);
    return entry[1];
}

async function stage(ctx: QuestContext) {
    const colour = readQuest(ctx, journal);
    if (colour === 'complete') return Stage.Complete;
    if (colour === 'not-started') return Stage.WaitingForCourier;
    return stageFromJournal(await journalText(ctx, journal, title));
}

async function confirm(ctx: QuestContext, expected: Stage) {
    await ctx.sdk.waitForTicks(2);
    let observed = await stage(ctx);
    // A crossing can move the player before its RuneScript updates the journal.
    for (let retry = 0; observed < expected && retry < 2; retry++) {
        auditEvent('setback', 'regicide-journal-lag', { expected, observed, tick: ctx.sdk.getState()?.tick });
        await ctx.sdk.waitForTicks(4);
        observed = await stage(ctx);
    }
    auditEvent('check', 'regicide-journal-handoff', { expected, observed, tick: ctx.sdk.getState()?.tick });
    requireEffect(observed >= expected, `Expected Regicide journal stage ${expected}, observed ${observed}.`);
    return observed;
}

async function talkTo(ctx: QuestContext, npcId: number, choices: RegExp[] = []) {
    for (let attempt = 0; !ctx.sdk.getDialog()?.isOpen; attempt++) {
        const world = await ctx.sdk.waitForCondition(s => s.nearbyNpcs.some(npc => npc.id === npcId && npc.reachable !== false), 12_000);
        const npc = world.nearbyNpcs.filter(entry => entry.id === npcId && entry.reachable !== false)
            .sort((a, b) => a.distance - b.distance)[0]!;
        if (await act(ctx, 'talk-to-npc', { npcId, index: npc.index }, () => ctx.sdk.sendInteractNpc(npc.index),
            () => ctx.sdk.getDialog()?.isOpen === true, { timeout: 10_000 })) break;
        requireEffect(attempt === 0, `NPC ${npcId} did not open dialogue.`);
        await ctx.sdk.waitForTicks(2);
    }
    await continueDialog(ctx, choices, 40);
}

async function lathas(ctx: QuestContext) {
    const p = position(ctx);
    const inCastle = p.level === 1 && Math.abs(p.worldX - 2578) <= 9 && Math.abs(p.worldZ - 3293) <= 7;
    if (!inCastle) {
        await travelOutOfWestArdougne(ctx, 2570, 3295, 2);
        await changeFloor(ctx, 'up', 2571, 3295, 4);
    }
    await walk(ctx, 2578, 3293, 3);
    await talkTo(ctx, 364);
}

async function waitForCourier(ctx: QuestContext) {
    phase(ctx, 'courier', 'Waiting for King Lathas’s courier');
    await packRegicideJourney(ctx, 1);
    const life = position(ctx).lifeId;
    while (readQuest(ctx, journal) === 'not-started') {
        requireEffect(position(ctx).lifeId === life, 'The player died while waiting for the Regicide courier.');
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
        else await ctx.sdk.waitForTicks(5);
    }
    if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
    requireEffect(await waitForEffect(ctx, () => !!held(ctx, items.summons)),
        'The courier updated the journal, but the King’s message was not observed in the backpack.');
}

async function confirmAfterDialogue(ctx: QuestContext, expected: Stage.Summoned | Stage.Commissioned) {
    try {
        return await confirm(ctx, expected);
    } catch (error) {
        throwIfExecutionAborted();
        if (readQuest(ctx, journal) !== 'in-progress' || (expected === Stage.Summoned && !held(ctx, items.summons))) {
            throw error;
        }
        auditEvent('setback', expected === Stage.Summoned ? 'regicide-courier-journal-retry' : 'regicide-commission-journal-retry', {
            tick: ctx.sdk.getState()?.tick, reason: error instanceof Error ? error.message : String(error),
        });
        return confirm(ctx, expected);
    }
}

async function reachForest(ctx: QuestContext, current: Stage) {
    if (inIsafdar(ctx) || inForestPit(ctx)) return;
    if (current >= Stage.ReceivedLetter && !inUndergroundPass(ctx)) {
        await enterThroughArandar(ctx);
        return;
    }
    phase(ctx, 'voyage', 'Crossing the Underground Pass to Isafdar');
    if (!inUndergroundPass(ctx)) {
        if (position(ctx).level === 1 && Math.abs(position(ctx).worldX - 2578) <= 9 &&
                Math.abs(position(ctx).worldZ - 3293) <= 7) await changeFloor(ctx, 'down', 2571, 3295, 5);
        await prepareJourney(ctx, current <= Stage.ReceivedBook);
    }
    await enterIsafdar(ctx);
}

async function meetScouts(ctx: QuestContext) {
    await reachForest(ctx, Stage.Commissioned);
    phase(ctx, 'scouts', 'Waiting for the elven scouts');
    for (let approach = 0; approach < 3; approach++) {
        for (let ticks = 0; ticks < 100; ticks += 3) {
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
            await ctx.sdk.waitForTicks(3);
            if (ctx.sdk.getState()?.recentDialogs.some(entry => entry.text.join(' ').includes('north west of the forest'))) {
                return confirm(ctx, Stage.MetScouts);
            }
        }
        const current = await stage(ctx);
        if (current >= Stage.MetScouts) return current;
        if (approach === 2) break;
        // Both map squares schedule Idris on entry. Alternate between their clearings.
        const clearing = position(ctx).worldX < 2304 ? [2312, 3216] as const : [2302, 3211] as const;
        phase(ctx, 'scouts-retry', 'Moving to restart the scout scene', { clearing });
        await forestWalk(ctx, clearing, false);
    }
    throw new Error('The elven scout scene did not advance the journal.');
}

async function speakToLord(ctx: QuestContext, current: Stage) {
    await reachForest(ctx, current);
    await forestWalk(ctx, lordCamp, current >= Stage.FollowTracks);
    if (current !== Stage.MetScouts) await makeRoom(ctx, 1);
    await talkTo(ctx, 1182);
}

async function speakToTracker(ctx: QuestContext, current: Stage) {
    await reachForest(ctx, current);
    await forestWalk(ctx, trackerCamp, current >= Stage.FollowTracks);
    await talkTo(ctx, 1199);
}

async function findFootprints(ctx: QuestContext) {
    await reachForest(ctx, Stage.ShowedPendant);
    await forestWalk(ctx, [2241, 3150], false);
    const message = feedbackAfter(ctx);
    requireEffect(await useLoc(ctx, 'search-footprints', [2241, 3150, 3941],
        () => message(/foot prints but they lead into impassable woodland/i)), 'The footprints did not update the quest.');
    return confirm(ctx, Stage.FoundTracks);
}

async function enterTyrasCamp(ctx: QuestContext, current: Stage) {
    await reachForest(ctx, current);
    const beforeGate = () => at(ctx, campGate, 0);
    const insideGate = () => at(ctx, [2188, 3168], 0);
    if (!insideGate()) await forestWalk(ctx, campGate, true);
    const gate = [2187, 3169, 3998] as const;
    if (current === Stage.FollowTracks) {
        const weapon = meleeWeapon(ctx);
        requireEffect(weapon, 'Regicide needs a usable melee weapon for the Tyras Guard.');
        await equip(ctx, weapon.id);
        const maxHp = position(ctx).maxHp;
        const retreatAt = Math.min(34, maxHp - 8);
        requireEffect(ctx.sdk.findInventoryItem(food), 'Regicide needs food before challenging the Tyras Guard.');
        await recoverHealth(ctx, Math.min(maxHp, retreatAt + 15), { waitForRegeneration: true });
        while (current === Stage.FollowTracks) {
            const findGuard = () => ctx.sdk.getNearbyNpcs().find(npc => npc.id === 1203 && npc.hp !== 0 && npc.reachable !== false);
            if (!findGuard()) {
                requireEffect(await useLoc(ctx, 'challenge-tyras-guard', gate, () => !!findGuard(), { dialogs: [] }),
                    'The camp entrance did not summon a Tyras Guard.');
            }
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
            const guard = findGuard();
            if (guard) await withQuestProtection(ctx, ['protect_from_melee'], () => toolkitFight(ctx, guard, undefined, {
                meals: food, persistent: true,
                survival: { healAt: Math.min(maxHp - 3, retreatAt + 15), retreatAt, retreat: async () => {
                    phase(ctx, 'guard-retreat', 'Leaving the Tyras Guard to recover');
                    await exactWalk(ctx, [2202, 3181]);
                } },
            }));
            await ctx.sdk.waitForTicks(3);
            current = await stage(ctx);
            if (current === Stage.FollowTracks) {
                phase(ctx, 'tyras-guard-retry', 'Waiting to re-engage the Tyras Guard');
                if (!beforeGate()) await exactWalk(ctx, campGate);
                await ctx.sdk.waitForTicks(8);
            }
        }
    }
    if (current === Stage.DefeatedGuard) {
        requireEffect(await useLoc(ctx, 'enter-tyras-camp', gate, insideGate), 'The dense woodland did not lead into Tyras’s camp.');
    }
    return confirm(ctx, Stage.EnteredCamp);
}

async function cookRabbit(ctx: QuestContext) {
    const cooked = () => !!held(ctx, items.rabbit);
    while (!cooked()) {
        if (!held(ctx, items.rawRabbit)) {
            phase(ctx, 'rabbit', 'Collecting a rabbit for the catapult guard');
            await forestWalk(ctx, [2243, 3160], true);
            const weapon = meleeWeapon(ctx);
            requireEffect(weapon, 'A melee weapon is needed to catch a rabbit for the catapult guard.');
            await equip(ctx, weapon.id);
            await makeRoom(ctx, 1);
            while (!held(ctx, items.rawRabbit)) {
                if (await pickupRegicideItem(ctx, items.rawRabbit, 2243, 3160, 7)) break;
                const rabbit = ctx.sdk.getNearbyNpcs().find(npc => npc.id === 1192 && npc.hp !== 0 && npc.reachable !== false);
                if (rabbit) await toolkitFight(ctx, rabbit);
                else await ctx.sdk.waitForTicks(5);
            }
        }
        await forestWalk(ctx, [2195, 3254], true);
        requireEffect(await useLoc(ctx, 'cook-rabbit', [2194, 3254, 2732], () => !held(ctx, items.rawRabbit),
            { item: items.rawRabbit, dialogs: [/cook 1/i] }), 'The elf camp fire did not cook the rabbit.');
    }
}

async function prepareBarrel(ctx: QuestContext) {
    if (held(ctx, items.fusedBarrel)) return;
    const needsTar = !hasDistillate(ctx) && !held(ctx, items.tar);
    const needsSulphur = !hasSulphur(ctx) && !held(ctx, items.sulphur);
    const atLoom = !held(ctx, items.cloth) && (inIsafdar(ctx) || inForestPit(ctx));
    if (needsTar || needsSulphur || atLoom) {
        phase(ctx, 'forest-supplies', 'Gathering Regicide supplies in Isafdar');
        await reachForest(ctx, Stage.ReceivedBook);
        if (!held(ctx, items.book)) {
            await speakToLord(ctx, Stage.ReceivedBook);
            requireEffect(held(ctx, items.book), 'Lord Iorwerth did not replace the quest book.');
        }
        await collectForestMaterials(ctx);
    }
    if (!hasDistillate(ctx) || !hasLime(ctx) || (!hasSulphur(ctx) && !held(ctx, items.pestle))) {
        phase(ctx, 'chemist', 'Preparing the quest items in Rimmington');
        await leaveIsafdar(ctx);
        await prepareCrafting(ctx);
        if (!hasDistillate(ctx)) {
            const text = await journalText(ctx, journal, title);
            if (!/The chemist read the book/i.test(text)) {
                requireEffect(held(ctx, items.book), 'Retrieve Lord Iorwerth’s book before visiting the chemist.');
                await travel(ctx, 2934, 3210, 1);
                await talkTo(ctx, 367, [/This all looks too tricky/i]);
                requireEffect(/The chemist read the book/i.test(await journalText(ctx, journal, title)),
                    'The journal did not record showing the book to the chemist.');
            }
            await distilTar(ctx);
        }
        await prepareLime(ctx);
    }
    if (!held(ctx, items.cloth)) {
        await reachForest(ctx, Stage.ReceivedBook);
        await weaveCloth(ctx);
    }
    await assembleBarrel(ctx);
}

const inCatapultScene = (ctx: QuestContext) => at(ctx, [2314, 4550], 0);
const catapultLanding = (ctx: QuestContext) => at(ctx, [2183, 3185], 0);

async function waitForCatapultLanding(ctx: QuestContext) {
    requireEffect(await waitForEffect(ctx, () => catapultLanding(ctx), 35_000),
        'The catapult scene did not return the player to Isafdar.');
    return confirm(ctx, Stage.LaunchedBarrel);
}

async function launchBarrel(ctx: QuestContext) {
    await prepareBarrel(ctx);
    await reachForest(ctx, Stage.ReceivedBook);
    phase(ctx, 'catapult', 'Completing the catapult handoff');
    const p = position(ctx);
    const nearbyGuard = ctx.sdk.getNearbyNpcs().some(npc => npc.id === 1205 && npc.reachable !== false);
    let fed = false;
    if (!held(ctx, items.rabbit) && nearbyGuard && Math.max(Math.abs(p.worldX - 2185), Math.abs(p.worldZ - 3182)) <= 7) {
        const tick = ctx.sdk.getState()!.tick;
        await talkTo(ctx, 1205);
        fed = ctx.sdk.getState()!.recentDialogs.some(entry => entry.tick >= tick && /give us a minute to finish it off/i.test(entry.text.join(' ')));
    }
    if (!fed) {
        await cookRabbit(ctx);
        await forestWalk(ctx, [2185, 3182], true);
        const rabbits = itemCount(ctx, items.rabbit);
        const world = await ctx.sdk.waitForCondition(s => s.nearbyNpcs.some(npc => npc.id === 1205 && npc.reachable !== false), 12_000);
        const guard = world.nearbyNpcs.find(npc => npc.id === 1205 && npc.reachable !== false)!;
        const rabbit = held(ctx, items.rabbit)!;
        const tick = world.tick;
        const accepted = () => itemCount(ctx, items.rabbit) < rabbits || ctx.sdk.getState()!.recentDialogs.some(entry =>
            entry.tick >= tick && /finish eating this rabbit/i.test(entry.text.join(' ')));
        requireEffect(await act(ctx, 'give-rabbit', { id: items.rabbit, npcId: guard.id, index: guard.index },
            () => ctx.sdk.sendUseItemOnNpc(rabbit.slot, guard.index), accepted, { dialogs: [], timeout: 12_000 }),
        'The catapult guard did not take or accept the rabbit.');
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
    }
    await forestWalk(ctx, [2185, 3182], true);
    const inScene = () => !held(ctx, items.fusedBarrel) && inCatapultScene(ctx);
    requireEffect(await useLoc(ctx, 'launch-quest-barrel', catapult, inScene, { item: items.fusedBarrel, timeout: 35_000 }),
        'The catapult did not start the quest scene. Check the journal before retrying.');
    return waitForCatapultLanding(ctx);
}

async function recoverLetter(ctx: QuestContext, current: Stage.ReceivedLetter | Stage.MetArianwyn) {
    if (!held(ctx, items.letter)) {
        if (!inIsafdar(ctx) && !inForestPit(ctx)) {
            await prepareQuestStep(ctx, { bank: [2615, 3332], withdraw: [{ id: items.letter, name: 'Message', count: 1 }] });
        }
        if (!held(ctx, items.letter)) await speakToLord(ctx, current);
        requireEffect(held(ctx, items.letter), 'The letter for King Lathas is still missing.');
    }
}

async function meetArianwyn(ctx: QuestContext) {
    await recoverLetter(ctx, Stage.ReceivedLetter);
    await leaveIsafdar(ctx);
    phase(ctx, 'arianwyn', 'Meeting Arianwyn outside Ardougne Castle');
    for (let attempt = 0; attempt < 3; attempt++) {
        await travel(ctx, 2584, 3302, 0).catch(error => {
            if (!ctx.sdk.getDialog()?.isOpen) throw error;
        });
        for (let page = 0; page < 25; page++) {
            if (ctx.sdk.getState()?.modalInterface === 4909) await ctx.sdk.sendCloseModal();
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
            if (ctx.sdk.getState()?.recentDialogs.some(entry => entry.text.join(' ').includes("We'll be in touch"))) {
                return confirm(ctx, Stage.MetArianwyn);
            }
            await ctx.sdk.waitForTicks(2);
        }
        const current = await stage(ctx);
        if (current >= Stage.MetArianwyn) return current;
        await travel(ctx, 2584, 3304, 0);
    }
    throw new Error('Arianwyn did not finish reading the letter.');
}

async function finish(ctx: QuestContext) {
    await recoverLetter(ctx, Stage.MetArianwyn);
    await leaveIsafdar(ctx);
    const points = ctx.sdk.getState()?.questPoints;
    requireEffect(points !== undefined, 'Quest points unavailable before the final Regicide handoff.');
    await lathas(ctx);
    requireEffect(await waitForEffect(ctx, () => readQuest(ctx, journal) === 'complete' &&
        (ctx.sdk.getState()?.questPoints ?? 0) >= points + 3, 15_000), 'Regicide completion or the three quest points were not received.');
    return Stage.Complete;
}

export async function closeRegicideBowMenu(ctx: QuestContext) {
    const dialog = ctx.sdk.getDialog();
    if (!dialog?.isOpen) return false;
    const labels = dialog.options.map(option => option.text.replace(/\\n/g, ' ').trim());
    if (labels.some(label => /^make x$/i.test(label)) &&
        labels.some(label => /(?:^| )short bow$/i.test(label)) && labels.some(label => /(?:^| )long bow$/i.test(label))) {
        const closed = await ctx.sdk.sendCloseModal();
        requireEffect(closed.success, closed.message);
        requireEffect(await waitForEffect(ctx, () => ctx.sdk.getDialog()?.isOpen !== true),
            'The leftover bow crafting menu did not close.');
        return true;
    }
    return false;
}

async function continueRegicideEntryDialog(ctx: QuestContext) {
    if (ctx.sdk.getDialog()?.isOpen && !await closeRegicideBowMenu(ctx)) await continueDialog(ctx, [], 40);
}

async function closeReward(ctx: QuestContext) {
    await ctx.sdk.waitForTicks(2);
    await ctx.bot.closeInterface();
    await continueRegicideEntryDialog(ctx);
    await ctx.bot.closeInterface();
    requireEffect(await waitForEffect(ctx, () => ctx.sdk.getState()?.modalOpen === false &&
        ctx.sdk.getDialog()?.isOpen !== true), 'Regicide still has a reward window or dialogue open.');
}

async function regicide(ctx: QuestContext) {
    phase(ctx, 'preflight', 'Checking Regicide requirements');
    await waitForQuestJournal(ctx, undergroundPassJournal, 'available', 12_000);
    requireEffect(readQuest(ctx, undergroundPassJournal) === 'complete', 'Regicide requires a completed Underground Pass journal.');
    requireEffect(questSkill(ctx, 'Agility') >= 56 && questSkill(ctx, 'Crafting') >= 10,
        'Regicide requires 56 Agility and 10 Crafting.');
    await continueRegicideEntryDialog(ctx);
    let current = inCatapultScene(ctx) ? await waitForCatapultLanding(ctx) : await stage(ctx);
    while (current < Stage.Complete) {
        switch (current) {
            case Stage.WaitingForCourier:
                await waitForCourier(ctx);
                current = await confirmAfterDialogue(ctx, Stage.Summoned);
                break;
            case Stage.Summoned:
                phase(ctx, 'commission', 'Receiving King Lathas’s commission');
                await lathas(ctx);
                current = await confirmAfterDialogue(ctx, Stage.Commissioned);
                break;
            case Stage.Commissioned:
                current = await meetScouts(ctx);
                break;
            case Stage.MetScouts:
                phase(ctx, 'iorwerth', 'Meeting Lord Iorwerth');
                await speakToLord(ctx, current);
                current = await confirm(ctx, Stage.MetLord);
                break;
            case Stage.MetLord:
            case Stage.MetTracker:
                phase(ctx, 'tracker-pendant', 'Showing Lord Iorwerth’s pendant to the tracker');
                if (current === Stage.MetLord) {
                    await speakToTracker(ctx, current);
                    current = await confirm(ctx, Stage.MetTracker);
                }
                if (current === Stage.MetTracker) {
                    const pendant = () => held(ctx, items.pendant) || worn(ctx, items.pendant);
                    if (!pendant()) await speakToLord(ctx, current);
                    requireEffect(pendant(), 'The crystal pendant is missing.');
                    await speakToTracker(ctx, current);
                    current = await confirm(ctx, Stage.ShowedPendant);
                }
                break;
            case Stage.ShowedPendant:
                phase(ctx, 'tracks', 'Searching Tyras’s old camp for footprints');
                current = await findFootprints(ctx);
                break;
            case Stage.FoundTracks:
                await speakToTracker(ctx, current);
                current = await confirm(ctx, Stage.FollowTracks);
                break;
            case Stage.FollowTracks:
            case Stage.DefeatedGuard:
                phase(ctx, 'tyras-camp', 'Finding the entrance to Tyras’s camp');
                current = await enterTyrasCamp(ctx, current);
                break;
            case Stage.EnteredCamp:
                phase(ctx, 'iorwerth-book', 'Reporting the camp to Lord Iorwerth');
                await speakToLord(ctx, current);
                current = await confirm(ctx, Stage.ReceivedBook);
                break;
            case Stage.ReceivedBook:
                current = await launchBarrel(ctx);
                break;
            case Stage.LaunchedBarrel:
                phase(ctx, 'iorwerth-letter', 'Collecting Lord Iorwerth’s letter');
                await speakToLord(ctx, current);
                requireEffect(held(ctx, items.letter), 'Lord Iorwerth’s letter was not received.');
                current = await confirm(ctx, Stage.ReceivedLetter);
                break;
            case Stage.ReceivedLetter:
                current = await meetArianwyn(ctx);
                break;
            case Stage.MetArianwyn:
                phase(ctx, 'reward', 'Delivering the letter to King Lathas');
                current = await finish(ctx);
                break;
        }
    }
}

export async function runRegicide(ctx: QuestContext) {
    for (let recoveries = 0; ; recoveries++) {
        try {
            await regicide(ctx);
            return;
        } catch (error) {
            throwIfExecutionAborted();
            const recoveryLimit = readQuest(ctx, journal) === 'not-started' ? 3 : 1;
            if (recoveries >= recoveryLimit || !(error instanceof Error) ||
                !/^waitForTicks\(\d+\) safety timeout - no state updates received$|: no fresh world state$/.test(error.message)) {
                throw error;
            }

            const { sdk } = ctx;
            const stalledTick = sdk.getState()?.tick;
            phase(ctx, 'state-recovery', 'Waiting for fresh game state before resuming Regicide', {
                stalledTick, error: error.message,
            });
            const fresh = await sdk.waitForCondition(s => s.inGame && !!s.player && s.tick !== stalledTick, 30_000);
            const advancing = await sdk.waitForTicks(1);
            auditEvent('check', 'regicide-state-recovered', { stalledTick, firstTick: fresh.tick, tick: advancing.tick });
            // Re-read the journal and inventory before dispatching another quest action.
        }
    }
}

if (import.meta.main) await runToolkitQuest('Regicide', journal, runRegicide, null, closeReward);
