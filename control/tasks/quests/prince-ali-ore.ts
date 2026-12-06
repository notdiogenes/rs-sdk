import { auditEvent } from '../../../sdk/audit-trace';
import { ensureQuestCoins, fillQuestWater } from './quest-world-supplies';
import { lootFromNpc, prepareQuestStep, questPhase, travel, type QuestContext, type QuestStepSupplies, type QuestBankVisit } from './shared';
import { gatherOre } from '../gather-ore';
import { ensureBronzeBar, ensureMiningPickaxe } from '../supply-requirements';

export { gatherOre as minePrinceOre } from '../gather-ore';

function supplyBank(ctx: QuestContext, bank: QuestStepSupplies) {
    return {
        withdraw: (items: readonly { id: number; name: string; count: number }[], slots: number, any?: boolean, visit?: QuestBankVisit) =>
            prepareQuestStep(ctx, { ...bank, slots, withdraw: items, withdrawAny: any, ...visit }),
        beforeTravel: bank.beforeBank,
    };
}

async function preparePrinceMining(ctx: QuestContext, bank: QuestStepSupplies, oreSlots: number) {
    await prepareQuestStep(ctx, { ...bank, slots: oreSlots + 1 });
    await ensureMiningPickaxe(ctx, supplyBank(ctx, bank));
}

async function collectClayDrop(ctx: QuestContext) {
    const name = 'Clay';
    const npc = 'Imp';
    const [x, z] = [3011, 3310];
    questPhase('prince-ali-ore-drop', { item: name, npc }, `Looking for ${name.toLowerCase()} dropped by ${npc.toLowerCase()}s`);
    await lootFromNpc(ctx, new RegExp(`^${name}$`, 'i'), new RegExp(`^${npc}$`, 'i'), x, z);
    const id = 434;
    if (!ctx.sdk.getInventory().some(item => item.id === id)) throw new Error(`Did not receive ${name} (item ${id}).`);
    auditEvent('milestone', 'prince-ali-ore-drop-acquired', { item: name, id, npc });
}

export function collectBronzeBar(ctx: QuestContext, bank: QuestStepSupplies) {
    return ensureBronzeBar(ctx, supplyBank(ctx, bank));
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
            await gatherOre(ctx, 'clay');
        } catch (error) {
            const player = sdk.getState()?.player;
            if (!(error instanceof Error) || !player || player.isDead || player.lifeId !== life || player.hp < 12) throw error;
            auditEvent('setback', 'prince-ali-clay-mining-unavailable', { message: error.message });
            await collectClayDrop(ctx);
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
