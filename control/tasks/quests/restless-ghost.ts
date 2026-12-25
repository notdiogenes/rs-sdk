import { defineFleetTask } from '../../fleet-task';
import { resolveItemSupply } from '../supply-sources';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { prepareQuestStep, continueDialog, groundItem, journalText, questLog, questPhase, waitForQuestJournal, readQuest, talk, travel } from './shared';

// Route cross-checked against LostHQ's 2004 guide and the rs2b0t
// restlessghost and runemysteries modules (for the tower ladder).
const journal = 7337;
const quest = 'The Restless Ghost';
const skull = /^(?:skull|ghost.s skull)$/i;
const amulet = /^ghostspeak amulet$/i;
const keep = /^(?:ghostspeak amulet|skull|ghost.s skull)$/i;
const grave = { x: 3250, z: 3193 };
const ghost = /^restless ghost$/i;
const open = /^open$/i;
const search = /^search$/i;
export const runFleetTask = defineFleetTask(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    questPhase('quest-prepare', 'Preparing for the Restless Ghost');
    if (readQuest(ctx, journal) === 'complete') {
        questLog('quest-already-complete', { quest });
        return;
    }
    const prepare = (slots: number) => prepareQuestStep(ctx, { slots, keep });
    const findCoffin = () => sdk.findNearbyLoc(/^coffin$/i);
    const hasOption = (coffin: NonNullable<ReturnType<typeof findCoffin>>, option: RegExp) =>
        coffin.optionsWithIndex.some(entry => option.test(entry.text));
    questPhase('ghost-start', 'Speaking to Father Aereck in Lumbridge');
    if (readQuest(ctx, journal) === 'not-started') {
        questLog('quest-start', { quest });
        await travel(ctx, 3244, 3206, 4);
        await talk(ctx, /^father aereck$/i, [/looking for a quest/i]);
        await sdk.waitForCondition(s => s.questJournal?.[journal] === 'in-progress', 8000);
    }
    const text = await journalText(ctx, journal, /^(?:the )?restless ghost$/i);
    const returningSkull = /take the skull back to the ghost/i.test(text);
    if (!sdk.findInventoryItem(skull) && !returningSkull && !/evil wizard had stolen his skull/i.test(text)) {
        questPhase('ghost-obtain-amulet', 'Asking Father Urhney for a ghostspeak amulet');
        if (!sdk.findInventoryItem(amulet) && !sdk.findEquipmentItem(amulet)) {
            await prepare(1);
            await travel(ctx, 3235, 3154, 4);
            await talk(ctx, /^father urhney$/i, [/father aereck sent/i, /ghost haunting/i, /lost the amulet/i]);
            if (!sdk.findInventoryItem(amulet) && !sdk.findEquipmentItem(amulet)) throw new Error('Urhney did not give the amulet');
            questLog('quest-ingredient', { quest, item: 'Ghostspeak amulet' });
        }
        if (!sdk.findEquipmentItem(amulet)) {
            const worn = await bot.equipItem(amulet);
            if (!worn.success) throw new Error(worn.message);
        }
        questPhase('ghost-speak-to-ghost', 'Speaking to the ghost at its coffin');
        await travel(ctx, grave.x, grave.z, 2);
        for (let attempt = 0; attempt < 4 && !sdk.findNearbyNpc(ghost); attempt++) {
            const coffin = findCoffin();
            if (coffin) {
                await bot.interactLoc(coffin, hasOption(coffin, open) ? open : search);
                await continueDialog(ctx);
            }
            await sdk.waitForTicks(3);
        }
        await talk(ctx, ghost, [/tell me what the problem is/i]);
    }
    if (!sdk.findInventoryItem(skull)) {
        questPhase('ghost-recover-skull', "Recovering the ghost's skull");
        const recovered = await resolveItemSupply(ctx, {
            name: "Ghost's skull", count: () => Number(!!sdk.findInventoryItem(skull)),
            sources: [
                { id: 'bank', unavailable: () => returningSkull ? undefined : 'Journal has not reached the return step',
                    acquire: () => prepareQuestStep(ctx, { slots: 1, keep, withdraw: [{ name: "Ghost's skull", count: 1 }] }) },
                { id: 'wizards-tower', async acquire() {
                    reportTaskActivity("Retrieving the ghost's skull from the Wizards' Tower");
                    await prepare(1);
                    await travel(ctx, 3120, 9565);
                    await groundItem(ctx, skull, 3120, 9565);
                    questLog('quest-ingredient', { quest, item: 'Skull' });
                } },
            ],
        });
        if (recovered.shortage) throw new Error("Could not recover the ghost's skull");
    }
    questPhase('ghost-return-skull', "Returning the skull to the ghost's coffin");
    await travel(ctx, grave.x, grave.z, 2);
    for (let attempt = 0; attempt < 5 && sdk.findInventoryItem(skull); attempt++) {
        const coffin = findCoffin();
        if (coffin) {
            if (hasOption(coffin, open)) await bot.interactLoc(coffin, open);
            else if (hasOption(coffin, search)) await bot.useItemOnLoc(skull, coffin);
            await continueDialog(ctx);
        }
        await sdk.waitForTicks(3);
    }
    if (sdk.findInventoryItem(skull)) throw new Error('Could not place the skull in the ghost’s coffin');
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal' });
}, { printState: false, timeout: 900_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();
