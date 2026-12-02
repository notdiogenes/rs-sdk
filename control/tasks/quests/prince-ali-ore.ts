import { auditEvent } from '../../../sdk/audit-trace';
import { ensureQuestCoins, fillQuestWater } from './quest-world-supplies';
import { buyQuestSupply, groundItem, lootFromNpc, prepareQuestStep, questPhase, travel, type QuestContext, type QuestStepSupplies } from './shared';
import { toolkitLoc } from './toolkit-quest';

const deposits = {
    clay: { name: 'Clay', id: 434, rocks: [2108, 2109], sites: [[2986, 3239], [3178, 3371], [2939, 3286]] },
    copper: { name: 'Copper ore', id: 436, rocks: [2090, 2091], sites: [[2978, 3246], [3285, 3365], [3298, 3316]] },
    tin: { name: 'Tin ore', id: 438, rocks: [2094, 2095], sites: [[2984, 3237], [3285, 3365], [3174, 3365]] },
} as const;

async function tryBuyPrinceBronzeBar(ctx: QuestContext, bank: QuestStepSupplies): Promise<boolean> {
    const { sdk } = ctx;
    const held = () => sdk.getInventory().some(item => item.id === 2349);
    if (held()) return true;
    const life = sdk.getState()?.player?.lifeId;
    const maximumPrice = 16;
    try {
        questPhase('prince-ali-buy-bronze', 'Buying a bronze bar from Shantay at the Al Kharid pass');
        await prepareQuestStep(ctx, { ...bank, slots: 1 + Number(!sdk.findInventoryItem(/^coins$/i)) });
        const possibleGateFee = (sdk.getState()?.player?.worldX ?? 0) < 3268 ? 10 : 0;
        await ensureQuestCoins(ctx, maximumPrice + possibleGateFee, bank);
        await travel(ctx, 3304, 3124, 3);
        await buyQuestSupply(ctx, /^shantay$/i, 'Bronze bar', maximumPrice);
        await sdk.waitForCondition(held, 6_000);
        auditEvent('milestone', 'prince-ali-bronze-bought', { item: 'Bronze bar', id: 2349, source: 'Shantay' });
    } catch (error) {
        const player = sdk.getState()?.player;
        if (!(error instanceof Error) || !player || player.isDead || player.lifeId !== life) throw error;
        auditEvent('setback', 'prince-ali-bronze-shop-unavailable', { message: error.message });
    }
    return held();
}

async function preparePrinceMining(ctx: QuestContext, bank: QuestStepSupplies, oreSlots: number) {
    const { sdk } = ctx;
    const tiers = [['bronze', 1], ['iron', 1], ['steel', 6], ['mithril', 21], ['adamant', 31], ['rune', 41]] as const;
    const hasPickaxe = () => tiers.some(([metal, level]) => {
        if ((sdk.getSkill('Mining')?.level ?? 1) < level) return false;
        const item = new RegExp(`^${metal} pickaxe$`, 'i');
        return !!(sdk.findInventoryItem(item) || sdk.findEquipmentItem(item));
    });
    const missing = !hasPickaxe();
    await prepareQuestStep(ctx, { ...bank, slots: oreSlots + Number(missing),
        withdraw: missing ? [{ name: 'Bronze pickaxe', count: 1 }] : [] });
    if (hasPickaxe()) return;
    try {
        await groundItem(ctx, /^bronze pickaxe$/i, 2963, 3216);
    } catch (error) {
        if (!(error instanceof Error) || !/^Could not find/.test(error.message)) throw error;
        await ensureQuestCoins(ctx, 12, bank);
        await travel(ctx, 3231, 3203, 4);
        await buyQuestSupply(ctx, /^bob$/i, 'Bronze pickaxe', 12);
    }
}

export async function minePrinceOre(ctx: QuestContext, ore: keyof typeof deposits) {
    const { bot, sdk } = ctx;
    const { name, id, rocks, sites } = deposits[ore];
    const held = () => sdk.getInventory().some(item => item.id === id);
    if (held()) return;
    const life = sdk.getState()?.player?.lifeId;
    const rockIds: readonly number[] = rocks;
    let feedback = 'No reachable active rock';
    for (const [x, z] of sites) {
        questPhase('prince-ali-mine-ore', { ore: name, x, z }, `Looking for ${name.toLowerCase()} rocks near (${x}, ${z})`);
        try {
            await travel(ctx, x, z, 3);
        } catch (error) {
            const player = sdk.getState()?.player;
            if (!(error instanceof Error) || !player || player.isDead || player.lifeId !== life) throw error;
            feedback = error.message;
            auditEvent('setback', 'prince-ali-ore-site-unreachable', { ore: name, x, z, message: feedback });
            continue;
        }

        const siteDeadline = (sdk.getState()?.tick ?? 0) + 120;
        const attempted = new Map<string, number>();
        const key = (rock: { x: number; z: number }) => `${rock.x},${rock.z}`;
        while (!held() && (sdk.getState()?.tick ?? siteDeadline) < siteDeadline) {
            const player = sdk.getState()?.player;
            if (!player || player.isDead || player.lifeId !== life) throw new Error(`Lost player while looking for ${name}.`);
            const candidates = (await sdk.scanNearbyLocs(10)).filter(rock => rockIds.includes(rock.id) && rock.reachable !== false)
                .sort((a, b) => (attempted.get(key(a)) ?? -1) - (attempted.get(key(b)) ?? -1) || a.distance - b.distance);
            const rock = candidates[0];
            if (rock) {
                const tile = key(rock);
                attempted.set(tile, sdk.getState()?.tick ?? siteDeadline);
                const sides: [number, number][] = [[rock.x + 1, rock.z], [rock.x - 1, rock.z], [rock.x, rock.z + 1], [rock.x, rock.z - 1]];
                const distance = ([sx, sz]: [number, number]) => Math.abs(sx - player.worldX) + Math.abs(sz - player.worldZ);
                for (const [sx, sz] of sides.sort((a, b) => distance(a) - distance(b))) {
                    if (distance([sx, sz]) && (!await sdk.canRouteToTile(player.level, player.worldX, player.worldZ, sx, sz, 50) ||
                        !(await bot.walkTo(sx, sz, 0, { timeout: 5_000 })).success)) continue;
                    const live = (await sdk.scanNearbyLocs(5)).find(candidate => key(candidate) === tile && rockIds.includes(candidate.id));
                    if (!live) {
                        feedback = `Rock (${tile}) was depleted before the mining action`;
                    } else {
                        const mined = await bot.mineRock(live, { timeout: 9_000 });
                        feedback = `${mined.message} at rock (${tile})`;
                    }
                    break;
                }
            }
            if (!held()) await sdk.waitForTicks(3);
        }
        if (held()) {
            auditEvent('milestone', 'prince-ali-ore-mined', { ore: name, id, x, z, carried: 1 });
            return;
        }
        auditEvent('setback', 'prince-ali-ore-site-exhausted', { ore: name, x, z, message: feedback });
    }
    throw new Error(`Could not gather ${name} at the mapped sites. Last mining outcome: ${feedback}.`);
}

async function collectPrinceOreDrop(ctx: QuestContext, resource: 'clay' | 'bar') {
    const clay = resource === 'clay';
    const name = clay ? 'Clay' : 'Bronze bar';
    const npc = clay ? 'Imp' : 'Dwarf';
    const [x, z] = clay ? [3011, 3310] as const : [2999, 3449] as const;
    questPhase('prince-ali-ore-drop', { item: name, npc }, `Looking for ${name.toLowerCase()} dropped by ${npc.toLowerCase()}s`);
    await lootFromNpc(ctx, new RegExp(`^${name}$`, 'i'), new RegExp(`^${npc}$`, 'i'), x, z);
    const id = clay ? 434 : 2349;
    if (!ctx.sdk.getInventory().some(item => item.id === id)) throw new Error(`Did not receive ${name} (item ${id}).`);
    auditEvent('milestone', 'prince-ali-ore-drop-acquired', { item: name, id, npc });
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
        if (await tryBuyPrinceBronzeBar(ctx, bank)) return;
        const life = sdk.getState()?.player?.lifeId;
        try {
            await preparePrinceMining(ctx, bank, missingOre);
            await minePrinceOre(ctx, 'copper');
            await minePrinceOre(ctx, 'tin');
        } catch (error) {
            const player = sdk.getState()?.player;
            if (!(error instanceof Error) || !player || player.isDead || player.lifeId !== life ||
                player.hp < 16 || player.combatLevel < 25) throw error;
            auditEvent('setback', 'prince-ali-bronze-mining-unavailable', { message: error.message });
            await collectPrinceOreDrop(ctx, 'bar');
            return;
        }
    }

    const player = sdk.getState()?.player;
    if (!player || player.isDead) throw new Error('No active player to smelt a bronze bar.');
    const furnaces = [[3226, 3255], [3272, 3185], [2975, 3368]] as const;
    const distance = ([x, z]: readonly [number, number]) => Math.max(Math.abs(player.worldX - x), Math.abs(player.worldZ - z));
    let feedback = 'No furnace available';
    for (const [x, z] of [...furnaces].sort((a, b) => distance(a) - distance(b))) {
        try {
            questPhase('prince-ali-smelt-bronze', { x, z }, 'Smelting copper and tin into a bronze bar for Osman');
            await travel(ctx, x, z, 2);
            const action = await bot.useItemOnLoc(copperOre, await toolkitLoc(ctx, x, z, [2781]));
            if (!action.success) throw new Error(action.message);
            await sdk.waitForCondition(() => !!sdk.findInventoryItem(bronzeBar), 12_000);
            auditEvent('milestone', 'prince-ali-bronze-smelted', { id: 2349, x, z });
            return;
        } catch (error) {
            if (sdk.findInventoryItem(bronzeBar)) return;
            const current = sdk.getState()?.player;
            if (!(error instanceof Error) || !current || current.isDead || current.lifeId !== player.lifeId ||
                !sdk.findInventoryItem(copperOre) || !sdk.findInventoryItem(tinOre)) throw error;
            feedback = error.message;
            auditEvent('setback', 'prince-ali-furnace-unavailable', { x, z, message: feedback });
        }
    }
    throw new Error(`Could not smelt a bronze bar. Last furnace outcome: ${feedback}.`);
}

export async function collectSoftClay(ctx: QuestContext, bank: QuestStepSupplies) {
    const { bot, sdk } = ctx;
    const softClay = /^soft clay$/i;
    const clay = /^clay$/i;
    const water = /^(?:bucket|jug) of water$/i;
    await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Soft clay', count: 1 }] });
    if (sdk.findInventoryItem(softClay)) return;

    questPhase('prince-ali-soft-clay', 'Gathering clay and water for the key impression');
    await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Clay', count: 1 }] });
    if (!sdk.findInventoryItem(clay)) {
        const life = sdk.getState()?.player?.lifeId;
        try {
            await preparePrinceMining(ctx, bank, 1);
            await minePrinceOre(ctx, 'clay');
        } catch (error) {
            const player = sdk.getState()?.player;
            if (!(error instanceof Error) || !player || player.isDead || player.lifeId !== life || player.hp < 12) throw error;
            auditEvent('setback', 'prince-ali-clay-mining-unavailable', { message: error.message });
            await collectPrinceOreDrop(ctx, 'clay');
        }
    }

    if (!sdk.findInventoryItem(water)) {
        await prepareQuestStep(ctx, { ...bank, withdraw: [
            { name: 'Bucket of water', count: 1 }, { name: 'Jug of water', count: 1 },
        ] });
    }
    if (!sdk.findInventoryItem(water)) {
        await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Bucket', count: 1 }, { name: 'Jug', count: 1 }] });
        await fillQuestWater(ctx);
    }
    await bot.closeInterface();
    const waterItem = sdk.findInventoryItem(water);
    const clayItem = sdk.findInventoryItem(clay);
    if (!waterItem || !clayItem) throw new Error('Need clay and a container of water to make soft clay.');
    const mixed = await sdk.sendUseItemOnItem(waterItem.slot, clayItem.slot);
    if (!mixed.success) throw new Error(mixed.message);
    await sdk.waitForCondition(() => !!sdk.findInventoryItem(softClay), 8_000);
}
