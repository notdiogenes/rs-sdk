import { hostedBotName } from '../../hosted-bot';
import { changeFloor, continueDialog, itemNamed, lootFromNpc, prepareQuestStep, questPhase, talkAt, talkToReldo, walk, type QuestContext } from './shared';
import { runToolkitQuest, toolkitFight, toolkitJournal, toolkitLoc, toolkitSupplies } from './toolkit-quest';

// Both gang routes and meeting points are adapted from the Stun Toolkit's q-shield-of-arrav.ts.
const journal = 7345;
const items = { book: 757, key: 759, report: 761, phoenixHalf: 763, blackArmHalf: 765, crossbow: 767, certificate: 769 };
const keep = /^(coins|the shield of arrav|intelligence report|key|broken shield|phoenix crossbow|certificate|.* sword|.* scimitar|lobster|swordfish|shark|salmon|trout|tuna)$/i;
const katrineChoices = [/i.ve heard you.re the black arm gang/i, /i.d rather not reveal my sources/i,
    /i want to become a member of your gang/i, /you can give me a try can.t you/i, /ok, no problem/i];
const meet = [3189, 3384] as const;
const palace = [3222, 3473] as const;
const count = ({ sdk }: QuestContext, id: number) => sdk.getInventory().filter(item => item.id === id).reduce((total, item) => total + item.count, 0);
const underground = ({ sdk }: QuestContext) => (sdk.getState()?.player?.worldZ ?? 0) >= 9760;

async function leaveHideout(ctx: QuestContext) {
    if (!underground(ctx)) return;
    const { bot, sdk } = ctx;
    if ((sdk.getState()?.player?.worldZ ?? 9780) <= 9779) {
        await walk(ctx, 3247, 9778, 1);
        await bot.interactLoc(await toolkitLoc(ctx, 3247, 9779, [2397]));
        await sdk.waitForCondition(state => (state.player?.worldZ ?? 0) >= 9780, 8000);
    }
    await walk(ctx, 3244, 9783, 2);
    await bot.interactLoc(await toolkitLoc(ctx, 3244, 9783, [2405]));
    await sdk.waitForCondition(() => !underground(ctx), 8000);
}

async function enterHideout(ctx: QuestContext) {
    if (underground(ctx)) return;
    await walk(ctx, 3244, 3383, 2);
    await ctx.bot.interactLoc(await toolkitLoc(ctx, 3244, 3383, [1754]));
    await ctx.sdk.waitForCondition(() => underground(ctx), 8000);
}

async function takeHalf(ctx: QuestContext, x: number, z: number, closed: number, open: number, item: number, op: number) {
    const { bot, sdk } = ctx;
    await walk(ctx, x, z + 1, 1);
    for (let attempt = 0; attempt < 4; attempt++) {
        let loc = await toolkitLoc(ctx, x, z, [closed, open]);
        if (loc.id === closed) {
            await bot.interactLoc(loc);
            await sdk.waitForTicks(2);
            loc = await toolkitLoc(ctx, x, z, [closed, open]);
        }
        if (loc.id !== open) continue;
        await bot.interactLoc(loc, op);
        await continueDialog(ctx);
        if (count(ctx, item)) return;
    }
    throw new Error('Could not retrieve the gang’s half of the Shield of Arrav.');
}

async function tradeQuestItems(ctx: QuestContext, partner: RegExp, to: readonly [number, number],
    give: { id: number; count: number }[], want: { id: number; count: number }[]) {
    const { bot, sdk } = ctx;
    const playerLabel = partner.source.slice(1, -1);
    const itemsToGive = give.map(spec => {
        const item = sdk.getInventory().find(entry => entry.id === spec.id);
        if (!item || sdk.getInventory().some(entry => entry.name === item.name && entry.id !== item.id)) {
            throw new Error('The quest trade cannot identify the outbound item uniquely.');
        }
        return { item: itemNamed(item.name), amount: spec.count };
    });
    await walk(ctx, ...to, 1);
    questPhase('arrav-wait-for-partner', { partner: playerLabel, x: to[0], z: to[1] }, `Waiting for ${playerLabel} at the trade meeting point`);
    try {
        await sdk.waitForCondition(state => state.nearbyPlayers.some(player => partner.test(player.name)), 360_000);
    } catch (error) {
        if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
        throw new Error(`${playerLabel} did not arrive at the Shield of Arrav trade meeting point. Resume both partners to continue.`, { cause: error });
    }
    questPhase('arrav-trade', { partner: playerLabel }, `Trading quest items with ${playerLabel}`);
    const result = await bot.trade(partner, {
        give: itemsToGive,
        accept: offer => offer.every(item => want.some(expected => item.id === expected.id)) &&
            want.every(expected => offer.filter(item => item.id === expected.id).reduce((sum, item) => sum + item.count, 0) === expected.count),
        retryOnBusy: true, requestTimeout: 45_000, timeout: 45_000,
    });
    if (!result.success) throw new Error(`Could not complete the quest trade with ${playerLabel}: ${result.message}`);
}

async function phoenix(ctx: QuestContext, partner: RegExp, text: string) {
    const { bot, sdk } = ctx;
    const has = (id: number) => count(ctx, id) > 0;
    if (has(items.certificate)) return;
    if (!has(items.key)) await prepareQuestStep(ctx, { keep, beforeBank: () => leaveHideout(ctx), withdraw: [{ name: 'Weapon store key', id: items.key, count: 1 }] });
    if (!has(items.key)) {
        if (!/Baraek told me|I spoke to Straven/i.test(text)) {
            await leaveHideout(ctx);
            questPhase('arrav-phoenix-start', 'Finding the Shield of Arrav book and the Phoenix Gang hideout');
            if (!/Reldo told me that the fur trader/i.test(text)) {
                if (!has(items.book) && !/I read about a valuable shield/i.test(text)) {
                    await prepareQuestStep(ctx, { keep, slots: 1 });
                    if (!/Reldo says there is a quest/i.test(text)) await talkToReldo(ctx, [/i.m in search of a quest/i]);
                    await walk(ctx, 3212, 3493, 1);
                    await bot.interactLoc(await toolkitLoc(ctx, 3212, 3493, [2402]), 2);
                    await continueDialog(ctx);
                    await sdk.waitForCondition(() => has(items.book), 8000);
                }
                const book = sdk.getInventory().find(item => item.id === items.book);
                if (book) {
                    const opened = await sdk.sendUseItem(book.slot, 1);
                    if (!opened.success) throw new Error(opened.message);
                    await sdk.waitForCondition(state => !!state.interface?.isOpen, 8000);
                    await bot.closeInterface();
                }
                await talkToReldo(ctx);
            }
            await toolkitSupplies(ctx, [{ name: 'Coins', count: 20, stackable: true }], { keep });
            await talkAt(ctx, 3218, 3435, /^baraek$/i, [/where i can find the phoenix gang/i, /have 20 gold coins/i]);
        }
        questPhase('arrav-report', 'Obtaining Jonny the Beard’s intelligence report');
        await leaveHideout(ctx);
        await prepareQuestStep(ctx, { keep, slots: Number(!has(items.report)) });
        await lootFromNpc(ctx, /^intelligence report$/i, /^jonny the beard$/i, 3223, 3395);
        await enterHideout(ctx);
        for (let attempt = 0; attempt < 3 && !has(items.key); attempt++) {
            await talkAt(ctx, 3246, 9780, /^straven$/i, [/i know who you are/i, /i.d like to offer you my services/i], 6000);
        }
        if (!has(items.key)) throw new Error('Straven did not give the Phoenix Gang store key.');
    }

    if (!has(items.phoenixHalf)) {
        questPhase('arrav-phoenix-half', 'Recovering the Phoenix Gang’s shield half from its chest');
        await enterHideout(ctx);
        if ((sdk.getState()?.player?.worldZ ?? 9780) >= 9780) {
            await walk(ctx, 3247, 9780, 1);
            await bot.interactLoc(await toolkitLoc(ctx, 3247, 9779, [2397]));
            await sdk.waitForCondition(state => (state.player?.worldZ ?? 9780) <= 9779, 8000);
        }
        await takeHalf(ctx, 3235, 9761, 2403, 2404, items.phoenixHalf, 1);
    }
    await leaveHideout(ctx);
    const inStore = () => {
        const p = sdk.getState()?.player;
        return !!p && p.worldX >= 3242 && p.worldX <= 3253 && p.worldZ >= 3380 && p.worldZ <= 3385;
    };
    if (count(ctx, items.crossbow) < 2) {
        questPhase('arrav-crossbows', 'Collecting two crossbows from the Phoenix Gang weapons store');
        await prepareQuestStep(ctx, { keep, slots: 2 - count(ctx, items.crossbow) });
        if (sdk.getState()?.player?.level === 0) {
            if (!inStore()) {
                await walk(ctx, 3251, 3386, 0);
                const weaponKey = sdk.getInventory().find(item => item.id === items.key);
                if (!weaponKey) throw new Error('The Phoenix Gang store key is missing.');
                await bot.useItemOnLoc(weaponKey, await toolkitLoc(ctx, 3251, 3385, [2398]));
                await sdk.waitForCondition(inStore, 8000);
            }
            await changeFloor(ctx, 'up', 3252, 3384, 2);
        }
        await walk(ctx, 3246, 3384, 2);
        const guard = sdk.getNearbyNpcs().find(npc => npc.id === 643);
        if (guard) await toolkitFight(ctx, guard);
        for (let attempt = 0; attempt < 18 && count(ctx, items.crossbow) < 2; attempt++) {
            const drop = (await sdk.scanGroundItems(12)).find(item => item.id === items.crossbow && item.reachable !== false);
            if (drop) await bot.pickupItem(drop);
            else await sdk.waitForTicks(4);
        }
        if (count(ctx, items.crossbow) < 2) throw new Error('Could not collect two Phoenix crossbows.');
    }
    if (inStore()) {
        if (sdk.getState()?.player?.level === 1) {
            await walk(ctx, 3252, 3384, 2);
            await changeFloor(ctx, 'down', 3252, 3384, 2);
        }
        await bot.interactLoc(await toolkitLoc(ctx, 3251, 3385, [2398]));
        await sdk.waitForCondition(() => !inStore(), 8000);
    }
    questPhase('arrav-phoenix-trade', 'Meeting the Black Arm partner to hand over two crossbows and a shield half');
    await tradeQuestItems(ctx, partner, meet, [{ id: items.crossbow, count: 2 }, { id: items.phoenixHalf, count: 1 }], []);
    questPhase('arrav-await-certificate', 'Meeting the Black Arm partner for a certificate at Varrock Palace');
    await tradeQuestItems(ctx, partner, palace, [], [{ id: items.certificate, count: 1 }]);
}

async function blackArm(ctx: QuestContext, partner: RegExp, text: string) {
    const { bot, sdk } = ctx;
    const has = (id: number) => count(ctx, id) > 0;
    if (!has(items.certificate)) {
        const joined = /allowed me to join the Black Arm Gang/i.test(text);
        if (!joined) {
            questPhase('arrav-black-arm-start', 'Meeting the Tramp and Katrine about the Black Arm Gang');
            if (!/location of the Black Arm Gang HQ|speak to their leader, Katrine|I spoke to Katrine/i.test(text)) {
                await talkAt(ctx, 3208, 3391, /^tramp$/i, [/is there anything down this alleyway/i, /do you think they would let me join/i]);
            }
            await talkAt(ctx, 3186, 3385, /^katrine$/i, katrineChoices);
        }
        if (!has(items.phoenixHalf)) {
            questPhase('arrav-black-arm-trade', 'Waiting for the Phoenix partner’s crossbows and shield half');
            await prepareQuestStep(ctx, { keep, slots: 4 });
            await tradeQuestItems(ctx, partner, meet, [], [{ id: items.crossbow, count: 2 }, { id: items.phoenixHalf, count: 1 }]);
        }
        if (!joined && count(ctx, items.crossbow) >= 2) {
            questPhase('arrav-katrine', 'Handing Katrine the two Phoenix crossbows');
            await talkAt(ctx, 3186, 3385, /^katrine$/i, katrineChoices);
            if (count(ctx, items.crossbow) >= 2) throw new Error('Katrine did not accept the crossbows.');
        }
        if (!has(items.blackArmHalf)) {
            questPhase('arrav-black-arm-half', 'Searching the Black Arm Gang’s cupboard for the other half');
            if (sdk.getState()?.player?.level === 0) {
                await walk(ctx, 3188, 3389, 2);
                await changeFloor(ctx, 'up', 3188, 3389, 2);
            }
            await takeHalf(ctx, 3188, 3385, 2400, 2401, items.blackArmHalf, 2);
        }
        if (sdk.getState()?.player?.level === 1) {
            await walk(ctx, 3188, 3390, 2);
            await changeFloor(ctx, 'down', 3188, 3390, 2);
        }
        questPhase('arrav-curator', 'Taking both shield halves to the Varrock Museum curator');
        await talkAt(ctx, 3254, 3447, /^(?:museum )?curator(?: haig halen)?$/i, []);
        await sdk.waitForCondition(() => count(ctx, items.certificate) >= 2, 8000);
    }
    if (count(ctx, items.certificate) >= 2) {
        questPhase('arrav-send-certificate', 'Giving the Phoenix partner a certificate at Varrock Palace');
        await tradeQuestItems(ctx, partner, palace, [{ id: items.certificate, count: 1 }], []);
    }
}

await runToolkitQuest('Shield of Arrav', journal, async ctx => {
    const name = process.env.RS_ACTIVITY_ARRAV_PARTNER;
    if (!name || !hostedBotName.test(name)) {
        throw new Error('Set Partner bot on the Shield of Arrav plan step. Use the opposite gang on that bot’s plan.');
    }
    const self = ctx.sdk.getState()?.player?.name;
    if (self && self.toLowerCase() === name.toLowerCase()) throw new Error('Shield of Arrav requires a different account as the partner.');
    const partner = itemNamed(name);
    const text = await toolkitJournal(ctx, journal, /^shield of arrav$/i);
    const black = process.env.RS_ACTIVITY_ARRAV_BLACK_ARM === '1';
    if ((black && /allowed me to join the Phoenix Gang/i.test(text)) || (!black && /allowed me to join the Black Arm Gang/i.test(text))) {
        throw new Error('The selected gang does not match the gang recorded in your Shield of Arrav journal.');
    }
    if (black) await blackArm(ctx, partner, text);
    else await phoenix(ctx, partner, text);
    questPhase('arrav-claim', 'Claiming the Shield of Arrav reward from King Roald');
    await talkAt(ctx, 3222, 3476, /^king roald$/i, []);
});
