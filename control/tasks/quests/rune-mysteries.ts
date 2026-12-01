import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { runScript } from '../../../sdk/runner';
import { continueDialog, journalText, prepareQuestStep, questLog, questPhase, readQuest, talk, talkAt, travel, waitForQuestJournal, type QuestContext } from './shared';
import { leaveWizardsTower } from './wizards-tower';

// Delivery sequence adapted from TestingPurposes/rs-stun-toolkit's q-rune-mysteries.ts.
const quest = 'Rune Mysteries';
const journal = 7335;
const dukeLanding = [3205, 3209] as const;
const sedridorApproach = [3104, 9572] as const;
const talisman = { name: 'Air talisman', id: 1438, count: 1 };
const researchPackage = { name: 'Research package', id: 290, count: 1 };
const notes = { name: 'Notes', id: 291, count: 1 };
const supplies = [talisman, researchPackage, notes];
const keep = /^(air talisman|research package|notes)$/i;
const duke = /^duke horacio$/i;
const aubury = /^aubury$/i;
const sedridor = /^sedridor$/i;
const sedridorChoices = [/^i.m looking for the head wizard\.$/i, /^ok, here you are\.$/i, /^yes, certainly\.$/i];

enum Stage { Start, Talisman, Sedridor, Package, Aubury, Notes }

export async function visitDuke(ctx: QuestContext) {
    const player = ctx.sdk.getState()?.player;
    const onDukeFloor = player?.level === 1 && player.worldX >= 3203 && player.worldX <= 3218 &&
        player.worldZ >= 3207 && player.worldZ <= 3226;
    if (!onDukeFloor) await travel(ctx, ...dukeLanding, 0, 1);
    await talkAt(ctx, 3210, 3220, duke, [/^have you any quests for me\?$/i, /^sure, no problem\.$/i]);
}

export async function collectSedridorPackage(ctx: QuestContext) {
    const { sdk } = ctx;
    const hasPackage = () => sdk.getInventory().some(item => item.id === researchPackage.id);
    if (hasPackage()) return;

    await talk(ctx, sedridor, sedridorChoices);
    if (hasPackage()) return;

    // Sedridor resumes from the talisman handoff recorded by the quest.
    auditEvent('setback', 'rune-mysteries-sedridor-dialogue-retry', {
        reason: 'dialogue-ended-without-package', state: auditFrame(sdk.getState()),
    });
    await talk(ctx, sedridor, sedridorChoices);
    if (!hasPackage()) throw new Error('Sedridor did not give a research package after reopening the dialogue.');
}

async function findStage(ctx: QuestContext) {
    if (readQuest(ctx, journal) === 'not-started') return Stage.Start;
    const text = await journalText(ctx, journal, /^rune mysteries(?: quest)?$/i);
    if (/I should take the notes to Sedridor/i.test(text)) return Stage.Notes;
    if (/I should speak to Aubury again/i.test(text)) return Stage.Aubury;
    if (/I should take this Research Package to Aubury/i.test(text)) return Stage.Package;
    if (/I should talk to the Head Wizard again/i.test(text)) return Stage.Sedridor;
    if (/I need to find the Head Wizard and give him the Talisman/i.test(text)) return Stage.Talisman;
    throw new Error('Could not determine the current Rune Mysteries step from its quest journal.');
}

async function runeMysteries(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }

    const stage = await findStage(ctx);
    await bot.closeInterface();
    const has = (item: typeof talisman) => sdk.getInventory().some(entry => entry.id === item.id);
    const prepare = (withdraw: typeof supplies = [], slots = 0) =>
        prepareQuestStep(ctx, { slots, keep, withdraw });
    const visitSedridor = () => travel(ctx, ...sedridorApproach, 2);
    const visitAubury = async (choices: RegExp[] = []) => {
        await travel(ctx, 3253, 3402);
        await talk(ctx, aubury, choices);
    };

    if (stage <= Stage.Talisman && (stage === Stage.Start || !has(talisman))) {
        questPhase('rune-mysteries-duke', 'Collecting the air talisman from Duke Horacio');
        if (stage === Stage.Talisman) await prepare([talisman]);
        if (stage === Stage.Start || !has(talisman)) {
            await prepare([], 1);
            await visitDuke(ctx);
            if (!has(talisman)) throw new Error('Duke Horacio did not give an air talisman.');
        }
    }

    if (stage <= Stage.Package) {
        if (stage === Stage.Package && !has(researchPackage)) await prepare([researchPackage]);
        if (stage < Stage.Package || !has(researchPackage)) {
            questPhase('rune-mysteries-sedridor', 'Collecting Sedridor’s research package in the Wizards’ Tower cellar');
            if (!has(talisman) || stage >= Stage.Sedridor) await prepare([], 1);
            await visitSedridor();
            await collectSedridorPackage(ctx);
        }
        questPhase('rune-mysteries-package', 'Delivering the research package to Aubury in Varrock');
        await visitAubury([/^i have been sent here with a package for you\.$/i]);
        if (has(researchPackage)) throw new Error('Aubury did not take the research package.');
    }

    if (!has(notes)) {
        questPhase('rune-mysteries-notes', 'Collecting Aubury’s research notes');
        if (stage === Stage.Notes) await prepare([notes]);
        if (!has(notes)) {
            await prepare([], 1);
            await visitAubury([/^oh, it.s a rune shop\. no thank you, then\.$/i]);
        }
        if (!has(notes)) throw new Error('Aubury did not give the research notes.');
    }

    questPhase('rune-mysteries-complete', 'Returning the research notes to Sedridor');
    await visitSedridor();
    const handed = await bot.useItemOnNpc(/^notes$/i, sedridor);
    if (!handed.success && !sdk.getDialog()?.isOpen) throw new Error(handed.message);
    await continueDialog(ctx, [], 36);
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal' });
    questPhase('rune-mysteries-leave-tower', 'Leaving the Wizards’ Tower cellar');
    await bot.closeInterface();
    await leaveWizardsTower(ctx);
}

if (import.meta.main) {
    const result = await runScript(runeMysteries, { printState: false, timeout: 900_000 });
    if (!result.success) {
        questLog('quest-failed', { quest, error: result.error?.message });
        process.exitCode = 1;
    }
}
