import { countItems } from '../../../sdk/action-quantity';
import { resolveItemSupply } from '../supply-sources';
import { continueDialog, itemNamed, lootFromNpc, prepareQuestStep, questPhase, readQuest, talk, walk, type QuestContext } from './shared';
import { defineToolkitQuest, toolkitJournal, toolkitLoc, toolkitSupplies } from './toolkit-quest';

// Ingredient and cauldron sequence adapted from the Stun Toolkit's q-witchs-potion.ts.
const journal = 7348;
const ingredients = ['Onion', 'Burnt meat', 'Eye of newt'].map(name => ({ name, count: 1 }));
const tail = { id: 300, name: "Rat's tail", count: 1 };
const keep = /^(onion|burnt meat|eye of newt|rat's tail)$/i;
async function hetty(ctx: QuestContext, choices: RegExp[] = []) {
    await walk(ctx, 2966, 3206, 0);
    await talk(ctx, /^hetty$/i, choices);
}

export const runFleetTask = defineToolkitQuest("Witch's Potion", journal, async ctx => {
    const { bot, sdk } = ctx;
    const journalPage = () => toolkitJournal(ctx, journal, /^witch.s potion$/i);
    const canDrink = /I should drink from the cauldron/i;
    if (!canDrink.test(await journalPage())) {
        questPhase('witch-potion-supplies', 'Checking supplies for Hetty’s potion');
        const tails = () => countItems(sdk.getInventory(), tail.id);
        await toolkitSupplies(ctx, ingredients, { keep, spareSlots: Number(!tails()) });
        if (readQuest(ctx, journal) === 'not-started') {
            questPhase('witch-potion-start', 'Asking Hetty about learning magic');
            await hetty(ctx, [/^i am in search of a quest\.$/i, /^yes help me become one with my darker side\.$/i]);
            await sdk.waitForCondition(state => state.questJournal?.[journal] === 'in-progress', 8_000);
        }

        if (!tails()) {
            questPhase('witch-potion-tail', 'Collecting a rat’s tail in Rimmington');
            const supply = await resolveItemSupply(ctx, {
                itemId: tail.id, name: tail.name, count: tails,
                sources: [
                    { id: 'bank', acquire: () => prepareQuestStep(ctx, { keep, withdraw: [tail] }) },
                    {
                        id: 'rimmington-rat',
                        acquire: () => lootFromNpc(ctx, itemNamed(tail.name), /^rat$/i, 2957, 3204, 1, { itemId: tail.id }),
                    },
                ],
            });
            if (supply.shortage) throw new Error('Could not obtain a rat’s tail for Hetty.');
        }

        questPhase('witch-potion-hand-in', 'Giving the four ingredients to Hetty');
        await hetty(ctx);
        if (!canDrink.test(await journalPage())) throw new Error('The journal did not confirm that Hetty made the potion.');
    }

    questPhase('witch-potion-drink', 'Drinking the potion from Hetty’s cauldron');
    await walk(ctx, 2966, 3206, 0);
    const cauldron = await toolkitLoc(ctx, 2967, 3205, [2024]);
    for (let attempt = 0; attempt < 3; attempt++) {
        if (readQuest(ctx, journal) === 'complete') return;
        if (!sdk.getDialog()?.isOpen) await bot.interactLoc(cauldron);
        await continueDialog(ctx);
        if (await sdk.waitForCondition(state => state.questJournal?.[journal] === 'complete', 3500).catch(() => null)) return;
    }
    throw new Error('Drinking from the cauldron did not complete Witch’s Potion.');
});

if (import.meta.main) await runFleetTask();
