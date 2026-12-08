import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { runScript } from '../../../sdk/runner';
import type { BotWorldState } from '../../../sdk/types';
import { merlinsLoadoutReady, prepareMerlinsCrystal } from './merlins-crystal-supplies';
import { questFood } from './quest-combat';
import { continueDialog, journalText, questPhase, readQuest, talk, travel, walk, waitForQuestJournal, type QuestContext } from './shared';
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
const mordredRoom = [2769, 3403] as const;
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
    let current = await stage(ctx);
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
    if (current === 3) {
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
    throw new Error("Merlin's Crystal is implemented through reaching Sir Mordred's room.");
}, { printState: false, timeout: 20 * 60_000 });

if (!run.success) {
    auditEvent('error', 'merlins-crystal-controller', { message: run.error?.message });
    process.exitCode = 1;
}
