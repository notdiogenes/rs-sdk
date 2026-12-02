import { auditEvent, auditOperation } from '../../../sdk/audit-trace';
import { runScript } from '../../../sdk/runner';
import { returnFromCrandor } from './dragon-slayer-return';
import { reportTaskActivity } from '../../dashboard-task-activity';
import {
    buyQuestSupply, continueDialog, groundItem, journalText, prepareQuestStep, questLoc, questLog, questPhase,
    readQuest, talk, travel, waitForQuestJournal, walk,
} from './shared';

const quest = 'Sheep Shearer';
const journal = 7344;
const fred = /^fred the farmer$/i;
const wool = /^wool$/i;
const ball = /^ball of wool$/i;
const shears = /^shears$/i;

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
            slots: remaining - raw() - balls() + 1, keep: /^(?:wool|ball of wool|shears|coins)$/i,
            withdraw: [{ name: 'Ball of wool', count: remaining }, { name: 'Shears', count: 1 }, { name: 'Coins', count: 10 }],
        });
    }
    if (raw() + balls() < remaining) {
        if (!sdk.findInventoryItem(shears)) {
            if (sdk.countInventoryItems(/^coins$/i)) {
                await walk(ctx, 3211, 3246);
                try {
                    await buyQuestSupply(ctx, /^shop (?:keeper|assistant)$/i, 'Shears', 6);
                } catch (error) {
                    if (!(error instanceof Error) || !/^Shears is unavailable from the NPC shop/i.test(error.message)) throw error;
                    auditEvent('setback', 'sheep-shearer-shop-stock', { message: error.message });
                }
            }
            if (!sdk.findInventoryItem(shears)) await groundItem(ctx, shears, 3152, 3306);
        }
        questPhase('sheep-shearer-collect-wool', { remaining }, 'Shearing sheep for Fred');
        await walk(ctx, 3198, 3265, 6);
        let lastWoolTick = sdk.getState()!.tick;
        const retrySheepAt = new Map<number, number>();
        while (raw() + balls() < remaining) {
            const state = sdk.getState()!;
            if (state.tick - lastWoolTick > 120) throw new Error('Could not collect wool from the nearby sheep');
            const sheep = sdk.getNearbyNpcs().filter(n => n.id === 43 && n.reachable !== false && (retrySheepAt.get(n.index) ?? 0) <= state.tick)
                .sort((a, b) => a.distance - b.distance)[0];
            const tool = sdk.findInventoryItem(shears);
            if (!tool) throw new Error('No shears in inventory');
            const before = raw();
            if (sheep) await auditOperation('sheep-shearer-shear', 'Gather wool needed for the remaining balls',
                { sheep: sheep.index, before, remaining }, () => sdk.getState(), async () => {
                    const feedback = Math.max(0, ...state.gameMessages.map(message => message.observationId ?? message.tick));
                    const sent = await sdk.sendUseItemOnNpc(tool.slot, sheep.index);
                    if (!sent.success) return false;
                    await sdk.waitForCondition(next => raw() > before || next.gameMessages.some(message =>
                        (message.observationId ?? message.tick) > feedback && /sheep.*(?:get away|already been shorn)/i.test(message.text)),
                    5500).catch(() => null);
                    return raw() > before;
                }, received => ({ outcome: received ? 'complete' : 'unconfirmed', wool: raw() }));
            if (raw() > before) {
                lastWoolTick = sdk.getState()!.tick;
            } else {
                if (sheep) retrySheepAt.set(sheep.index, sdk.getState()!.tick + 10);
                await sdk.waitForTicks(2);
            }
        }
    }
    if (balls() < remaining) {
        questPhase('sheep-shearer-spin-wool', 'Spinning wool at Lumbridge Castle');
        // The castle wall separates the southern approach from the wheel room.
        await travel(ctx, 3209, 3213, 0, 1);
        const wheel = await questLoc(ctx, /^spinning wheel$/i);
        while (balls() < remaining) {
            const item = sdk.findInventoryItem(wool);
            if (!item) throw new Error('Ran out of raw wool before spinning enough for Fred');
            const before = balls();
            const spun = await bot.useItemOnLoc(item, wheel);
            await sdk.waitForCondition(() => balls() > before, 6500).catch(() => null);
            auditEvent('check', 'sheep-shearer-spun-wool', { outcome: balls() > before ? 'complete' : 'failed', before, after: balls(), message: spun.message });
            if (balls() <= before) throw new Error(`The spinning wheel did not produce wool: ${spun.message}`);
            // Wool enters the inventory before the server releases the player from the action.
            await sdk.waitForTicks(3);
        }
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
