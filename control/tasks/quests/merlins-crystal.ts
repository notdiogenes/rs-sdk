import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { runScript } from '../../../sdk/runner';
import type { BotWorldState } from '../../../sdk/types';
import { merlinsLoadoutReady, prepareMerlinsCrystal } from './merlins-crystal-supplies';
import { continueDialog, journalText, questPhase, readQuest, talk, travel, waitForQuestJournal, type QuestContext } from './shared';
import { toolkitLoc } from './toolkit-quest';

const journal = 7368;
const title = /^Merlin's Crystal$/i;
const enterCrate = /^yes\.?$/i;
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

function insideCrate(state: BotWorldState | null | undefined) {
    const player = state?.player;
    return player?.worldX === 2778 && player.worldZ === 9839 && player.level === 0;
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
            if (!sdk.getDialog()?.isOpen) {
                await travel(ctx, 2801, 3442, 3);
                const crate = await toolkitLoc(ctx, 2801, 3442, [63]);
                await bot.interactLoc(crate, 2);
            }
            await continueDialog(ctx, [], 8, enterCrate);
            const choice = sdk.getDialog()?.options.find(option => enterCrate.test(option.text));
            if (choice) {
                const selected = await sdk.clickDialogByText(enterCrate);
                if (!selected.success && selected.reason !== 'stale_dialog' && selected.reason !== 'no_dialog') {
                    throw new Error(selected.message);
                }
            }
            const observed = await sdk.waitForCondition(insideCrate, 5_000, { expectedTimeout: true }).catch(() => null);
            if (observed) return observed;
        } catch (error) {
            if (insideCrate(sdk.getState())) return sdk.getState()!;
            if (attempt === 2) throw error;
            auditEvent('setback', 'merlins-crystal-crate-retry', { attempt: attempt + 1, message: String(error) });
            continue;
        }
        auditEvent('setback', 'merlins-crystal-crate-not-boarded', { attempt: attempt + 1, crateId: 63 });
    }
    throw new Error("The Catherby crate did not move the player into its interior.");
}

const run = await runScript(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    if (insideCrate(sdk.getState())) {
        throw new Error("The player is inside a crate. The next quest handoff is still in development.");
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
        if (!merlinsLoadoutReady(ctx)) await prepareMerlinsCrystal(ctx);
        const state = await boardOutbound(ctx);
        handoff(state, 'board-outbound', current, { crateId: 63, option: 2 });
    }
    throw new Error("Merlin's Crystal is implemented through boarding the outbound crate.");
}, { printState: false, timeout: 20 * 60_000 });

if (!run.success) {
    auditEvent('error', 'merlins-crystal-controller', { message: run.error?.message });
    process.exitCode = 1;
}
