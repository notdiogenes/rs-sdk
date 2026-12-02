import { auditEvent } from '../../../sdk/audit-trace';
import { collectFlour } from './flour';
import { buyQuestSupply, groundItem, prepareQuestStep, questPhase, travel, walk, type QuestContext, type QuestStepSupplies } from './shared';
import { toolkitLoc } from './toolkit-quest';

const berries = /^redberries$/i;
const flour = /^pot of flour$/i;
const water = /^(?:bucket|jug) of water$/i;
const container = /^(?:bucket|jug)$/i;
const bucket = /^bucket$/i;
const ashes = /^ashes$/i;
const axe = /^(?:bronze|iron|steel|black|mithril|adamant|rune) axe$/i;
const tinderbox = /^tinderbox$/i;
const logs = /^logs$/i;
const generalStore = /^shop (?:keeper|assistant)$/i;

async function getWaterContainer(ctx: QuestContext) {
    const { sdk } = ctx;
    if (sdk.findInventoryItem(container)) return;
    const maxPrice = 10;
    if (sdk.countInventoryItems(/^coins$/i) >= maxPrice) {
        await walk(ctx, 3211, 3246);
        try {
            await buyQuestSupply(ctx, generalStore, 'Bucket', maxPrice);
        } catch (error) {
            if (!(error instanceof Error)) throw error;
            auditEvent('setback', 'prince-ali-bucket-shop', { message: error.message });
        }
    }
    if (sdk.findInventoryItem(container)) return;
    try {
        await groundItem(ctx, bucket, 3225, 3294);
    } catch (error) {
        if (!(error instanceof Error) || error.message !== `Could not find ${bucket} near 3225, 3294`) throw error;
        await groundItem(ctx, bucket, 3307, 3195);
    }
}

async function collectAshes(ctx: QuestContext, bank: QuestStepSupplies) {
    const { bot, sdk } = ctx;
    const held = (item: RegExp) => !!sdk.findInventoryItem(item);
    const hasAxe = () => held(axe) || !!sdk.findEquipmentItem(axe);
    const needsAxe = !held(logs) && !hasAxe();
    const needsTinderbox = !held(tinderbox);
    if (needsAxe || needsTinderbox) {
        questPhase('prince-ali-ash-tools', 'Getting an axe and tinderbox for ashes');
        const budget = (needsAxe ? 25 : 0) + (needsTinderbox ? 5 : 0);
        await prepareQuestStep(ctx, {
            ...bank,
            slots: 1 + Number(needsAxe) + Number(needsTinderbox) + Number(!held(/^coins$/i)),
            withdraw: [
                ...(needsAxe ? [{ name: 'Bronze axe', count: 1 }] : []),
                ...(needsTinderbox ? [{ name: 'Tinderbox', count: 1 }] : []),
                { name: 'Coins', count: budget },
            ],
        });
        if (needsAxe && !hasAxe()) {
            await walk(ctx, 3231, 3203, 2);
            await buyQuestSupply(ctx, /^bob$/i, 'Bronze axe', 25);
        }
        if (!held(tinderbox)) {
            await walk(ctx, 3211, 3246);
            await buyQuestSupply(ctx, generalStore, 'Tinderbox', 5);
        }
    }

    for (const x of [3225, 3226, 3227]) {
        questPhase('prince-ali-light-fire', 'Making a fire in Lumbridge for ashes');
        await travel(ctx, x, 3237, 0);
        const fire = (await sdk.scanNearbyLocs(6)).some(loc => loc.x === x && loc.z === 3237 && /^fire$/i.test(loc.name));
        const ash = (await sdk.scanGroundItems(10)).find(item => ashes.test(item.name) && item.reachable);
        if (ash && (await bot.pickupItem(ash)).success && held(ashes)) return;
        if (!fire) {
            for (let attempt = 0; attempt < 3 && !held(logs); attempt++) {
                const tree = (await sdk.scanNearbyLocs(8)).find(loc => /^tree$/i.test(loc.name) && loc.reachable);
                if (tree) await bot.chopTree(tree);
                if (!held(logs)) await sdk.waitForTicks(3);
            }
            if (!held(logs)) throw new Error('Could not chop a log for the ashes near Lumbridge.');
            await travel(ctx, x, 3237, 0);
            const lit = await bot.burnLogs(logs);
            if (!lit.success) {
                auditEvent('setback', 'prince-ali-fire-not-lit', { x, z: 3237, message: lit.message });
                continue;
            }
        }
        questPhase('prince-ali-wait-ashes', 'Waiting for the Lumbridge fire to burn down');
        try {
            await groundItem(ctx, ashes, x, 3237);
            return;
        } catch (error) {
            if (!(error instanceof Error) || error.message !== `Could not find ${ashes} near ${x}, 3237`) throw error;
        }
    }
    throw new Error('Could not collect ashes from the Lumbridge fires.');
}

async function fillWaterContainer(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    await getWaterContainer(ctx);
    await travel(ctx, 3221, 3226, 4);
    await bot.useItemOnLoc(container, await toolkitLoc(ctx, 3221, 3226, [879]));
    await sdk.waitForCondition(() => !!sdk.findInventoryItem(water), 8_000);
}

async function prepareMiningTools(ctx: QuestContext, bank: QuestStepSupplies, oreSlots: number) {
    const { sdk } = ctx;
    const pickaxe = /^bronze pickaxe$/i;
    const hasPickaxe = () => !!(sdk.findInventoryItem(pickaxe) || sdk.findEquipmentItem(pickaxe));
    const missingPickaxe = !hasPickaxe();
    await prepareQuestStep(ctx, {
        ...bank,
        slots: oreSlots + Number(missingPickaxe),
        withdraw: missingPickaxe ? [{ name: 'Bronze pickaxe', count: 1 }] : [],
    });
    if (!hasPickaxe()) await groundItem(ctx, pickaxe, 2963, 3216);
}

async function mineQuestOre(ctx: QuestContext, ore: RegExp, rockIds: readonly number[]) {
    const { bot, sdk } = ctx;
    if (sdk.findInventoryItem(ore)) return;
    const rocks = (await sdk.scanNearbyLocs(8))
        .filter(rock => rockIds.includes(rock.id) && rock.reachable !== false);
    let message = `No reachable rock for ${ore} was found at the Rimmington mine.`;
    for (const rock of rocks) {
        const player = sdk.getState()?.player;
        if (!player) throw new Error('No live player position for the Rimmington mine.');
        const sides = [
            { x: rock.x + 1, z: rock.z }, { x: rock.x - 1, z: rock.z },
            { x: rock.x, z: rock.z + 1 }, { x: rock.x, z: rock.z - 1 },
        ];
        const distance = (tile: { x: number; z: number }) =>
            Math.abs(tile.x - player.worldX) + Math.abs(tile.z - player.worldZ);
        for (const side of sides.sort((first, second) => distance(first) - distance(second))) {
            if (distance(side) > 0) {
                if (!await sdk.canRouteToTile(player.level, player.worldX, player.worldZ, side.x, side.z, 50)) continue;
                const approached = await bot.walkTo(side.x, side.z, 0);
                if (!approached.success) continue;
            }
            const live = (await sdk.scanNearbyLocs(5)).find(candidate =>
                candidate.x === rock.x && candidate.z === rock.z && rockIds.includes(candidate.id)
                && candidate.reachable !== false);
            if (!live) break;
            const mined = await bot.mineRock(live);
            if (sdk.findInventoryItem(ore)) return;
            if (!mined.success) message = `${mined.message} at rock (${live.x}, ${live.z}).`;
            break;
        }
    }
    throw new Error(message);
}

export async function collectBronzeBar(ctx: QuestContext, bank: QuestStepSupplies) {
    const { bot, sdk } = ctx;
    const bronzeBar = /^bronze bar$/i;
    const copperOre = /^copper ore$/i;
    const tinOre = /^tin ore$/i;
    await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Bronze bar', count: 1 }] });
    if (sdk.findInventoryItem(bronzeBar)) return;

    questPhase('prince-ali-smelt-bronze', 'Making a bronze bar for Osman');
    await prepareQuestStep(ctx, { ...bank, withdraw: [
        { name: 'Copper ore', count: 1 }, { name: 'Tin ore', count: 1 },
    ] });
    const missingOre = Number(!sdk.findInventoryItem(copperOre)) + Number(!sdk.findInventoryItem(tinOre));
    if (missingOre) {
        await prepareMiningTools(ctx, bank, missingOre);
        if (!sdk.findInventoryItem(copperOre)) {
            await travel(ctx, 2978, 3246, 2);
            await mineQuestOre(ctx, copperOre, [2090, 2091]);
        }
        if (!sdk.findInventoryItem(tinOre)) {
            await travel(ctx, 2984, 3237, 2);
            await mineQuestOre(ctx, tinOre, [2094, 2095]);
        }
    }

    await travel(ctx, 3272, 3185, 2);
    const furnace = await toolkitLoc(ctx, 3272, 3185, [2781]);
    const action = await bot.useItemOnLoc(copperOre, furnace);
    if (!action.success) throw new Error(action.message);
    await sdk.waitForCondition(() => !!sdk.findInventoryItem(bronzeBar), 12_000);
}

export async function collectSoftClay(ctx: QuestContext, bank: QuestStepSupplies) {
    const { bot, sdk } = ctx;
    const softClay = /^soft clay$/i;
    const clay = /^clay$/i;
    await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Soft clay', count: 1 }] });
    if (sdk.findInventoryItem(softClay)) return;

    questPhase('prince-ali-soft-clay', 'Gathering clay and water for the key impression');
    await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Clay', count: 1 }] });
    if (!sdk.findInventoryItem(clay)) {
        await prepareMiningTools(ctx, bank, 1);
        await travel(ctx, 2986, 3239, 2);
        await mineQuestOre(ctx, clay, [2108, 2109]);
    }

    if (!sdk.findInventoryItem(water)) {
        await prepareQuestStep(ctx, { ...bank, withdraw: [
            { name: 'Bucket of water', count: 1 }, { name: 'Jug of water', count: 1 },
        ] });
    }
    if (!sdk.findInventoryItem(water)) {
        await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Bucket', count: 1 }, { name: 'Jug', count: 1 }] });
        await fillWaterContainer(ctx);
    }
    await bot.closeInterface();
    const waterItem = sdk.findInventoryItem(water);
    const clayItem = sdk.findInventoryItem(clay);
    if (!waterItem || !clayItem) throw new Error('Need clay and a container of water to make soft clay.');
    const mixed = await sdk.sendUseItemOnItem(waterItem.slot, clayItem.slot);
    if (!mixed.success) throw new Error(mixed.message);
    await sdk.waitForCondition(() => !!sdk.findInventoryItem(softClay), 8_000);
}

export async function collectPasteIngredients(ctx: QuestContext, bank: QuestStepSupplies) {
    const { sdk } = ctx;
    const held = (item: RegExp) => !!sdk.findInventoryItem(item);
    const withdraw = ['Redberries', 'Pot of flour', 'Ashes'].map(name => ({ name, count: 1 }));
    if (!held(water)) withdraw.push({ name: 'Bucket of water', count: 1 }, { name: 'Jug of water', count: 1 });
    await prepareQuestStep(ctx, { ...bank, withdraw });

    if (!held(flour)) {
        questPhase('prince-ali-paste-flour', 'Getting a pot of flour at the Lumbridge mill');
        await collectFlour(ctx, slots => prepareQuestStep(ctx, { ...bank, slots }));
    }
    if (!held(water)) {
        questPhase('prince-ali-paste-water', 'Filling a container at the Lumbridge fountain');
        await fillWaterContainer(ctx);
    }
    if (!held(berries)) {
        questPhase('prince-ali-paste-berries', 'Picking up redberries south of Varrock');
        await groundItem(ctx, berries, 3271, 3369);
    }
    if (!held(ashes)) await collectAshes(ctx, bank);
}
