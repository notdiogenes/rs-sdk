import { enterTenzingPath, leaveTenzingPath } from './tenzing-path';
import { makeRiverFish } from '../river-fishing';
import { combineClaims } from '../../../sdk/item-requirements';
import { troutSupplies } from '../../../sdk/supply-planning';
import { createSupplyResolver } from '../supply-requirements';
import { advanceBankedRequirement } from '../resolve-activity';
import { leaveGnomeStronghold } from '../gnome-stronghold';
import { leaveGrandTree } from '../burthorpe-supplies';
import { ensureFishingTackle } from '../fishing-tackle';
import { resolveItemSupply } from '../supply-sources';
import { auditEvent } from '../../../sdk/audit-trace';
import { crossAt, hasItem, inTenzingHut, leaveTenzingHut, openTenzingHut, position, reachDenulth, travel, type Tile } from './burthorpe-quest';
import { deathPlateauProgress, missingPlateauDocument } from './death-plateau-progress';
import { questSkill } from './quest-combat';
import { changeFloor, continueDialog, openNearestQuestBank, prepareQuestStep, questPhase, talk, type QuestContext } from './shared';
import { executeToolkitQuest, defineRecoverableToolkitQuest, toolkitJournal, toolkitLoc } from './toolkit-quest';

const journal = 8438;
const catherbyBank: Tile = [2809, 3441];
const items = {
    coins: 995, bread: 2309, trout: 333, rawTrout: 335, rawSalmon: 331, burntFish: 343,
    flyRod: 309, feather: 314, iron: 2351, ale: 1905, certificate: 3114, boots: 3105,
    spikedBoots: 3107, premadeSpecial: 2028, map: 3104, iou: 3103, combination: 3102,
} as const;
const questItems = /coins|bread|trout|iron bar|asgarnian ale|blurberry special|premade blurb|climbing boots|spiked boots|map|certificate|combination|iou|fly fishing rod|feather/i;
const denulth = /^denulth$/i;
const dunstan = /^dunstan$/i;
const tenzing = /^tenzing$/i;
const harold = /^harold$/i;
const gambleChoice = /^would you like to gamble/i;
const finishTalking = [/^nothing, thanks/i, /^that.s all, thanks/i, /^no, i.m just looking around/i];

const count = ({ sdk }: QuestContext, id: number) =>
    sdk.getInventory().filter(item => item.id === id).reduce((sum, item) => sum + item.count, 0);

async function speak(ctx: QuestContext, at: Tile, npc: RegExp, choices: RegExp[] = []) {
    if (npc === denulth) await reachDenulth(ctx);
    else await travel(ctx, at);
    await talk(ctx, npc, [...choices, ...finishTalking], 35);
}

async function stages(ctx: QuestContext) {
    return deathPlateauProgress(await toolkitJournal(ctx, journal, /^death plateau$/i));
}

const inCave = (ctx: QuestContext) => {
    const p = position(ctx);
    return !!p && p.worldX < 2300 && p.worldZ >= 4700 && p.worldZ < 4800;
};
const inHaroldRoom = (ctx: QuestContext) => {
    const p = position(ctx);
    return !!p && p.level === 1 && p.worldX >= 2905 && p.worldX <= 2907 && p.worldZ >= 3536 && p.worldZ <= 3542;
};
const inCastle = (ctx: QuestContext) => {
    const p = position(ctx);
    return !!p && p.level === 0 && p.worldX >= 2885 && p.worldX <= 2912 && p.worldZ >= 3559 && p.worldZ <= 3580;
};

async function castleDoor(ctx: QuestContext, entering: boolean) {
    if (inCastle(ctx) === entering) return;
    const { sdk } = ctx;
    await travel(ctx, [2898, entering ? 3557 : 3559], 0);
    const z = entering ? 3560 : 3556;
    for (let attempt = 0; attempt < 4 && inCastle(ctx) !== entering; attempt++) {
        const door = (await sdk.scanNearbyLocs(6)).find(loc => loc.id === 1516 && loc.x === 2898 && loc.z === 3558);
        if (door) {
            await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
            await sdk.waitForTicks(2);
        }
        await sdk.sendWalk(2898, z);
        await sdk.waitForCondition(() => inCastle(ctx) === entering, 3500).catch(() => null);
    }
    if (inCastle(ctx) !== entering) throw new Error('Could not cross the Burthorpe castle entrance.');
}

async function surface(ctx: QuestContext) {
    await leaveGrandTree(ctx);
    const p = position(ctx);
    if (p?.level === 1) {
        if (inHaroldRoom(ctx)) {
            await crossAt(ctx, [2905, 3541], [2906, 3543], [3747, 1535], () => !inHaroldRoom(ctx));
        }
        if (p.worldZ > 3555) {
            await travel(ctx, [2897, 3567], 2);
            await changeFloor(ctx, 'down', 2897, 3567, 0);
        } else {
            // This staircase only accepts the climb from its north face.
            await travel(ctx, [2914, 3542], 0);
            await changeFloor(ctx, 'down', 2914, 3540, 0);
        }
    }
    if (inCastle(ctx)) await castleDoor(ctx, false);
    if (inCave(ctx)) await crossAt(ctx, [2269, 4752], [2268, 4750], 3736, () => !inCave(ctx));
    await leaveTenzingPath(ctx);
}

const gerrantShop: Tile = [3013, 3225];
const guildShop: Tile = [2596, 3400];
const chickenFarm: Tile = [2650, 3441];

function nearTile(ctx: QuestContext, [x, z]: Tile) {
    const player = position(ctx);
    return !!player && player.level === 0 && Math.max(Math.abs(player.worldX - x), Math.abs(player.worldZ - z)) <= 8;
}

async function prepareFishingTackle(ctx: QuestContext, minimum: number) {
    if (!hasItem(ctx, items.flyRod)) {
        questPhase('death-plateau-fishing-tackle', 'Buy a fly-fishing rod in Port Sarim');
        await ensureFishingTackle(ctx, items.flyRod, 1, {
            fund: amount => createSupplyResolver(ctx).ensureCoins(amount, { bank: 'nearest', keep: questItems, slots: 1 },
                undefined, { protectFood: true, reserveBread: true }),
        });
    }
    if (count(ctx, items.feather) < minimum) {
        questPhase('death-plateau-gather-feathers', 'Collect feathers from the chickens near Hemenster');
        await createSupplyResolver(ctx).ensureFeathers(troutSupplies(minimum, 0, 0).feathers);
    }
}

// Preserve the existing wager cushion. Fold earlier purchases into the same
// bank withdrawal, without forcing an earning trip before the map is ready.
export function plateauPurse(equipment: number, buyRod: boolean, buyAle: boolean, buySpecial: boolean) {
    const expenses = [buyRod ? 20 : 0, equipment <= 4 && buyAle ? 10 : 0, equipment <= 5 && buySpecial ? 50 : 0];
    const claims = expenses.filter(n => n > 0).map(quantity =>
        ({ itemId: items.coins, quantity, location: 'inventory' as const, use: 'consume' as const }));
    return combineClaims([...claims, ...(equipment <= 5 ? [{
        itemId: items.coins, quantity: 3450, location: 'inventory' as const, use: 'reserve' as const,
    }] : [])])[0]?.quantity ?? 0;
}

async function loadMapKit(ctx: QuestContext, stage: number, allowResume: boolean, equipment: number) {
    const rawTrout = count(ctx, items.rawTrout);
    const missingTrout = Math.max(0, 10 - rawTrout - count(ctx, items.trout));
    const missingBread = Math.max(0, 10 - count(ctx, items.bread));
    const purse = (fish: number, owns: (id: number) => boolean) => plateauPurse(equipment,
        fish > 0 && !owns(items.flyRod), !owns(items.ale), !owns(items.premadeSpecial));
    const withdraw = [
        { name: 'Coins', id: items.coins, count: purse(missingTrout, id => hasItem(ctx, id)) },
        { name: 'Spiked boots', id: items.spikedBoots, count: Number(stage >= 2) },
        { name: 'Iron bar', id: items.iron, count: Number(!hasItem(ctx, items.spikedBoots)) },
        { name: 'Trout', id: items.trout, count: Math.max(0, 10 - rawTrout) },
        { name: 'Bread', id: items.bread, count: 10 },
        { name: 'Climbing boots', id: items.boots, count: Number(stage >= 2 && !hasItem(ctx, items.spikedBoots)) },
        { name: 'Certificate', id: items.certificate, count: Number(stage === 4) },
        { name: 'Fly fishing rod', id: items.flyRod, count: Number(missingTrout > 0) },
        { name: 'Feather', id: items.feather, count: troutSupplies(missingTrout, 0, 0).feathers },
    ];
    const carriedSlots = ctx.sdk.getInventory().length;
    const hasCoreSupplies = hasItem(ctx, items.iron) && hasItem(ctx, items.coins);
    const resumingTackle = carriedSlots <= 4 && [gerrantShop, guildShop, chickenFarm].some(tile => nearTile(ctx, tile));
    const readyForFood = missingTrout === 0 && 28 - carriedSlots >= missingBread + 2;
    if (allowResume && stage === 0 && hasCoreSupplies && (resumingTackle || readyForFood)) {
        auditEvent('check', 'death-plateau-supply-resume', { rawTrout, missingTrout, missingBread, resumingTackle, readyForFood });
        return;
    }
    await prepareQuestStep(ctx, { bank: catherbyBank, keep: questItems, withdraw,
        slots: Math.min(24, missingBread + missingTrout + 4 + Number(!hasItem(ctx, items.coins)) + Number(!hasItem(ctx, items.iron))),
        selectWithdrawals(stock) {
            const cooked = stock.find(i => i.id === items.trout)?.count ?? 0;
            const rawNeeded = Math.max(0, 10 - count(ctx, items.trout) - cooked);
            const spiked = stage >= 2 && stock.some(i => i.id === items.spikedBoots && i.count);
            const raw = stock.find(i => i.id === items.rawTrout)?.count ?? 0;
            const tackle = troutSupplies(10, cooked + count(ctx, items.trout), raw + rawTrout);
            const planned = withdraw.filter(i => !spiked || (i.id !== items.iron && i.id !== items.boots));
            const coins = purse(tackle.missing, id => hasItem(ctx, id));
            return [...planned.map(i => i.id === items.coins ? { ...i, count: coins } :
                i.id === items.feather ? { ...i, count: tackle.feathers } :
                i.id === items.flyRod ? { ...i, count: tackle.rod } : i),
                { name: 'Raw trout', id: items.rawTrout, count: rawNeeded }];
        },
    });
}

export async function prepareMapSupplies(ctx: QuestContext, stage: number, equipment = 1) {
    const resolver = createSupplyResolver(ctx);
    const life = ctx.sdk.getState()?.player?.lifeId;
    // Training and production may bank the entire loadout. Rebuild it from
    // observed stock, including the boots and certificate for a resumed stage.
    async function prepare(allowResume = false) {
        for (;;) {
            const player = ctx.sdk.getState()?.player;
            if (!player || player.isDead || player.lifeId !== life) throw new Error('Lost player during Death Plateau supplies.');
            await loadMapKit(ctx, stage, allowResume, equipment);
            allowResume = false;
            const cooked = count(ctx, items.trout);
            const need = cooked < 10 && questSkill(ctx, 'Cooking') < 15 ? { skill: 'Cooking', level: 15 } as const :
                cooked + count(ctx, items.rawTrout) < 10 && questSkill(ctx, 'Fishing') < 20 ?
                    { skill: 'Fishing', level: 20 } as const : undefined;
            if (need) {
                await openNearestQuestBank(ctx);
                await advanceBankedRequirement(ctx, [{ type: 'level', ...need }], { x: catherbyBank[0], z: catherbyBank[1] });
                continue;
            }
            if (!hasItem(ctx, items.spikedBoots) && !hasItem(ctx, items.iron)) {
                questPhase('death-plateau-iron', 'Obtain an iron bar for Dunstan');
                await resolver.ensureIronBar();
                continue;
            }
            return;
        }
    }
    await prepare(true);
    const trout = await resolveItemSupply(ctx, { name: 'Trout', itemId: items.trout, target: 10, count: () => count(ctx, items.trout), sources: [
        { id: 'fish-and-cook', acquire: () => makeRiverFish(ctx, 10, { prepareTackle: minimum => prepareFishingTackle(ctx, minimum), reload: prepare, questPhaseNames: true }) },
    ] });
    if (trout.shortage) throw new Error('Missing trout for Tenzing after fishing and cooking.');
    await resolver.ensureBread(10, { keep: questItems, reservedMeals: /^trout$/i });
    // Leave space for Tenzing's boots and Denulth's certificate after baking.
    await prepareQuestStep(ctx, { bank: 'nearest', keep: questItems, slots: 2 });
    if (ctx.sdk.getState()?.player?.lifeId !== life || count(ctx, items.bread) < 10 ||
        count(ctx, items.trout) < 10 || !(hasItem(ctx, items.iron) || hasItem(ctx, items.spikedBoots))) {
        throw new Error('Death Plateau supplies changed before the handoff to Tenzing.');
    }
}

async function scoutPath(ctx: QuestContext) {
    await enterTenzingPath(ctx);
    await travel(ctx, [2866, 3609], 0);
    await continueDialog(ctx);
    if ((await stages(ctx)).secretWay < 8) throw new Error('The journal did not confirm scouting the secret path.');
    auditEvent('check', 'death-plateau-scouted', { tick: ctx.sdk.getState()?.tick, map: count(ctx, items.map) });
    await surface(ctx);
}

// Knocking on the door starts a separate four-page conversation. Only
// the subsequent conversation inside can advance the secret-way journal.
export async function meetTenzing(ctx: QuestContext) {
    if (!inTenzingHut(ctx)) await surface(ctx);
    const life = position(ctx)?.lifeId;
    for (let attempt = 1; ; attempt++) {
        await openTenzingHut(ctx);
        try {
            await talk(ctx, tenzing, [/ok, i.ll get those for you/i, ...finishTalking]);
            return;
        } catch (error) {
            const p = position(ctx);
            if (attempt >= 3 || !p || p.isDead || p.lifeId !== life || p.level !== 0 ||
                p.worldX !== 2823 || p.worldZ !== 3555 || !ctx.sdk.getDialog()?.isOpen ||
                !(error instanceof Error) || !/no path|cannot reach|interrupted npc approach/i.test(error.message)) throw error;
            auditEvent('setback', 'tenzing-door-dialogue', { attempt, message: error.message });
            await continueDialog(ctx);
            await ctx.sdk.waitForCondition(() => inTenzingHut(ctx), 4000, { expectedTimeout: true }).catch(() => null);
            const after = position(ctx);
            if (!after || after.lifeId !== life || after.isDead) throw error;
        }
    }
}

// loadMapKit has already tried storage. Tenzing will only replace lost
// boots after Dunstan has taken the certificate (secret-way stage 5).
export async function obtainSpikedBoots(ctx: QuestContext, stage: 4 | 5) {
    if (hasItem(ctx, items.spikedBoots)) return;
    const worn = ctx.sdk.getEquipment().find(item => item.id === items.spikedBoots ||
        (item.id === items.boots && !hasItem(ctx, items.boots)));
    if (worn) {
        const removed = await ctx.bot.unequipItem(worn);
        if (!removed.success || !hasItem(ctx, worn.id)) throw new Error('Could not remove the boots for the exchange.');
        if (worn.id === items.spikedBoots) return;
    }
    const confirm = (itemId: number, source: string) => {
        const carried = count(ctx, itemId);
        if (!carried) throw new Error(source + ' did not return Death Plateau item ' + itemId + '.');
        auditEvent('check', 'death-plateau-exchange', { itemId, source, carried, tick: ctx.sdk.getState()?.tick });
    };
    const visitSmith = () => speak(ctx, [2919, 3576], dunstan, [/yes, but i still want them/i]);
    if (stage === 4 && !hasItem(ctx, items.certificate)) {
        await speak(ctx, [2896, 3528], denulth);
        confirm(items.certificate, 'Denulth');
    }
    if (!hasItem(ctx, items.boots)) {
        if (stage === 4) {
            await visitSmith();
            if (hasItem(ctx, items.certificate) || (await stages(ctx)).secretWay !== 5)
                throw new Error('Dunstan has not accepted the certificate.');
        }
        await meetTenzing(ctx);
        confirm(items.boots, 'Tenzing');
        await leaveTenzingHut(ctx);
    }
    await visitSmith();
    if (!hasItem(ctx, items.spikedBoots)) await visitSmith();
    confirm(items.spikedBoots, 'Dunstan');
}

async function findSecretWay(ctx: QuestContext, start: number) {
    let stage = start;
    while (stage < 8) {
        questPhase('death-plateau-secret-way', { journalStage: stage }, 'Find the secret path up Death Plateau');
        switch (stage) {
            case 0:
                await surface(ctx);
                await crossAt(ctx, [2860, 3578], [2857, 3578], 3735, () => inCave(ctx));
                await speak(ctx, [2270, 4759], /^saba$/i, [/do you know of another way up death plateau/i]);
                break;
            case 1:
                await meetTenzing(ctx);
                break;
            case 2:
                // The agreement is available even when the boots were lost.
                await surface(ctx);
                await speak(ctx, [2919, 3576], dunstan, [/yes, but i still want them/i]);
                break;
            case 3:
                await surface(ctx);
                await speak(ctx, [2896, 3528], denulth);
                break;
            case 4:
            case 5:
                await surface(ctx);
                await obtainSpikedBoots(ctx, stage);
                await openTenzingHut(ctx);
                await talk(ctx, tenzing, finishTalking);
                break;
            case 6:
                await openTenzingHut(ctx);
                await talk(ctx, tenzing, finishTalking);
                break;
            case 7:
                await scoutPath(ctx);
                break;
        }
        const next = (await stages(ctx)).secretWay;
        if (next <= stage) throw new Error('The Death Plateau journal did not advance on the secret route at stage ' + stage + '.');
        stage = next;
    }
}

async function visitHarold(ctx: QuestContext) {
    if (inHaroldRoom(ctx)) return;
    const p = position(ctx);
    if (p?.level !== 1 || p.worldZ > 3555 || p.worldX < 2904 || p.worldX > 2918) {
        await surface(ctx);
        await travel(ctx, [2914, 3539], 2);
        await changeFloor(ctx, 'up', 2914, 3539, 0);
    }
    // The door tile prompts a conversation. Stop beside it so crossAt
    // owns the knock and the walker never retries while Harold is speaking.
    const outside = (player: ReturnType<typeof position>) =>
        player?.level === 1 && player.worldX === 2907 && player.worldZ === 3543;
    if (!outside(position(ctx))) {
        const approach = await ctx.sdk.sendWalk(2907, 3543);
        if (!approach.success) throw new Error(approach.message);
        await ctx.sdk.waitForCondition(state => outside(state.player), 12_000);
    }
    await crossAt(ctx, [2907, 3543], [2906, 3543], [3747, 1535], () => inHaroldRoom(ctx));
}

async function prepareHaroldWager(ctx: QuestContext) {
    const resolver = createSupplyResolver(ctx);
    const needSpecial = !hasItem(ctx, items.premadeSpecial);
    if (needSpecial || count(ctx, items.coins) < 1000) {
        await surface(ctx);
        await leaveGnomeStronghold(ctx);
        await prepareQuestStep(ctx, {
            bank: catherbyBank, slots: 3, keep: questItems,
            withdraw: [
                { name: 'Coins', id: items.coins, count: plateauPurse(5, false, false, needSpecial) },
                { name: 'Premade Blurberry Special', id: items.premadeSpecial, count: 1 },
            ],
        });
    }
    if (!hasItem(ctx, items.premadeSpecial)) {
        questPhase('death-plateau-premade-special', 'Buy a premade Blurberry Special at the Grand Tree');
        await resolver.ensureBurthorpeDrink(items.premadeSpecial, { keep: questItems, reserveCoins: 1000, bankChecked: true });
    }
    if (count(ctx, items.coins) < 1000) {
        questPhase('death-plateau-gambling-coins', 'Obtain coins for Harold’s dice game');
        await resolver.ensureCoins(1000, { bank: 'nearest', keep: questItems });
    }
    questPhase('death-plateau-harold-special', 'Give Harold the premade Blurberry Special');
    await visitHarold(ctx);
    await talk(ctx, harold, [/can i buy you a drink/i], 35);
    if (hasItem(ctx, items.premadeSpecial)) {
        throw new Error('Harold did not take the premade Blurberry Special.');
    }
    await ctx.sdk.waitForTicks(9);
    await continueDialog(ctx, [], 35);
    auditEvent('milestone', 'death-plateau-premade-served', { item: items.premadeSpecial });
}

async function gamble(ctx: QuestContext, purse: number | undefined) {
    const { sdk, bot } = ctx;
    await prepareHaroldWager(ctx);
    questPhase('death-plateau-harold-dice', 'Roll dice with Harold for the IOU');
    for (let rounds = 0; rounds < 20 && !hasItem(ctx, items.iou); rounds++) {
        const bet = purse === undefined ? 1000 : purse < 1000 ? purse + 1 : Math.min(1000, purse - 999);
        if (count(ctx, items.coins) < bet) {
            await surface(ctx);
            await createSupplyResolver(ctx).ensureCoins(bet, { bank: 'nearest', keep: questItems });
            await visitHarold(ctx);
        }
        const coins = count(ctx, items.coins);
        await talk(ctx, harold, [gambleChoice], 35);
        const amount = await sdk.sendCountDialog(bet);
        auditEvent('check', 'death-plateau-wager-submitted', { bet, outcome: amount.success ? 'complete' : 'failed', message: amount.message });
        if (!amount.success) throw new Error(amount.message);
        const roll = (state: NonNullable<ReturnType<typeof sdk.getState>>) =>
            state.interface.interfaceId === 6675 && state.interface.options.some(option => option.componentId === 8421);
        // Harold can open the post-stake chat after the count box has closed.
        // Keep advancing it until the dice interface is ready.
        let rollReady = false;
        for (let page = 0; page < 6; page++) {
            const state = await sdk.waitForCondition(s => roll(s) || s.dialog.isOpen, 12_000, { expectedTimeout: true }).catch(() => null);
            if (!state) break;
            if (roll(state)) {
                rollReady = true;
                break;
            }
            await continueDialog(ctx);
        }
        if (!rollReady) throw new Error('The wager was entered, but Harold did not show the Roll Dice button.');
        const clicked = await sdk.sendClickComponent(8421);
        if (!clicked.success) throw new Error(clicked.message);
        // The Roll Dice button disappears before the two 2-tick dice animations.
        // Close the modal after the payout, which releases Harold's queued dialogue.
        await sdk.waitForCondition(s => !roll(s), 8000);
        await sdk.waitForTicks(5);
        await bot.closeInterface();
        await sdk.waitForCondition(() => sdk.getDialog()?.isOpen === true || hasItem(ctx, items.iou), 9000)
            .catch(() => null);
        await continueDialog(ctx, [], 35);
        const after = count(ctx, items.coins);
        const iou = hasItem(ctx, items.iou);
        auditEvent('check', 'death-plateau-wager-result', { bet, coinsChanged: after - coins, iou });
        if (after === coins && !iou) throw new Error('Harold’s wager did not resolve.');
        if (purse !== undefined) purse = Math.max(0, Math.min(10_000, purse + coins - after));
    }
    if (!hasItem(ctx, items.iou)) throw new Error('Harold did not issue the IOU after repeated wagers.');
}

const balls = [
    { id: 3110, spawn: [2893, 3564], at: [2894, 3562], stand: [2893, 3562], mechanism: 3676 },
    { id: 3111, spawn: [2893, 3561], at: [2895, 3562], stand: [2896, 3562], mechanism: 3676 },
    { id: 3109, spawn: [2893, 3565], at: [2894, 3563], stand: [2893, 3563], mechanism: 3677 },
    { id: 3112, spawn: [2893, 3563], at: [2895, 3563], stand: [2896, 3563], mechanism: 3677 },
    { id: 3113, spawn: [2893, 3562], at: [2895, 3564], stand: [2896, 3564], mechanism: 3676 },
] as const;

async function unlockEquipmentRoom(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    await surface(ctx);
    await castleDoor(ctx, true);
    const onTile = (item: { x: number; z: number }, [x, z]: Tile) => item.x === x && item.z === z;
    // Remove only misplaced puzzle pieces before using the correct pieces on their slots.
    for (const ball of balls) {
        await travel(ctx, ball.stand, 0);
        const wrong = (await sdk.scanGroundItems(12)).find(item =>
            item.id !== ball.id && balls.some(entry => entry.id === item.id) && onTile(item, ball.at));
        if (wrong) {
            const picked = await bot.pickupItem(wrong);
            if (!picked.success) throw new Error(picked.message);
        }
    }
    for (const ball of balls) {
        await travel(ctx, ball.stand, 0);
        const ground = await sdk.scanGroundItems(12);
        if (ground.some(item => item.id === ball.id && onTile(item, ball.at))) continue;
        if (!hasItem(ctx, ball.id)) {
            const piece = ground.find(item => item.id === ball.id && onTile(item, ball.spawn));
            if (!piece) throw new Error('Cannot find stone ball ' + ball.id + ' at its spawn or in the backpack.');
            const picked = await bot.pickupItem(piece);
            if (!picked.success) throw new Error(picked.message);
            await travel(ctx, ball.stand, 0);
        }
        await placePlateauStone(ctx, ball);
    }
}

// A written OPLOCU packet can be rejected or accepted without moving
// the stone. Retry only the same held item, after rechecking its destination.
export async function placePlateauStone(ctx: QuestContext, ball: { id: number; at: Tile; mechanism: number }) {
    const { sdk } = ctx;
    const life = position(ctx)?.lifeId;
    const sameLife = () => {
        const p = position(ctx);
        if (!p || p.isDead || p.lifeId !== life) throw new Error('Lost player while placing a stone.');
    };
    for (let attempt = 1; attempt <= 3; attempt++) {
        if (attempt > 1) {
            const ground = await sdk.scanGroundItems(12);
            if (ground.some(item => item.id === ball.id && item.x === ball.at[0] && item.z === ball.at[1])) return;
        }
        const loc = await toolkitLoc(ctx, ball.at[0], ball.at[1], [ball.mechanism]);
        sameLife();
        const held = sdk.getInventory().find(item => item.id === ball.id);
        if (!held) throw new Error('Lost stone ' + ball.id + ' before placement.');
        const before = count(ctx, ball.id);
        const placed = await sdk.sendUseItemOnLoc(held.slot, loc.x, loc.z, loc.id);
        if (placed.success) {
            await sdk.waitForCondition(state => state.player?.lifeId !== life || !!state.player?.isDead ||
                count(ctx, ball.id) < before, 7000, { expectedTimeout: true }).catch(error => {
                if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            });
        } else {
            await sdk.waitForTicks(2);
        }
        sameLife();
        if (count(ctx, ball.id) === before - 1) return;
        auditEvent('setback', 'death-plateau-stone', { itemId: ball.id, attempt,
            tick: sdk.getState()?.tick, outcome: placed.success ? 'unchanged' : 'rejected' });
    }
    throw new Error('Could not place stone ' + ball.id + ' on the equipment room mechanism.');
}

type Document = 'map' | 'combination';

async function recoverDocuments(ctx: QuestContext, missing: Set<Document>) {
    await surface(ctx);
    await prepareQuestStep(ctx, {
        bank: catherbyBank, slots: missing.size, keep: questItems,
        withdraw: [...missing].map(doc => ({
            id: items[doc], name: doc === 'map' ? 'Secret way map' : 'Combination', count: 1,
        })),
    });
    for (const doc of missing) {
        const id = items[doc];
        const banked = hasItem(ctx, id);
        if (!banked && doc === 'map') {
            await meetTenzing(ctx);
            await leaveTenzingHut(ctx);
        } else if (!banked) {
            await visitHarold(ctx);
            await talk(ctx, harold, [], 35);
        }
        if (!hasItem(ctx, id)) throw new Error('Failed to recover the Death Plateau ' + doc + '.');
        auditEvent('check', 'death-plateau-document', {
            outcome: 'recovered', itemId: id, source: banked ? 'bank' : doc === 'map' ? 'Tenzing' : 'Harold',
            carried: count(ctx, id), tick: ctx.sdk.getState()?.tick,
        });
    }
}

async function reportToDenulth(ctx: QuestContext) {
    await surface(ctx);
    await reachDenulth(ctx);
    const missing = new Set<Document>();
    const stop = ctx.sdk.onStateUpdate(({ dialog }) => {
        if (!dialog?.isOpen) return;
        const doc = missingPlateauDocument([dialog.text, ...(dialog.allComponents ?? []).map(c => c.text)].join(' '));
        if (doc) missing.add(doc);
    });
    try {
        await talk(ctx, denulth, finishTalking, 35);
    } finally {
        stop();
    }
    if (!missing.size) return;
    await recoverDocuments(ctx, missing);
    await surface(ctx);
    await speak(ctx, [2896, 3528], denulth);
}

async function findCombination(ctx: QuestContext, start: number, knownStartingPurse: boolean) {
    const { sdk } = ctx;
    let stage = start;
    while (stage < 8) {
        questPhase('death-plateau-equipment-room', { journalStage: stage }, 'Unlock the Burthorpe equipment room');
        switch (stage) {
            case 1:
            case 3:
                await surface(ctx);
                await castleDoor(ctx, true);
                await travel(ctx, [2897, 3566], 2);
                await changeFloor(ctx, 'up', 2897, 3566, 0);
                await speak(ctx, [2902, 3565], /^eohric$/i, [/looking for the guard that was on last night/i, /where is the guard that was on last night/i]);
                break;
            case 2:
                await visitHarold(ctx);
                await talk(ctx, harold, [/you.re the guard that was on duty last night/i]);
                break;
            case 4:
                if (!hasItem(ctx, items.ale)) {
                    await surface(ctx);
                    await createSupplyResolver(ctx).ensureBurthorpeDrink(items.ale, { keep: questItems });
                }
                await visitHarold(ctx);
                await talk(ctx, harold, [/can i buy you a drink/i], 35, gambleChoice);
                await sdk.waitForTicks(5);
                await continueDialog(ctx, [], 24, gambleChoice);
                if (sdk.getDialog()?.options.some(option => gambleChoice.test(option.text))) {
                    const closed = await sdk.sendCloseModal();
                    if (!closed.success) throw new Error(closed.message);
                    await sdk.waitForCondition(state => !state.dialog.isOpen, 5000);
                }
                break;
            case 5:
                await gamble(ctx, knownStartingPurse ? 100 : undefined);
                break;
            case 6: {
                if (!hasItem(ctx, items.iou)) {
                    await surface(ctx);
                    await prepareQuestStep(ctx, { bank: catherbyBank, slots: 1, keep: questItems,
                        withdraw: [{ name: 'IOU', id: items.iou, count: 1 }] });
                    if (!hasItem(ctx, items.iou)) {
                        await visitHarold(ctx);
                        await talk(ctx, harold, [], 35);
                    }
                }
                const iou = sdk.getInventory().find(item => item.id === items.iou);
                if (!iou) throw new Error('Harold’s IOU is missing. Retrieve it before continuing.');
                const action = await sdk.sendUseItem(iou.slot);
                if (!action.success) throw new Error(action.message);
                await continueDialog(ctx);
                break;
            }
            case 7:
                if (!hasItem(ctx, items.combination)) await recoverDocuments(ctx, new Set(['combination']));
                await unlockEquipmentRoom(ctx);
                break;
            default:
                throw new Error('Denulth has not started the Death Plateau quest.');
        }
        const next = (await stages(ctx)).equipment;
        if (next <= stage) throw new Error('The Death Plateau journal did not advance on the equipment room route at stage ' + stage + '.');
        stage = next;
    }
}

async function stagesForQuest(ctx: QuestContext) {
    if (ctx.sdk.getDialog()?.isOpen) {
        const closed = await ctx.sdk.sendCloseModal();
        if (!closed.success) throw new Error(closed.message);
        await ctx.sdk.waitForCondition(state => !state.dialog.isOpen, 5000);
    }
    let stage = await stages(ctx);
    const newlyStarted = stage.equipment === 0;
    if (newlyStarted) {
        await surface(ctx);
        await speak(ctx, [2896, 3528], denulth, [/do you have any quests for me/i, /no but perhaps i could try and find one/i]);
        stage = await stages(ctx);
    }

    if (stage.secretWay < 6) {
        questPhase('death-plateau-supplies', 'Prepare the supplies for Tenzing and Dunstan');
        await surface(ctx);
        await prepareMapSupplies(ctx, stage.secretWay, stage.equipment);
    }
    await findSecretWay(ctx, stage.secretWay);

    if (stage.equipment < 5 && count(ctx, items.coins) < 101) {
        await surface(ctx);
        await createSupplyResolver(ctx).ensureCoins(101, { bank: catherbyBank, slots: 3, keep: questItems });
    }
    await findCombination(ctx, stage.equipment, stage.equipment < 5);
    questPhase('death-plateau-report', 'Report to Denulth');
    await reportToDenulth(ctx);
}

export function deathPlateau(ctx: QuestContext) {
    return executeToolkitQuest(ctx, 'Death Plateau', journal, stagesForQuest);
}

export const runFleetTask = defineRecoverableToolkitQuest('Death Plateau', journal, stagesForQuest);

if (import.meta.main) await runFleetTask();
