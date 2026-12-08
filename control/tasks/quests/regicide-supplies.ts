import { auditEvent } from '../../../sdk/audit-trace';
import { ensureQuestCoins } from './quest-world-supplies';
import { questSkill } from './quest-combat';
import { itemNamed, makeQuestBankSpace, openNearestQuestBank, prepareQuestStep, travel, type QuestContext } from './shared';
import { act, forestWalk, itemCount, phase, useLoc } from './regicide-route';
import { food, held, makeRoom, position, requireArdougneBankAccess, requireEffect, worn, type Tile } from './underground-pass-route';
import { equip, keepPassTravelItem, kit, prepareUndergroundPass } from './underground-pass-supplies';

export const items = {
    summons: 3206, letter: 3207, pendant: 3208, sulphur: 3209, limestone: 3211, quicklime: 3213,
    quicklimePot: 3214, sulphurPot: 3215, barrel: 3216, sealedBarrel: 3218, fusedBarrel: 3219,
    tar: 3220, naphtha: 3221, sulphurMix: 3222, limeMix: 3223, cloth: 3224, rawRabbit: 3226,
    rabbit: 3228, book: 3230, wool: 1759, coal: 453, pestle: 233, pot: 1931, gloves: 1059, pickaxe: 1265,
} as const;
const questItems = new Set<number>(Object.values(items).filter(id => id >= 3206));
const poisonDoses = new Map([[179, 1], [177, 2], [175, 3], [2446, 4], [185, 1], [183, 2], [181, 3], [2448, 4]]);
const bank = [2615, 3332] as const;
const aemad = { tile: [2613, 3294] as Tile, npc: /^Aemad$|^Kortan$/i };
const jatix = { tile: [2899, 3427] as Tile, npc: /^Jatix$/i };
const antipoisonSpawn: Tile = [2467, 3177];
const stillCoal = 9;

export function anyHeld(ctx: QuestContext, ...ids: number[]) {
    return ids.some(id => held(ctx, id));
}

export function hasLime(ctx: QuestContext) {
    return anyHeld(ctx, items.quicklimePot, items.limeMix, items.sealedBarrel, items.fusedBarrel);
}

export function hasSulphur(ctx: QuestContext) {
    return anyHeld(ctx, items.sulphurPot, items.sulphurMix, items.sealedBarrel, items.fusedBarrel);
}

export function hasDistillate(ctx: QuestContext) {
    return anyHeld(ctx, items.naphtha, items.sulphurMix, items.limeMix, items.sealedBarrel, items.fusedBarrel);
}

const handProtection = (ctx: QuestContext) => ctx.sdk.getEquipment().some(item => item.slot === 9);
const doses = (ctx: QuestContext) => ctx.sdk.getInventory().reduce((sum, item) => sum + (poisonDoses.get(item.id) ?? 0), 0);

function surfaceKeep(ctx: QuestContext, travelKit: boolean) {
    const protectedItems = ctx.sdk.getInventory().filter(item => questItems.has(item.id) || poisonDoses.has(item.id) ||
        item.id === items.wool || (travelKit && keepPassTravelItem(item, false)));
    return protectedItems.length ? new RegExp(protectedItems.map(item => itemNamed(item.name).source).join('|'), 'i') : undefined;
}

export async function packRegicideJourney(ctx: QuestContext, freeSlots = 4) {
    const { bot, sdk } = ctx;
    const banked: { id: number; count: number }[] = [];
    if (28 - sdk.getInventory().length >= freeSlots) return banked;
    requireArdougneBankAccess(ctx);
    await openNearestQuestBank(ctx);
    try {
        await sdk.waitForTicks(2);
        const before = sdk.getInventory();
        const bankBefore = new Map(sdk.getBankItems().map(item => [item.id, item.count]));
        await makeQuestBankSpace(ctx, freeSlots, surfaceKeep(ctx, true), undefined, item => item.id === kit.coins ||
            (food.test(item.name) && sdk.getInventory().filter(entry => food.test(entry.name)).length > 8));
        for (const id of new Set(before.map(item => item.id))) {
            const count = before.filter(item => item.id === id).reduce((total, item) => total + item.count, 0) - itemCount(ctx, id);
            if (count > 0) banked.push({ id, count });
        }
        const observed = await sdk.waitForCondition(() => sdk.isBankOpen() && banked.every(({ id, count }) =>
            sdk.getBankItems().find(item => item.id === id)?.count === (bankBefore.get(id) ?? 0) + count), 6_000);
        requireEffect(observed, 'The bank did not receive the items removed from the backpack.');
        return banked;
    } finally {
        const closed = await bot.closeBank();
        requireEffect(closed.success, closed.message);
    }
}

function surfaceSupplies(ctx: QuestContext, supplies: readonly { id: number; name: string; count: number }[], slots = 0, travelKit = false) {
    return prepareQuestStep(ctx, { bank: travelKit ? 'nearest' : bank, slots, keep: surfaceKeep(ctx, travelKit),
        withdraw: supplies });
}

async function buy(ctx: QuestContext, source: typeof aemad, id: number, target: number) {
    const qty = () => itemCount(ctx, id);
    let misses = 0;
    while (qty() < target) {
        await travel(ctx, ...source.tile, 3);
        const opened = await ctx.bot.openShop(source.npc);
        requireEffect(opened.success, opened.message);
        let price: number | undefined;
        try {
            const stock = ctx.sdk.getState()?.shop.shopItems.find(item => item.id === id);
            if (stock?.count) {
                const amount = Math.min(target - qty(), stock.count);
                price = Math.max(1, Math.ceil(stock.buyPrice * amount * 1.1));
                if (itemCount(ctx, 995) >= price) {
                    const before = qty();
                    const result = await ctx.bot.buyFromShop(stock, amount);
                    if (qty() === before) await ctx.sdk.waitForTicks(3);
                    auditEvent('check', 'regicide-shop-supply', { id, before, bought: qty() - before, outstanding: target - qty(), result });
                    misses = qty() > before ? 0 : misses + 1;
                    requireEffect(misses < 3, `The shop did not provide item ${id} after three attempts. ${result.message}`);
                    continue;
                }
            }
        } finally {
            await ctx.bot.closeShop();
        }
        if (price) {
            await ensureQuestCoins(ctx, price, { bank }, [[2614, 3318], [2567, 3384]], { revisitSources: true });
        } else {
            requireEffect(++misses < 12, `The shop did not restock required item ${id}.`);
            phase(ctx, 'restock', `Waiting for ${id} to restock`, { item: id, outstanding: target - qty(), source: source.tile });
            await ctx.sdk.waitForTicks(20);
        }
    }
}

export async function pickupRegicideItem(ctx: QuestContext, id: number, x: number, z: number, radius = 1) {
    const before = itemCount(ctx, id);
    const ground = (await ctx.sdk.scanGroundItems(12)).find(item => item.id === id &&
        Math.max(Math.abs(item.x - x), Math.abs(item.z - z)) <= radius);
    return !!ground && await act(ctx, 'pick-up-item', { id, x: ground.x, z: ground.z, before },
        () => ctx.sdk.sendPickup(ground.x, ground.z, id), () => itemCount(ctx, id) > before, { timeout: 5_000 });
}

async function groundSupply(ctx: QuestContext, id: number, tile: Tile, count = 1) {
    const supplied = () => itemCount(ctx, id) + Number(worn(ctx, id)) >= count;
    if (supplied()) return;
    await travel(ctx, ...tile, 1);
    while (!supplied()) {
        if (await pickupRegicideItem(ctx, id, ...tile, 0)) continue;
        phase(ctx, 'wait-supply', `Waiting for item ${id} to respawn`, { id, tile, count, carried: itemCount(ctx, id) });
        position(ctx);
        await ctx.sdk.waitForTicks(10);
    }
}

export async function prepareJourney(ctx: QuestContext, needCloth: boolean) {
    requireArdougneBankAccess(ctx);
    requireEffect(questSkill(ctx, 'Ranged') >= 25 && questSkill(ctx, 'Thieving') >= 50,
        'This route through the completed Underground Pass needs 25 Ranged and 50 Thieving.');
    const wool = needCloth && !anyHeld(ctx, items.cloth, items.fusedBarrel);
    const woolDeficit = wool ? Math.max(0, 4 - itemCount(ctx, items.wool)) : 0;
    const supplies = [
        ...(woolDeficit ? [{ id: items.wool, name: 'Ball of wool', count: 4 }] : []),
        ...(doses(ctx) < 3 ? [{ id: 2446, name: 'Antipoison(4)', count: 1 }, { id: 175, name: 'Antipoison(3)', count: 1 }] : []),
    ];
    if (supplies.length) await surfaceSupplies(ctx, supplies, Math.max(woolDeficit, doses(ctx) < 3 ? 1 : 0), true);
    if (wool && itemCount(ctx, items.wool) < 4) await buy(ctx, aemad, items.wool, 4);
    if (doses(ctx) < 3) {
        const deficit = 3 - doses(ctx);
        await surfaceSupplies(ctx, [], deficit, true);
        await groundSupply(ctx, 179, antipoisonSpawn, itemCount(ctx, 179) + deficit);
    }
    await prepareUndergroundPass(ctx, {
        meals: 8, preserve: [...questItems, ...poisonDoses.keys(), items.wool], includeBucket: false,
        bankSpareCoins: true, pack: () => packRegicideJourney(ctx),
    });
}

async function mine(ctx: QuestContext, id: number, target: number, tile: Tile, rocks: readonly number[], level: number) {
    if (itemCount(ctx, id) >= target) return;
    requireEffect(questSkill(ctx, 'Mining') >= level, `Mining item ${id} needs level ${level}.`);
    if (!held(ctx, items.pickaxe) && !worn(ctx, items.pickaxe) && !ctx.sdk.findInventoryItem(/pickaxe$/i)) {
        await groundSupply(ctx, items.pickaxe, [2963, 3216]);
    }
    await travel(ctx, ...tile, 2);
    while (itemCount(ctx, id) < target) {
        const before = itemCount(ctx, id);
        const rock = (await ctx.sdk.scanNearbyLocs(10)).find(entry => rocks.includes(entry.id) && entry.reachable !== false);
        phase(ctx, 'mine-supply', `Mining quest supplies (${before}/${target})`, { id, before, target, tile });
        if (rock) {
            const result = await ctx.bot.mineRock(rock);
            auditEvent('check', 'regicide-mined-supply', { id, before, obtained: itemCount(ctx, id) - before, target, result });
        } else await ctx.sdk.waitForTicks(6);
        requireEffect(ctx.sdk.getInventory().length < 28 || itemCount(ctx, id) >= target, `The backpack is full while mining item ${id}.`);
    }
}

export async function prepareCrafting(ctx: QuestContext) {
    const needsLime = !hasLime(ctx);
    const needsPestle = needsLime || !hasSulphur(ctx);
    const needsCoal = !hasDistillate(ctx);
    const supplies = [
        ...(needsCoal ? [{ id: items.coal, name: 'Coal', count: stillCoal }] : []),
        ...(needsPestle ? [{ id: items.pestle, name: 'Pestle and mortar', count: 1 }] : []),
        ...(needsLime ? [{ id: items.pot, name: 'Pot', count: 1 }] : []),
        ...(needsLime && !held(ctx, items.quicklime) ? [{ id: items.limestone, name: 'Limestone', count: 1 }] : []),
        ...(needsLime && !handProtection(ctx) ? [{ id: items.gloves, name: 'Leather gloves', count: 1 }] : []),
    ];
    const slots = supplies.reduce((total, supply) => total + Math.max(0, supply.count - itemCount(ctx, supply.id)), 1);
    if (supplies.length) await surfaceSupplies(ctx, supplies, slots);
    if (needsPestle && !held(ctx, items.pestle)) await buy(ctx, jatix, items.pestle, 1);
    if (needsLime && !held(ctx, items.pot)) await groundSupply(ctx, items.pot, [3074, 3431]);
    if (needsLime && !handProtection(ctx)) {
        await groundSupply(ctx, items.gloves, [3097, 3486]);
        await equip(ctx, items.gloves);
    }
    if (needsLime && !held(ctx, items.quicklime)) await mine(ctx, items.limestone, 1, [3372, 3499], [4027, 4028, 4029], 10);
    if (needsCoal) await mine(ctx, items.coal, stillCoal, [2606, 3225], [2096, 2097], 30);
}

export async function combine(ctx: QuestContext, sourceId: number, targetId: number, resultId: number) {
    const result = () => !!held(ctx, resultId);
    if (result()) return;
    const source = held(ctx, sourceId);
    const target = held(ctx, targetId);
    requireEffect(source && target, `Regicide needs items ${sourceId} and ${targetId} for the next handoff.`);
    requireEffect(await act(ctx, 'combine-items', { sourceId, targetId, resultId },
        () => ctx.sdk.sendUseItemOnItem(source.slot, target.slot), result), `Item ${resultId} was not created.`);
}

export async function weaveCloth(ctx: QuestContext) {
    if (anyHeld(ctx, items.cloth, items.fusedBarrel)) return;
    requireEffect(itemCount(ctx, items.wool) >= 4, 'Regicide needs four balls of wool for the loom.');
    await forestWalk(ctx, [2199, 3249], true);
    requireEffect(await useLoc(ctx, 'weave-cloth', [2198, 3249, 787], () => !!held(ctx, items.cloth), { item: items.wool }),
        'The loom did not return the quest cloth.');
}

export async function collectForestMaterials(ctx: QuestContext) {
    await weaveCloth(ctx);
    if (!hasDistillate(ctx) && !held(ctx, items.tar) && !held(ctx, items.barrel)) {
        await makeRoom(ctx, 1);
        await forestWalk(ctx, [2205, 3257], true);
        while (!held(ctx, items.barrel)) {
            if (await pickupRegicideItem(ctx, items.barrel, 2205, 3257, 3)) break;
            phase(ctx, 'wait-barrel', 'Waiting for an empty barrel in the elf camp');
            await ctx.sdk.waitForTicks(8);
        }
    }
    if (!hasSulphur(ctx) && !held(ctx, items.sulphur)) {
        await makeRoom(ctx, 1);
        await forestWalk(ctx, [2256, 3127], true);
        requireEffect(await useLoc(ctx, 'take-sulphur', [2257, 3127, 3964], () => !!held(ctx, items.sulphur)),
            'The sulphur formation did not provide the quest item.');
    }
    if (!hasDistillate(ctx) && !held(ctx, items.tar)) {
        await forestWalk(ctx, [2263, 3128], true);
        requireEffect(await useLoc(ctx, 'fill-barrel', [2263, 3127, 3975], () => !!held(ctx, items.tar), { item: items.barrel }),
            'The swamp did not fill the barrel.');
    }
}

export async function prepareLime(ctx: QuestContext) {
    if (hasLime(ctx)) return;
    requireEffect(held(ctx, items.pot) && held(ctx, items.pestle), 'A pot and pestle are required before processing the quicklime.');
    if (!held(ctx, items.quicklime)) {
        requireEffect(handProtection(ctx), 'Equip gloves before using the furnace.');
        await travel(ctx, 2975, 3368, 1);
        requireEffect(await useLoc(ctx, 'heat-limestone', [2975, 3368, 2781], () => !!held(ctx, items.quicklime), { item: items.limestone }),
            'The furnace did not return the quest quicklime.');
    }
    await combine(ctx, items.pestle, items.quicklime, items.quicklimePot);
}

const stillInterface = 4919;
const still = [2927, 3212, 4026] as const;

async function clickStill(ctx: QuestContext, component: number) {
    requireEffect(ctx.sdk.getState()?.modalInterface === stillInterface, 'The Regicide still interface closed.');
    const sent = await ctx.sdk.sendClickComponent(component);
    requireEffect(sent.success, sent.message);
}

export async function distilTar(ctx: QuestContext) {
    if (hasDistillate(ctx)) return;
    await travel(ctx, 2927, 3213, 1);
    const open = () => ctx.sdk.getState()?.modalInterface === stillInterface;
    requireEffect(await useLoc(ctx, 'open-still', still, open, { item: items.tar }), 'The still did not open.');
    // IF_BUTTON components for pressure up, tar flow up, and adding coal. The still ticks every two game ticks.
    await clickStill(ctx, 6174);
    await clickStill(ctx, 6176);
    await clickStill(ctx, 6176);
    const fuel = async () => {
        const before = itemCount(ctx, items.coal);
        requireEffect(before > 0, 'The Regicide still needs more coal.');
        await clickStill(ctx, 5061);
        requireEffect(await ctx.sdk.waitForCondition(() => itemCount(ctx, items.coal) < before, 3_000),
            'The Regicide still did not accept coal.');
    };
    await fuel();
    await ctx.sdk.waitForTicks(1);
    await fuel();
    for (let cycle = 0; cycle < 7; cycle++) {
        await ctx.sdk.waitForTicks(3);
        await fuel();
    }
    await ctx.sdk.waitForTicks(5);
    requireEffect(await act(ctx, 'collect-still-output', { id: items.naphtha }, () => ctx.sdk.sendCloseModal(),
        () => hasDistillate(ctx)), 'The still did not produce the quest item. Refill the returned barrel before retrying.');
}

export async function assembleBarrel(ctx: QuestContext) {
    if (held(ctx, items.fusedBarrel)) return;
    if (!held(ctx, items.sealedBarrel)) {
        if (!hasSulphur(ctx)) await combine(ctx, items.pestle, items.sulphur, items.sulphurPot);
        if (held(ctx, items.naphtha)) await combine(ctx, items.quicklimePot, items.naphtha, items.limeMix);
        if (held(ctx, items.limeMix)) await combine(ctx, items.sulphurPot, items.limeMix, items.sealedBarrel);
        else await combine(ctx, items.quicklimePot, items.sulphurMix, items.sealedBarrel);
    }
    await combine(ctx, items.cloth, items.sealedBarrel, items.fusedBarrel);
}
