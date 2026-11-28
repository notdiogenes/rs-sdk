import { runScript } from '../../../sdk/runner';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { prepareQuestStep, changeFloor, continueDialog, groundItem, journalText, questLog, questPhase, waitForQuestJournal, readQuest, talk, walk } from './shared';

// Route cross-checked against LostHQ's 2004 guide and the rs2b0t
// restlessghost and runemysteries modules (for the tower ladder).
const journal = 7337;
const quest = 'The Restless Ghost';
const skull = /^(?:skull|ghost.s skull)$/i;
const amulet = /^ghostspeak amulet$/i;
const keep = /^(?:ghostspeak amulet|skull|ghost.s skull)$/i;
const grave = { x: 3250, z: 3193 };
const leaveTower = async (ctx: Parameters<typeof changeFloor>[0]) => {
    if ((ctx.sdk.getState()?.player?.worldZ ?? 0) < 9000) return;
    await walk(ctx, 3104, 9576, 4);
    await changeFloor(ctx, 'up', 3104, 9576);
};

const result = await runScript(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    questPhase('quest-prepare', 'Preparing for the Restless Ghost');
    if (readQuest(ctx, journal) === 'complete') {
        questLog('quest-already-complete', { quest });
        return;
    }
    const prepare = (slots: number) => prepareQuestStep(ctx, { slots, keep, beforeBank: () => leaveTower(ctx) });
    const openCoffin = async () => {
        await walk(ctx, grave.x, grave.z, 4);
        const coffin = sdk.getNearbyLocs().find(loc => /^coffin$/i.test(loc.name) &&
            loc.optionsWithIndex.some(option => /^open$/i.test(option.text)));
        if (coffin) {
            await bot.interactLoc(coffin, /^open$/i);
            await sdk.waitForTicks(3);
        }
    };
    questPhase('ghost-start', 'Speaking to Father Aereck in Lumbridge');
    if (readQuest(ctx, journal) === 'not-started') {
        await leaveTower(ctx);
        questLog('quest-start', { quest });
        await walk(ctx, 3244, 3206, 4);
        await talk(ctx, /^father aereck$/i, [/looking for a quest/i]);
        await sdk.waitForCondition(s => s.questJournal?.[journal] === 'in-progress', 8000);
    }
    const text = await journalText(ctx, journal, /^(?:the )?restless ghost$/i);
    const returningSkull = /take the skull back to the ghost/i.test(text);
    if (!sdk.findInventoryItem(skull) && !returningSkull && !/evil wizard had stolen his skull/i.test(text)) {
        await leaveTower(ctx);
        questPhase('ghost-obtain-amulet', 'Asking Father Urhney for a ghostspeak amulet');
        if (!sdk.findInventoryItem(amulet) && !sdk.findEquipmentItem(amulet)) {
            await prepare(1);
            await walk(ctx, 3235, 3154, 4);
            await talk(ctx, /^father urhney$/i, [/father aereck sent/i, /ghost haunting/i, /lost the amulet/i]);
            if (!sdk.findInventoryItem(amulet) && !sdk.findEquipmentItem(amulet)) throw new Error('Urhney did not give the amulet');
            questLog('quest-ingredient', { quest, item: 'Ghostspeak amulet' });
        }
        if (!sdk.findEquipmentItem(amulet)) {
            const worn = await bot.equipItem(amulet);
            if (!worn.success) throw new Error(worn.message);
        }
        questPhase('ghost-speak-to-ghost', 'Speaking to the ghost at its coffin');
        await openCoffin();
        await sdk.waitForCondition(s => s.nearbyNpcs.some(npc => /^restless ghost$/i.test(npc.name)), 6500).catch(() => null);
        await talk(ctx, /^restless ghost$/i, [/tell me what the problem is/i]);
    }
    if (!sdk.findInventoryItem(skull)) {
        questPhase('ghost-recover-skull', "Recovering the ghost's skull");
        if (returningSkull) {
            await prepareQuestStep(ctx, {
                slots: 1, keep, beforeBank: () => leaveTower(ctx),
                withdraw: [{ name: "Ghost's skull", count: 1 }],
            });
        }
    }
    if (!sdk.findInventoryItem(skull)) {
        reportTaskActivity("Retrieving the ghost's skull from the Wizards' Tower");
        await prepare(1);
        if ((sdk.getState()?.player?.worldZ ?? 0) < 9000) {
            await walk(ctx, 3108, 3162, 3);
            await changeFloor(ctx, 'down', 3105, 3162);
        }
        await groundItem(ctx, skull, 3120, 9565);
        questLog('quest-ingredient', { quest, item: 'Skull' });
    }
    questPhase('ghost-return-skull', "Returning the skull to the ghost's coffin");
    await leaveTower(ctx);
    await openCoffin();
    const coffin = sdk.findNearbyLoc(/^coffin$/i);
    if (!coffin) throw new Error('Could not find the ghost’s coffin');
    await bot.useItemOnLoc(skull, coffin);
    await continueDialog(ctx);
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal' });
}, { printState: false, timeout: 900_000 });
if (!result.success) {
    questLog('quest-failed', { quest, error: result.error?.message });
    process.exitCode = 1;
}
