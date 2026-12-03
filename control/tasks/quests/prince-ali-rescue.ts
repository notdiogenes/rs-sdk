import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { princeAliMinHitpoints } from '../../dashboard-task-catalog';
import { continueDialog, groundItem, prepareQuestStep, questPhase, talk, talkAt, travel, walk, type QuestContext } from './shared';
import { inPrinceAliJail as inJail, isolateJoeFromGuards } from './prince-ali-jail';
import { distractJoe, princeAliGuardDrunk, princeAliGuardReady, princeAliJournal, princeAliTitle } from './prince-ali-joe';
import { collectPasteIngredients } from './prince-ali-paste';
import { collectBronzeBar, collectSoftClay } from './prince-ali-ore';
import { collectPrinceSupply } from './prince-ali-supplies';
import { ensureQuestCoins } from './quest-world-supplies';
import { runToolkitQuest, toolkitJournal, toolkitLoc } from './toolkit-quest';
import { collectWool, spinWool } from './wool';

// Disguise, key and jail sequence adapted from the Stun Toolkit's q-prince-ali-rescue.ts.
const supplies = {
    wool: { name: 'Ball of wool', count: 3 }, dye: { name: 'Yellow dye', count: 1 },
};
const print = { name: 'Key print', id: 2423, count: 1 };
const key = { name: 'Bronze key', id: 2418, count: 1 };
const wig = { name: 'Wig', id: 2421, count: 1 };
const blondWig = { name: 'Wig', id: 2419, count: 1 };
const paste = { name: 'Paste', id: 2424, count: 1 };
const keep = /^(soft clay|clay|copper ore|tin ore|bronze bar|.* pickaxe|.* sword|.* longsword|ball of wool|wool|shears|onion|yellow dye|pink skirt|redberries|pot of flour|pot|grain|bucket|jug|bucket of water|jug of water|ashes|tinderbox|logs|bronze axe|beer|rope|coins|key print|bronze key|wig|paste|lobster|swordfish|shark|salmon|trout|cooked meat|cooked chicken|cake|2\/3 cake|slice of cake|bread|tuna|cabbage)$/i;

const insideJail = ({ sdk }: QuestContext) => {
    const p = sdk.getState()?.player;
    return !!p && p.level === 0 && inJail(p.worldX, p.worldZ);
};
const jailFood = (item: ReturnType<QuestContext['sdk']['getInventory']>[number]) =>
    item.optionsWithIndex.some(option => /^eat$/i.test(option.text));
const inCell = ({ sdk }: QuestContext) => {
    const p = sdk.getState()?.player;
    return !!p && p.level === 0 && inJail(p.worldX, p.worldZ) && p.worldX <= 3125 && p.worldZ <= 3243;
};
const hassan = (ctx: QuestContext, choices: RegExp[] = []) => talkAt(ctx, 3302, 3163, /^hassan$/i, choices);
const leela = (ctx: QuestContext) => talkAt(ctx, 3113, 3263, /^leela$/i,
    [/i will go and get the rest of the escape equipment/i, /i hoped to get him drunk/i]);

async function leaveCell(ctx: QuestContext) {
    if (!inCell(ctx)) return;
    await walk(ctx, 3123, 3242, 1);
    await ctx.bot.interactLoc(await toolkitLoc(ctx, 3123, 3243, [2881]));
    await ctx.sdk.waitForCondition(state => !!state.player && state.player.level === 0 &&
        !state.player.isDead && !inCell(ctx), 8_000);
}

async function recoverNearJail(ctx: QuestContext, beforeEntry = false, refillFood = false): Promise<void> {
    const { bot, sdk } = ctx;
    const player = sdk.getState()?.player;
    if (!player || inCell(ctx)) return;
    if (!beforeEntry && Math.max(Math.abs(player.worldX - 3128), Math.abs(player.worldZ - 3245)) > 16) return;
    const reserve = Math.min(player.maxHp, beforeEntry ? 16 : 8);
    for (let attempt = 0; attempt < 12 && (sdk.getState()?.player?.hp ?? 0) < reserve; attempt++) {
        const food = sdk.getInventory().find(jailFood);
        if (!food || !(await bot.eatFood(food)).success) break;
        if ((sdk.getState()?.player?.hp ?? 0) < reserve) await sdk.waitForTicks(3);
    }
    if ((sdk.getState()?.player?.hp ?? 0) >= reserve) return;
    questPhase('prince-ali-jail-recover', 'Retreating from the jail guards to recover health');
    await travel(ctx, 3110, 3264, 2);
    if (refillFood) {
        await gatherJailFood(ctx).catch(reportJailFoodSetback);
        return recoverNearJail(ctx, beforeEntry);
    }
    await sdk.waitForCondition(state => (state.player?.hp ?? 0) >= reserve, 480_000);
}

function reportJailFoodSetback(error: unknown) {
    throwIfExecutionAborted();
    auditEvent('setback', 'prince-ali-jail-food-unavailable', {
        severity: 'warning', message: error instanceof Error ? error.message : String(error),
        next: 'use carried food or recover health away from the jail',
    });
}

async function gatherJailFood(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const carried = () => sdk.getInventory().filter(jailFood).length;
    const reserve = 8;
    if (carried() >= reserve) return;
    questPhase('prince-ali-jail-food', 'Picking cabbages for the jail approach');
    await prepareQuestStep(ctx, { keep, slots: reserve - carried() });
    await travel(ctx, 3053, 3295, 2);
    for (let attempt = 0; attempt < 36 && carried() < reserve; attempt++) {
        const cabbage = (await sdk.scanNearbyLocs(12)).filter(loc => loc.id === 1161 && loc.reachable !== false)
            .sort((a, b) => a.distance - b.distance)[0];
        if (cabbage) await bot.interactLoc(cabbage, /^pick$/i);
        await sdk.waitForTicks(2);
    }
    if (carried() < reserve) throw new Error('Could not gather enough food for the jail approach.');
}

async function approachJail(ctx: QuestContext, refillFood = false) {
    const { sdk } = ctx;
    await recoverNearJail(ctx, !insideJail(ctx), refillFood);
    if (insideJail(ctx)) return;
    const player = sdk.getState()?.player;
    if (player && (player.worldX < 3120 || player.worldZ < 3254)) await travel(ctx, 3120, 3260, 1);
    await travel(ctx, 3130, 3254, 0);
}

async function secureJail(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    await approachJail(ctx);
    if (insideJail(ctx)) return;
    await walk(ctx, 3128, 3248, 0);
    await walk(ctx, 3128, 3245, 0);
    const door = (await sdk.scanNearbyLocs(8)).find(loc => loc.x === 3128 && loc.z === 3247 &&
        loc.optionsWithIndex.some(option => /^close$/i.test(option.text)));
    if (door) await bot.interactLoc(door, /^close$/i);
    await walk(ctx, 3125, 3246, 0);
}

async function retryJailConversation(ctx: QuestContext, refillFood = false) {
    const player = ctx.sdk.getState()?.player;
    if (!player?.combat.inCombat) return;
    questPhase('prince-ali-jail-reset', 'Breaking off from the jail guards before trying the conversation again');
    await travel(ctx, 3110, 3264, 2);
    await ctx.sdk.waitForCondition(state => !!state.player && !state.player.combat.inCombat && !state.player.isDead, 12_000);
    await recoverNearJail(ctx, true, refillFood);
}

async function reachKeli(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    for (let attempt = 0; attempt < 4; attempt++) {
        const target = sdk.findNearbyNpc(/^lady keli$/i);
        if (target?.reachable) return;
        const door = (await sdk.scanNearbyLocs(8)).find(loc => loc.x === 3128 && loc.z === 3247 &&
            loc.optionsWithIndex.some(option => /^open$/i.test(option.text)));
        if (door) await bot.interactLoc(door, /^open$/i);
        else if (target) await walk(ctx, 3128, inJail(target.x, target.z) ? 3245 : 3248, 0);
        await sdk.waitForTicks(3);
    }
    throw new Error('Could not reach Lady Keli through the jail entrance.');
}

await runToolkitQuest('Prince Ali Rescue', princeAliJournal, async ctx => {
    const { bot, sdk } = ctx;
    const player = sdk.getState()?.player;
    if (!player || player.maxHp < princeAliMinHitpoints) {
        const label = `Prince Ali Rescue requires ${princeAliMinHitpoints} base Hitpoints for the jail guards`;
        questPhase('prince-ali-hitpoints-required', { required: princeAliMinHitpoints, actual: player?.maxHp }, label);
        throw new Error(`${label} (current base level: ${player?.maxHp ?? 'unknown'}).`);
    }
    const journalPage = () => toolkitJournal(ctx, princeAliJournal, princeAliTitle);
    const saved = /return to Hassan to claim my reward/i;
    const got = (id: number) => sdk.getInventory().find(item => item.id === id);
    const bank = { keep, beforeBank: () => leaveCell(ctx) };
    await recoverNearJail(ctx);
    let text = await journalPage();
    if (!saved.test(text)) {
        if (!text) {
            questPhase('prince-ali-start', 'Offering to help Hassan in Al Kharid');
            await hassan(ctx, [/can i help you.*help here in the desert/i]);
        }
        if (!text || /go and speak to Osman/i.test(text)) {
            questPhase('prince-ali-osman', 'Getting the escape plan from Osman');
            await talkAt(ctx, 3286, 3180, /^osman$/i, [/what is the second thing you need/i, /okay, i better go find some things/i]);
        }
        text = await journalPage();
        questPhase('prince-ali-disguise', 'Preparing the wig, skirt and skin paste for Prince Ali');
        await prepareQuestStep(ctx, { ...bank, withdraw: [blondWig, paste, key, print] });
        if (!got(blondWig.id)) {
            await prepareQuestStep(ctx, { ...bank, withdraw: [wig, supplies.dye] });
            if (!got(wig.id)) {
                const balls = () => sdk.countInventoryItems(/^ball of wool$/i);
                const raw = () => sdk.countInventoryItems(/^wool$/i);
                const shears = /^shears$/i;
                const count = supplies.wool.count;
                await prepareQuestStep(ctx, { ...bank, slots: Math.max(0, count - balls()), withdraw: [supplies.wool] });
                if (balls() + raw() < count) {
                    questPhase('prince-ali-shear-wool', 'Gathering wool for Ned’s wig');
                    await prepareQuestStep(ctx, {
                        ...bank, slots: count - balls() - raw() + Number(!sdk.findInventoryItem(shears)),
                        withdraw: [{ name: 'Wool', count: count - balls() }, { name: 'Shears', count: 1 }],
                    });
                    if (balls() + raw() < count) {
                        if (!sdk.findInventoryItem(shears)) await groundItem(ctx, shears, 3152, 3306);
                        await collectWool(ctx, count);
                    }
                }
                if (balls() < count) {
                    questPhase('prince-ali-spin-wool', 'Spinning wool for Ned’s wig');
                    await spinWool(ctx, count);
                }
                questPhase('prince-ali-make-wig', 'Bringing three balls of wool to Ned');
                // The spinning wheel is upstairs. Route to ground level and through Ned’s door.
                await travel(ctx, 3101, 3258, 0);
                await talk(ctx, /^ned$/i, [/could you make other things from wool/i,
                    /how about some sort of wig/i, /please, make me a wig/i]);
                if (!got(wig.id)) throw new Error('Ned did not give the plain wig.');
            }
            if (!sdk.findInventoryItem(/^yellow dye$/i)) {
                questPhase('prince-ali-yellow-dye', 'Collecting onions and making yellow dye with Aggie');
                const onions = () => sdk.countInventoryItems(/^onion$/i);
                const coins = () => sdk.countInventoryItems(/^coins$/i);
                await prepareQuestStep(ctx, {
                    ...bank, slots: Math.max(0, 2 - onions()) + Number(!coins()),
                    withdraw: [{ name: 'Onion', count: 2 }, { name: 'Coins', count: 5 }],
                });
                await ensureQuestCoins(ctx, 5, bank);
                if (onions() < 2) {
                    await walk(ctx, 3188, 3267);
                    for (let attempt = 0; attempt < 12 && onions() < 2; attempt++) {
                        const plant = (await sdk.scanNearbyLocs(10)).find(loc => /^onion$/i.test(loc.name) &&
                            loc.optionsWithIndex.some(option => /^pick$/i.test(option.text)));
                        if (plant) await bot.interactLoc(plant, /^pick$/i);
                        await sdk.waitForTicks(3);
                    }
                    if (onions() < 2) throw new Error('Could not collect two onions for Aggie.');
                }
                await talkAt(ctx, 3086, 3259, /^aggie$/i, [/can you make dyes/i, /what do you need to make yellow dye/i,
                    /make me some yellow dye/i], 10_000);
            }
            const plain = got(wig.id);
            const dye = sdk.findInventoryItem(/^yellow dye$/i);
            if (!plain) throw new Error('Ned’s plain wig is missing.');
            if (!dye) throw new Error('Aggie did not give the yellow dye.');
            const used = await sdk.sendUseItemOnItem(dye.slot, plain.slot);
            if (!used.success) throw new Error(used.message);
            await sdk.waitForCondition(() => !!got(blondWig.id), 8_000);
        }
        if (!got(paste.id)) {
            await collectPasteIngredients(ctx, bank);
            questPhase('prince-ali-mix-paste', 'Bringing the skin paste ingredients to Aggie');
            await talkAt(ctx, 3086, 3259, /^aggie$/i, [/could you think of a way to make skin paste/i, /yes please.*mix me some skin paste/i]);
            if (!got(paste.id)) throw new Error('Aggie did not give the skin paste.');
        }
        const pinkSkirt = /^pink skirt$/i;
        if (sdk.findEquipmentItem(pinkSkirt) && !sdk.findInventoryItem(pinkSkirt)) {
            await prepareQuestStep(ctx, { ...bank, slots: 1 });
            const action = await bot.unequipItem(pinkSkirt);
            if (!action.success) throw new Error(action.message);
            await sdk.waitForCondition(() => !!sdk.findInventoryItem(pinkSkirt), 8_000);
        }
        await collectPrinceSupply(ctx, 'skirt', bank);

        if (!got(key.id)) {
            questPhase('prince-ali-copy-key', 'Checking with Leela for the prince’s cell key');
            await ensureQuestCoins(ctx, 15, bank);
            await prepareQuestStep(ctx, { ...bank, slots: 1 });
            await leela(ctx);
            if (!got(key.id)) {
                if (!got(print.id)) {
                    questPhase('prince-ali-key-imprint', 'Taking an impression of Lady Keli’s key');
                    await collectSoftClay(ctx, bank);
                    await gatherJailFood(ctx);
                    for (let attempt = 0; attempt < 3 && !got(print.id); attempt++) {
                        if (attempt > 0) await retryJailConversation(ctx);
                        await secureJail(ctx);
                        await reachKeli(ctx);
                        await talk(ctx, /^lady keli$/i, [/you are famous in runescape/i, /what is your latest plan/i,
                            /can you be sure they will not try/i, /could i see the key please/i, /could i touch the key/i], 32);
                    }
                    if (!got(print.id)) throw new Error('Lady Keli did not give a chance to take the key impression.');
                }
                await collectBronzeBar(ctx, bank);
                questPhase('prince-ali-cast-key', 'Having Osman make the key from the impression');
                await talkAt(ctx, 3286, 3180, /^osman$/i, [/thank you\. i will try to find the other items/i]);
                if (got(print.id)) throw new Error('Osman did not take the key impression.');
                await leela(ctx);
            }
            if (!got(key.id)) throw new Error('Leela did not provide the prince’s cell key.');
        }
        text = await journalPage();
        if (!princeAliGuardReady.test(text) && !princeAliGuardDrunk.test(text)) {
            await leela(ctx);
            text = await journalPage();
        }

        const keli = /^lady keli$/i;
        const drinkNeeded = !princeAliGuardDrunk.test(text);
        if (drinkNeeded) {
            let prepared = false;
            text = await distractJoe(ctx, bank, async () => {
                await leaveCell(ctx);
                if (!prepared) {
                    await collectPrinceSupply(ctx, 'rope', bank);
                    await gatherJailFood(ctx).catch(reportJailFoodSetback);
                    prepared = true;
                }
                await approachJail(ctx, true);
                await isolateJoeFromGuards(ctx);
            }, () => retryJailConversation(ctx, true), async () => {
                await leaveCell(ctx);
                await leela(ctx);
            });
        } else if (!inCell(ctx)) {
            await collectPrinceSupply(ctx, 'rope', bank);
            await gatherJailFood(ctx);
            await recoverNearJail(ctx, !insideJail(ctx));
        }

        if (!inCell(ctx)) {
            await secureJail(ctx);
            if (!/I can now free Prince Ali/i.test(text) || sdk.findNearbyNpc(keli)) {
                questPhase('prince-ali-tie-keli', 'Tying up Lady Keli before opening the cell');
                await sdk.waitForCondition(state => state.nearbyNpcs.some(npc => keli.test(npc.name)), 30_000);
                await reachKeli(ctx);
                const tied = await bot.useItemOnNpc(/^rope$/i, keli);
                if (!tied.success && !sdk.getDialog()?.isOpen) throw new Error(tied.message);
                await continueDialog(ctx);
            }
        }
        questPhase('prince-ali-free', 'Unlocking the cell and giving Prince Ali his disguise');
        if (!inCell(ctx)) {
            await secureJail(ctx);
            await walk(ctx, 3123, 3244, 0);
            const carried = got(key.id);
            if (!carried) throw new Error('The key to Prince Ali’s cell is missing.');
            await bot.useItemOnLoc(carried, await toolkitLoc(ctx, 3123, 3243, [2881]));
            await sdk.waitForCondition(() => inCell(ctx), 10_000);
        }
        await sdk.waitForCondition(state => state.nearbyNpcs.some(npc => npc.id === 920), 60_000);
        await talk(ctx, /^prince ali$/i, []);
        if (!saved.test(await journalPage())) throw new Error('The journal did not confirm Prince Ali’s escape.');
    }

    await leaveCell(ctx);
    questPhase('prince-ali-reward', 'Reporting Prince Ali’s escape to Hassan');
    await hassan(ctx);
}, null);
