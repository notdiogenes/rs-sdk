import { auditEvent } from '../../../sdk/audit-trace';
import { collectFlour } from './flour';
import { ensureQuestCoins, fillQuestWater } from './quest-world-supplies';
import { buyQuestSupply, groundItem, prepareQuestStep, questPhase, travel, walk, type QuestContext, type QuestStepSupplies } from './shared';

const berries = /^redberries$/i;
const flour = /^pot of flour$/i;
const water = /^(?:bucket|jug) of water$/i;
const ashes = /^ashes$/i;
const axe = /^(?:bronze|iron|steel|black|mithril|adamant|rune) axe$/i;
const tinderbox = /^tinderbox$/i;
const logs = /^logs$/i;
const generalStore = /^shop (?:keeper|assistant)$/i;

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
        const purchaseCost = (needsAxe && !hasAxe() ? 25 : 0) + (!held(tinderbox) ? 5 : 0);
        if (purchaseCost) await ensureQuestCoins(ctx, purchaseCost, bank);
        if (needsAxe && !hasAxe()) {
            await travel(ctx, 3231, 3203, 4);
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
        await fillQuestWater(ctx);
    }
    if (!held(berries)) {
        questPhase('prince-ali-paste-berries', 'Picking up redberries south of Varrock');
        await groundItem(ctx, berries, 3271, 3369);
    }
    if (!held(ashes)) await collectAshes(ctx, bank);
}
