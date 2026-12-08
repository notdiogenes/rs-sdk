import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { runScript } from '../../../sdk/runner';
import type { BotWorldState } from '../../../sdk/types';
import { merlinsLoadoutReady, prepareMerlinsCrystal } from './merlins-crystal-supplies';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood } from './quest-combat';
import { changeFloor, continueDialog, journalText, questPhase, readQuest, talk, travel, walk, waitForQuestJournal, type QuestContext } from './shared';
import { toolkitLoc } from './toolkit-quest';

const journal = 7368;
const title = /^Merlin's Crystal$/i;
const yes = /^yes\.?$/i;
const crateInterior = [2778, 9839] as const;
const catherbyLanding = [2802, 3441] as const;
const keepLanding = [2778, 3401] as const;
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
const mordredId = 247;
const morganId = 248;
const mordredFight = { name: 'Sir Mordred', hitpoints: 38, incomingHit: 4, minimumFood: 1, meleeLevel: 1 };
const mordredMeals = new RegExp(`(?!bread$)${questFood.source}`, questFood.flags);
const askMorgan = /^tell me how to untrap Merlin and I might\.?$/i;
const finishMorgan = /^ok i will go do all that\.?$/i;
const mordredLoadoutBlock = 'merlins-crystal-combat-loadout';
const journalTextByStage = [
    [6, /now that Merlin is freed/i],
    [5, /using Excalibur on the crystal/i],
    [4, /I need to summon the spirit Thrantax at a magic symbol/i],
    [3, /enter with a delivery by sea/i],
    [2, /impenetrable fortress south of here/i],
    [1, /ask the other Knights/i],
] as const;
const castleDialogues = [
    { step: 'start', label: 'Accepting the quest from King Arthur', x: 2764, z: 3515, plane: 0, npc: /^King Arthur$/i,
        choices: [/want to become a Knight of the Round Table/i] },
    { step: 'gawain', label: 'Asking Sir Gawain who trapped Merlin', x: 2763, z: 3506, plane: 0, npc: /^Sir Gawain$/i,
        choices: [/know how Merlin got trapped/i, /thank you for the information/i] },
    { step: 'lancelot', label: 'Asking Sir Lancelot about the Keep', x: 2759, z: 3515, plane: 1, npc: /^Sir Lancelot$/i,
        choices: [/how to get into Morgan Le Faye's stronghold/i] },
] as const;

async function stage(ctx: QuestContext) {
    const status = readQuest(ctx, journal);
    if (status === 'not-started') return 0;
    if (status === 'complete') return 7;
    const text = await journalText(ctx, journal, title);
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
function boardingNarration(state: BotWorldState | null | undefined) {
    const dialog = state?.dialog;
    if (!dialog?.isOpen) return false;
    const text = [dialog.text, ...dialog.allComponents?.map(component => component.text) ?? []].join(' ');
    return /you climb inside the crate and wait/i.test(text);
}

function handoff(state: BotWorldState, step: string, journalStage: number, evidence: object = {}) {
    auditEvent('check', 'merlins-crystal-handoff', {
        step, journalStage, tick: state.tick, evidence: { ...evidence, state: auditState(state) },
    });
}

async function castleDialogue(ctx: QuestContext, from: number) {
    const { sdk } = ctx;
    const visit = castleDialogues[from];
    questPhase(`merlins-crystal-${visit.step}`, visit.label);
    for (let attempt = 0; attempt < 3; attempt++) {
        await sdk.waitForReady();
        try {
            await travel(ctx, visit.x, visit.z, 3, visit.plane);
            await sdk.waitForCondition(state => state.nearbyNpcs.some(npc => visit.npc.test(npc.name)), 10_000);
            await talk(ctx, visit.npc, [...visit.choices]);
        } catch (error) {
            const reached = await stage(ctx);
            if (reached > from) return reached;
            if (attempt === 2) throw error;
            auditEvent('setback', 'merlins-crystal-dialogue-retry', { step: visit.step, attempt: attempt + 1, message: String(error) });
            continue;
        }
        const reached = await stage(ctx);
        if (reached > from) return reached;
    }
    throw new Error(`The journal did not advance after ${visit.label.toLowerCase()}.`);
}

async function boardOutbound(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    questPhase('merlins-crystal-board-outbound', "Boarding the crate in Catherby");
    for (let attempt = 0; attempt < 3; attempt++) {
        await sdk.waitForReady();
        if (insideCrate(sdk.getState())) return sdk.getState()!;
        try {
            if (!boardingNarration(sdk.getState())) {
                if (!sdk.getDialog()?.isOpen) {
                    await travel(ctx, 2801, 3442, 3);
                    const crate = await toolkitLoc(ctx, 2801, 3442, [63]);
                    await bot.interactLoc(crate, 2);
                }
                await continueDialog(ctx, [], 8, yes);
                if (sdk.getDialog()?.options.some(option => yes.test(option.text))) {
                    const selected = await sdk.clickDialogByText(yes);
                    if (!selected.success && selected.reason !== 'stale_dialog' && selected.reason !== 'no_dialog') {
                        throw new Error(selected.message);
                    }
                }
            }
            const ready = await sdk.waitForCondition(state => insideCrate(state) || boardingNarration(state), 5_000,
                { expectedTimeout: true });
            if (insideCrate(ready)) return ready;
            const continued = await sdk.clickDialogByText(/^click here to continue$/i);
            if (!continued.success && continued.reason !== 'stale_dialog' && continued.reason !== 'no_dialog') {
                throw new Error(continued.message);
            }
            const observed = await sdk.waitForCondition(insideCrate, 5_000, { expectedTimeout: true }).catch(() => null);
            if (observed) return observed;
        } catch (error) {
            throwIfExecutionAborted();
            if (insideCrate(sdk.getState())) return sdk.getState()!;
            if (attempt === 2) throw error;
            auditEvent('setback', 'merlins-crystal-crate-retry', { attempt: attempt + 1, message: String(error) });
            continue;
        }
        auditEvent('setback', 'merlins-crystal-crate-not-boarded', { attempt: attempt + 1, crateId: 63 });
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
            const staircase = await toolkitLoc(ctx, ...stairs.tile, [1722]);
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

async function reachMordred(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-reach-mordred', "Reaching Sir Mordred's room");
    let state = sdk.getState()!;
    for (const stairs of keepStairs) {
        if (state.player?.level !== stairs.plane) continue;
        await healBeforeKeepWalk(ctx);
        state = await climbKeepStairs(ctx, stairs);
        auditEvent('milestone', 'merlins-crystal-keep-stairs-climbed', {
            stairs: stairs.tile, fromPlane: stairs.plane, state: auditState(state),
        });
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
    await walk(ctx, ...stepBack, 0);
    const released = await sdk.waitForCondition(state =>
        !state.nearbyNpcs.some(npc => npc.index === facing.index && npc.id === mordredId && npc.targetIndex !== -1),
    6_000);
    auditEvent('milestone', 'merlins-crystal-mordred-released', {
        npc: { index: facing.index, x: facing.x, z: facing.z }, steppedTo: stepBack, state: auditState(released),
    });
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
                    won: offerOpen, retreat, meals: mordredMeals, maxAttempts: 350,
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

async function leaveKeepDoor(ctx: QuestContext) {
    const { sdk } = ctx;
    questPhase('merlins-crystal-leave-keep-door', "Leaving the Keep by its west door");
    let state = sdk.getState()!;
    if (outsideKeepDoor(state)) return state;
    for (const stairs of keepDescent) {
        if (state.player?.level !== stairs.plane) continue;
        state = await crossKeepExit(ctx, [stairs]);
        auditEvent('milestone', 'merlins-crystal-keep-stairs-descended', {
            fromPlane: stairs.plane, id: stairs.id, state: auditState(state),
        });
    }
    return crossKeepExit(ctx, keepDoor);
}

const run = await runScript(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    const activeCrate = insideCrate(sdk.getState()) && sdk.getDialog()?.isOpen;
    if (activeCrate) {
        questPhase('merlins-crystal-land-keep', "Resuming the crate scene");
        await leaveCrate(ctx);
    }
    await bot.closeInterface();
    const beforeJournal = sdk.getState();
    const activeMorgan = inKeep(beforeJournal) && beforeJournal?.player?.level === 2 && morganDialogue(beforeJournal);
    let current = activeMorgan ? 3 : await stage(ctx);
    if (current === 7) return;
    if (current === 0) {
        await prepareMerlinsCrystal(ctx);
        handoff(sdk.getState()!, 'prepare', current, { loadout: true });
    }
    while (current < castleDialogues.length) {
        const step = castleDialogues[current].step;
        current = await castleDialogue(ctx, current);
        handoff(sdk.getState()!, step, current, { journal });
    }
    if (current === 3 && !activeMorgan) {
        if (!activeCrate && !insideCrate(sdk.getState()) && !inKeep(sdk.getState())) {
            if (!merlinsLoadoutReady(ctx)) await prepareMerlinsCrystal(ctx);
            const boarded = await boardOutbound(ctx);
            handoff(boarded, 'board-outbound', current, { crateId: 63, option: 2 });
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
    if (current === 4 && (inKeep(sdk.getState()) || outsideKeepDoor(sdk.getState()))) {
        const outside = await leaveKeepDoor(ctx);
        handoff(outside, 'leave-keep-door', current);
    }
    throw new Error("Merlin's Crystal is implemented through the Keep door exit.");
}, { printState: false, timeout: 20 * 60_000 });

if (!run.success) {
    auditEvent('error', 'merlins-crystal-controller', { message: run.error?.message });
    process.exitCode = 1;
}
