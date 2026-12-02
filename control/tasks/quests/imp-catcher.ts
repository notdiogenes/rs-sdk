import { runScript } from '../../../sdk/runner';
import { itemNamed, prepareQuestStep, questLog, questPhase, readQuest, talkAt, waitForQuestJournal } from './shared';
import { climbWizardsTower, leaveWizardsTower } from './wizards-tower';

// Route and hand-in adapted from TestingPurposes/rs-stun-toolkit's q-imp.ts.
const quest = 'Imp Catcher';
const journal = 7340;
const mizgog = /^wizard mizgog$/i;
const beads = ['Red bead', 'Yellow bead', 'Black bead', 'White bead'].map(name => ({ name, count: 1 }));

const result = await runScript(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }

    await bot.closeInterface();
    questPhase('imp-prepare-beads', 'Checking for all four colored beads');
    await prepareQuestStep(ctx, { withdraw: beads, beforeBank: () => leaveWizardsTower(ctx) });
    const missing = beads.filter(({ name }) => !sdk.findInventoryItem(itemNamed(name))).map(({ name }) => name);
    if (missing.length) throw new Error(`Imp Catcher needs one of each bead. Missing ${missing.join(', ')}.`);

    // The cellar is on plane zero too, but on a separate map.
    if ((sdk.getState()?.player?.worldZ ?? 0) > 9000) await leaveWizardsTower(ctx);
    questPhase('imp-climb-tower', 'Climbing the Wizards’ Tower to Wizard Mizgog');
    await climbWizardsTower(ctx);
    if (readQuest(ctx, journal) === 'not-started') {
        questPhase('imp-start', 'Asking Wizard Mizgog about his lost beads');
        await talkAt(ctx, 3104, 3162, mizgog, [/^give me a quest!$/i, /^give me a quest please\.$/i], 10_000);
        await sdk.waitForCondition(state => state.questJournal?.[journal] === 'in-progress', 8_000);
    }

    questPhase('imp-deliver-beads', 'Giving the four beads to Wizard Mizgog');
    await talkAt(ctx, 3104, 3162, mizgog, [], 10_000);
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal' });
    questPhase('imp-leave-tower', 'Returning to the ground floor of the Wizards’ Tower');
    await bot.closeInterface();
    await leaveWizardsTower(ctx);
}, { printState: false, timeout: 900_000 });

if (!result.success) {
    questLog('quest-failed', { quest, error: result.error?.message });
    process.exitCode = 1;
}
