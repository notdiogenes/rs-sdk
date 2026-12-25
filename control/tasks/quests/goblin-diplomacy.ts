import { countItems } from '../../../sdk/action-quantity';
import { defineFleetTask } from '../../fleet-task';
import { resolveItemSupply } from '../supply-sources';
import { prepareQuestStep, equipQuestSword, groundItem, itemNamed, journalText, lootFromNpc, questLoc, questLog, questPhase, waitForQuestJournal, readQuest, talkAt, useTogether, walk } from './shared';

const quest = 'Goblin Diplomacy';
const journal = 7338;
const armor = 'Goblin mail';
const armorId = 288;
const orange = 'Orange goblin mail';
const blue = 'Blue goblin mail';

export const runFleetTask = defineFleetTask(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    questPhase('quest-prepare', 'Preparing for Goblin Diplomacy');
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }
    questPhase('goblin-start', 'Asking the Port Sarim bartender about the goblins');
    if (readQuest(ctx, journal) === 'not-started') {
        questLog('quest-start', { quest });
        await talkAt(ctx, 3045, 3257, /^bartender$/i, [/not very busy in here today/i]);
    }
    const count = (name: string) => sdk.countInventoryItems(itemNamed(name));
    const prepare = (slots: number, coins = 0, bankedMail = 0) => prepareQuestStep(ctx, {
        slots: Math.max(slots, bankedMail) + Number(coins > 0 && !count('Coins')),
        keep: /^(?:coins|bronze sword|adamant longsword|(?:orange |blue )?goblin mail|(?:red|yellow|blue|orange) dye|redberries|onion|woad leaf)$/i,
        withdraw: [
            ...(coins ? [{ name: 'Coins', count: coins }] : []),
            ...(bankedMail ? [{ id: armorId, name: armor, count: bankedMail }] : []),
        ],
    });
    const dye = async (color: string, input: string, amount: number, gather: () => Promise<void>, extraCoins = 0) => {
        if (count(color + ' dye')) return;
        const missing = Math.max(0, amount - count(input));
        await prepare(missing || 1, 5 + (missing ? extraCoins : 0));
        if (missing) await gather();
        await talkAt(ctx, 3086, 3259, /^aggie$/i, [/can you make dyes/i, new RegExp('what do you need to make ' + color, 'i'),
            new RegExp('make me some ' + color + ' dye', 'i')]);
        if (!count(color + ' dye')) throw new Error(`Aggie did not provide ${color} dye`);
    };
    for (let attempt = 0; attempt < 8 && readQuest(ctx, journal) !== 'complete'; attempt++) {
        const text = await journalText(ctx, journal, /^goblin diplomacy$/i);
        const requested = /i should see if they liked/i.test(text) ? undefined
            : /i gave some blue/i.test(text) ? armor
            : /i gave some orange/i.test(text) ? blue
            : /bring the goblins some orange/i.test(text) ? orange : undefined;
        if (requested && !count(requested)) {
            questPhase('goblin-gather-dyes', 'Gathering dyes for goblin mail');
            if (requested === orange && !count('Orange dye')) {
                await dye('Red', 'Redberries', 3, () => groundItem(ctx, /^redberries$/i, 3271, 3369, 3));
                await dye('Yellow', 'Onion', 2, async () => {
                    await walk(ctx, 3188, 3267);
                    for (let n = 0; n < 8 && count('Onion') < 2; n++) {
                        const onion = await questLoc(ctx, /^onion$/i, /^pick$/i);
                        await bot.interactLoc(onion, /^pick$/i);
                        await sdk.waitForTicks(3);
                    }
                });
                await useTogether(ctx, /^red dye$/i, /^yellow dye$/i);
                await sdk.waitForCondition(() => count('Orange dye') > 0, 8000);
            }
            if (requested === blue) await dye('Blue', 'Woad leaf', 2, () => talkAt(ctx, 3027, 3379, /^wyson the gardener$/i,
                [/looking for woad leaves/i, /20 coins/i]), 20);
            const mailCount = () => countItems(sdk.getInventory(), armorId);
            if (!mailCount()) {
                questPhase('goblin-gather-armour', 'Collecting goblin mail');
                const novice = () => (sdk.getSkill('Attack')?.baseLevel ?? 1) < 10;
                const supply = await resolveItemSupply(ctx, {
                    itemId: armorId, name: armor, count: mailCount,
                    sources: [
                        {
                            id: 'bank',
                            acquire: () => prepare(1, 0, requested === orange ? 3 : requested === blue ? 2 : 1),
                        },
                        {
                            id: 'novice-goblin-drop',
                            unavailable: () => novice() ? undefined : 'Using the higher-level goblin route',
                            acquire: async () => {
                                await equipQuestSword(ctx);
                                const bronze = !sdk.findEquipmentItem(/sword$/i) && sdk.findInventoryItem(/^bronze sword$/i);
                                if (bronze) await bot.equipItem(bronze);
                                await lootFromNpc(ctx, itemNamed(armor), /^goblin$/i, 3246, 3245, 1, { itemId: armorId });
                            },
                        },
                        {
                            id: 'goblin-village-drop',
                            unavailable: () => novice() ? 'Using the novice goblin route' : undefined,
                            acquire: async () => {
                                await equipQuestSword(ctx);
                                await lootFromNpc(ctx, itemNamed(armor), /^goblin$/i, 2958, 3507, 1, { itemId: armorId });
                            },
                        },
                    ],
                });
                if (supply.shortage) throw new Error('Could not obtain goblin mail.');
            }
            if (requested !== armor) {
                questPhase('goblin-dye-armour', requested === orange ? 'Dyeing goblin mail orange' : 'Dyeing goblin mail blue');
                await useTogether(ctx, requested === orange ? /^orange dye$/i : /^blue dye$/i, itemNamed(armor));
                await sdk.waitForCondition(() => count(requested) > 0, 8000);
            }
        }
        questPhase('goblin-deliver', 'Showing the goblin mail to General Wartface');
        await talkAt(ctx, 2957, 3510, /^general wartface$/i, [/pick an armour colour/i]);
    }
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}, { printState: false, timeout: 1_200_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();
