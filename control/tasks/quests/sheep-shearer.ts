import { auditEvent } from '../../../sdk/audit-trace';
import { runScript } from '../../../sdk/runner';
import { returnFromCrandor } from './dragon-slayer-return';
import { reportTaskActivity } from '../../dashboard-task-activity';
import {
    buyQuestSupply, continueDialog, groundItem, journalText, prepareQuestStep, questLog, questPhase,
    readQuest, talk, travel, waitForQuestJournal, walk,
} from './shared';
import { collectWool, spinWool } from './wool';

const quest = 'Sheep Shearer';
const journal = 7344;
const fred = /^fred the farmer$/i;
const wool = /^wool$/i;
const ball = /^ball of wool$/i;
const shears = /^shears$/i;
const keep = /^(?:wool|ball of wool|shears|coins)$/i;

const result = await runScript(async ctx => {
    const { bot, sdk } = ctx;
    const balls = () => sdk.countInventoryItems(ball);
    const raw = () => sdk.countInventoryItems(wool);
    const speakToFred = async (choices: RegExp[] = []) => {
        await travel(ctx, 3189, 3273, 0);
        const state = await sdk.waitForCondition(s => s.nearbyNpcs.some(npc => fred.test(npc.name)), 10_000);
        const target = state.nearbyNpcs.find(npc => fred.test(npc.name));
        if (target?.reachable === false) await travel(ctx, target.x, target.z, 0);
        await talk(ctx, fred, choices);
    };
    reportTaskActivity('Checking the Sheep Shearer journal');
    await sdk.waitForReady();
    await waitForQuestJournal(ctx, journal, 'available', 15000);
    if (readQuest(ctx, journal) === 'complete') return;
    await returnFromCrandor(ctx);
    if (readQuest(ctx, journal) === 'not-started') {
        questPhase('sheep-shearer-start', 'Speaking to Fred the Farmer');
        await speakToFred([/looking for a quest/i, /yes okay.*can do that/i]);
    }
    const page = await journalText(ctx, journal, /^sheep shearer$/i);
    const remaining = Number(/collect (\d+) more balls of wool/i.exec(page)?.[1]);
    if (!Number.isInteger(remaining) || remaining < 1 || remaining > 20) throw new Error('Could not read the remaining wool from Fred’s journal');
    if (raw() + balls() < remaining) {
        questPhase('sheep-shearer-supplies', { remaining }, 'Getting shears and wool for Fred');
        await prepareQuestStep(ctx, {
            slots: Math.max(0, remaining - raw() - balls()), keep,
            withdraw: [{ name: 'Ball of wool', count: remaining - raw() }],
        });
    }
    if (raw() + balls() < remaining) {
        await prepareQuestStep(ctx, {
            slots: remaining - raw() - balls() + Number(!sdk.findInventoryItem(shears)), keep,
            withdraw: [{ name: 'Wool', count: remaining - balls() }, { name: 'Shears', count: 1 }],
        });
    }
    if (raw() + balls() < remaining) {
        if (!sdk.findInventoryItem(shears)) {
            if (sdk.countInventoryItems(/^coins$/i) >= 6) {
                await walk(ctx, 3211, 3246);
                try {
                    await buyQuestSupply(ctx, /^shop (?:keeper|assistant)$/i, 'Shears', 6);
                } catch (error) {
                    if (!(error instanceof Error)) throw error;
                    auditEvent('setback', 'sheep-shearer-shop-stock', { message: error.message });
                }
            }
            if (!sdk.findInventoryItem(shears)) await groundItem(ctx, shears, 3152, 3306);
        }
        questPhase('sheep-shearer-collect-wool', { remaining }, 'Shearing sheep for Fred');
        await collectWool(ctx, remaining);
    }
    if (balls() < remaining) {
        questPhase('sheep-shearer-spin-wool', 'Spinning wool at Lumbridge Castle');
        await spinWool(ctx, remaining);
    }
    questPhase('sheep-shearer-return-to-fred', { held: balls(), remaining }, 'Bringing the balls of wool to Fred');
    await speakToFred();
    // Fred closes the dialogue while taking the wool and reopens it for the reward.
    await sdk.waitForCondition(state => state.questJournal?.[journal] === 'complete' || sdk.getDialog()?.isOpen === true, 25_000);
    if (readQuest(ctx, journal) !== 'complete') await continueDialog(ctx);
    await waitForQuestJournal(ctx, journal, 'complete', 30000);
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}, { printState: false, timeout: 1_800_000 });

if (!result.success) {
    questLog('quest-failed', { quest, error: result.error?.message });
    process.exitCode = 1;
}
