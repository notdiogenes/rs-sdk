import { auditEvent } from '../../../sdk/audit-trace';
import { defineFleetTask } from '../../fleet-task';
import { returnFromCrandor } from './dragon-slayer-return';
import { reportTaskActivity } from '../../dashboard-task-activity';
import {
    continueDialog, journalText, questLog, questPhase,
    readQuest, talk, travel, waitForQuestJournal,
} from './shared';
import { artisanShearsSources } from '../artisan-tools';
import { ensureWoolBalls } from './wool';

const quest = 'Sheep Shearer';
const journal = 7344;
const fred = /^fred the farmer$/i;
const ball = /^ball of wool$/i;
const keep = /^(?:wool|ball of wool|shears|coins)$/i;

export const runFleetTask = defineFleetTask(async ctx => {
    const { bot, sdk } = ctx;
    const balls = () => sdk.countInventoryItems(ball);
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
    questPhase('sheep-shearer-supplies', { remaining }, 'Getting wool for Fred');
    const { ground, shop } = artisanShearsSources(ctx, { maxPrice: 6 });
    await ensureWoolBalls(ctx, remaining, { keep }, [
        { ...shop, unavailable: () => sdk.countInventoryItems(/^coins$/i) < 6 ? 'Need six carried coins' : undefined,
            recover(error) {
                if (!(error instanceof Error)) return false;
                auditEvent('setback', 'sheep-shearer-shop-stock', { message: error.message });
                return true;
            } },
        ground,
    ]);
    questPhase('sheep-shearer-return-to-fred', { held: balls(), remaining }, 'Bringing the balls of wool to Fred');
    await speakToFred();
    // Fred closes the dialogue while taking the wool and reopens it for the reward.
    await sdk.waitForCondition(state => state.questJournal?.[journal] === 'complete' || sdk.getDialog()?.isOpen === true, 25_000);
    if (readQuest(ctx, journal) !== 'complete') await continueDialog(ctx);
    await waitForQuestJournal(ctx, journal, 'complete', 30000);
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}, { printState: false, timeout: 1_800_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();
