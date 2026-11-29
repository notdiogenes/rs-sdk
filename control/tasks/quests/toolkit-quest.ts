import { runScript } from '../../../sdk/runner';
import { itemNamed, journalText, prepareQuestStep, questLog, questPhase, readQuest, waitForQuestJournal, type QuestContext } from './shared';

export async function runToolkitQuest(quest: string, journal: number, body: (ctx: QuestContext) => Promise<void>) {
    const result = await runScript(async ctx => {
        await ctx.sdk.waitForReady();
        questPhase('quest-journal-preflight', 'Checking the quest journal');
        await waitForQuestJournal(ctx, journal, 'available', 12_000);
        if (readQuest(ctx, journal) === 'complete') {
            questLog('quest-already-complete', { quest });
            return;
        }
        await ctx.bot.closeInterface();
        await body(ctx);
        await waitForQuestJournal(ctx, journal, 'complete', 12_000);
        questLog('quest-complete', { quest, evidence: 'journal' });
    }, { printState: false, timeout: 1_800_000 });
    if (!result.success) {
        questLog('quest-failed', { quest, error: result.error?.message });
        process.exitCode = 1;
    }
}

export function toolkitJournal(ctx: QuestContext, journal: number, title: RegExp): Promise<string> {
    return readQuest(ctx, journal) === 'not-started' ? Promise.resolve('') : journalText(ctx, journal, title);
}

type Supply = { name: string; count: number; id?: number; stackable?: boolean };

export async function toolkitSupplies(ctx: QuestContext, supplies: readonly Supply[], options: {
    keep?: RegExp; bank?: readonly [number, number]; beforeBank?: () => Promise<void>; spareSlots?: number;
} = {}) {
    const missing = (supply: Supply) => Math.max(0, supply.count - ctx.sdk.getInventory()
        .filter(item => supply.id === undefined ? itemNamed(supply.name).test(item.name) : item.id === supply.id)
        .reduce((sum, item) => sum + item.count, 0));
    const slots = supplies.reduce((total, supply) => total + (supply.stackable
        ? Number(missing(supply) === supply.count) : missing(supply)), options.spareSlots ?? 0);
    await prepareQuestStep(ctx, { ...options, slots, withdraw: supplies });
    const absent = supplies.flatMap(supply => missing(supply) ? [`${missing(supply)} × ${supply.name}`] : []);
    if (absent.length) throw new Error(`Missing quest supplies in the backpack and bank: ${absent.join(', ')}.`);
}

export async function toolkitLoc(ctx: QuestContext, x: number, z: number, ids: readonly number[]) {
    const level = ctx.sdk.getState()?.player?.level;
    const loc = (await ctx.sdk.scanNearbyLocs(12)).find(entry => entry.x === x && entry.z === z &&
        entry.level === level && ids.includes(entry.id));
    if (!loc) throw new Error(`Could not find quest location ${ids.join('/')} at ${x}, ${z}.`);
    return loc;
}
