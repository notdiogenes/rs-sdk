import { auditEvent } from '../../sdk/audit-trace';
import { meleeEquipmentUpgrades, meleeWeaponScore } from '../melee-equipment';
import { ensureCoins } from './coin-supply';
import { questFood } from './quests/quest-combat';
import { openNearestQuestBank, prepareQuestStep, type QuestContext } from './quests/shared';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding } from './shop-supply';
import { resolveItemSupply } from './supply-sources';

export type MeleeKitOptions = {
    keep?: RegExp;
    /** Leave all other equipment alone, including a required disguise. */
    weaponOnly?: boolean;
    /** Prefer a higher prayer bonus for extended protected combat. */
    preferPrayerBonus?: boolean;
    protectedSlots?: readonly number[];
    /** Optionally take the strongest available dose on the same bank visit. */
    potion?: RegExp;
    funding?: PurchaseFunding;
    skipBank?: boolean;
};

const weapon = 3, body = 4;
const exceptWeapon = Array.from({ length: 14 }, (_, i) => i).filter(i => i !== weapon);
const shops = [
    { id: 'flynn-mithril', baseStock: 3, shopDelta: 10, npc: /^Flynn$/i, tile: [2951, 3386], itemId: 1428, slot: weapon, level: 20 },
    { id: 'flynn-steel', baseStock: 4, shopDelta: 10, npc: /^Flynn$/i, tile: [2951, 3386], itemId: 1424, slot: weapon, level: 5 },
    { id: 'flynn-iron', baseStock: 4, shopDelta: 10, npc: /^Flynn$/i, tile: [2951, 3386], itemId: 1420, slot: weapon, level: 1 },
    { id: 'wayne', baseStock: 2, shopDelta: 10, npc: /^Wayne$/i, tile: [2973, 3312], itemId: 1101, slot: body, level: 1 },
    { id: 'horvik', baseStock: 3, shopDelta: 20, npc: /^Horvik$/i, tile: [3229, 3438], itemId: 1101, slot: body, level: 1 },
] as const;

function gear(ctx: QuestContext, options: MeleeKitOptions) {
    return meleeEquipmentUpgrades(ctx, false, options.weaponOnly ? exceptWeapon : options.protectedSlots);
}
const report = (result: Parameters<Parameters<ReturnType<typeof gear>['equipAvailable']>[0]>[0]) =>
    auditEvent('check', 'quest-combat-gear', { ...result, outcome: result.equipped ? 'complete' : 'unconfirmed' });

/** Prefer usable items already held by the player. Preserve quest-specific slots. */
export async function equipMeleeUpgrades(ctx: QuestContext, options: MeleeKitOptions = {}) {
    const { sdk, bot } = ctx;
    const kit = gear(ctx, options);
    await kit.equipAvailable(report);
    if (options.skipBank || (options.weaponOnly && hasWeapon(ctx))) return;
    const attempted = new Set<number>();
    for (;;) {
        await openNearestQuestBank(ctx);
        try {
            const stock = sdk.getBankItems();
            const potion = options.potion;
            if (potion && !sdk.findInventoryItem(potion) && sdk.getInventory().length < 26) {
                const dose = stock.filter(i => i.count && potion.test(i.name)).sort((a, b) => b.name.localeCompare(a.name))[0];
                if (dose) {
                    const taken = await bot.withdrawItem(dose, 1, { asNote: false });
                    if (!taken.success) auditEvent('check', 'quest-prayer-potion-withdrawal', { outcome: 'failed', message: taken.message });
                }
            }
            const candidates = kit.bestBanked(stock.filter(item => !attempted.has(item.id)))
                .slice(0, Math.max(0, 27 - sdk.getInventory().length));
            if (!candidates.length) return;
            for (const item of candidates) {
                attempted.add(item.id);
                const result = await bot.withdrawItem(item, 1, { asNote: false });
                if (!result.success) auditEvent('check', 'quest-combat-gear-withdrawal', { outcome: 'failed', item: item.name, message: result.message });
            }
        } finally {
            const closed = await bot.closeBank();
            if (!closed.success) throw new Error(closed.message);
        }
        await kit.equipAvailable(report);
    }
}

function hasWeapon({ sdk }: QuestContext) {
    const attack = sdk.getSkill('Attack')?.baseLevel ?? 1;
    return sdk.getEquipment().some(item => item.slot === weapon && meleeWeaponScore(item.name, attack) !== undefined);
}

/** A weapon and body protection are required before a melee expedition. */
export async function ensureMeleeKit(ctx: QuestContext, options: MeleeKitOptions = {}) {
    const { sdk } = ctx;
    const armed = () => hasWeapon(ctx);
    if (options.weaponOnly && armed()) return;
    const keep = new RegExp([options.keep?.source, questFood.source, 'coins|mace|chainbody|climbing boots'].filter(Boolean).join('|'), 'i');
    const bank = { bank: 'nearest' as const, keep };
    if (!options.skipBank) await prepareQuestStep(ctx, { ...bank, slots: 2 });
    await equipMeleeUpgrades(ctx, options);
    for (const slot of options.weaponOnly ? [weapon] : [weapon, body]) {
        const equipped = slot === weapon ? armed : () => sdk.getEquipment().some(i => i.slot === body);
        if (equipped()) continue;
        if (options.protectedSlots?.includes(slot)) throw new Error('Required melee slot is reserved.');
        const goal = slot === weapon ? 'Melee weapon' : 'Body armour';
        const result = await resolveItemSupply(ctx, {
            name: goal, count: () => Number(equipped()),
            sources: shops.filter(s => s.slot === slot && (s.id !== 'flynn-mithril' || options.preferPrayerBonus)).map(shop => ({
                id: shop.id,
                unavailable: () => (sdk.getSkill(slot === weapon ? 'Attack' : 'Defence')?.baseLevel ?? 1) < shop.level
                    ? 'Insufficient combat level' : undefined,
                async acquire() {
                    await buyShopSupply(ctx, { id: shop.id, npc: shop.npc, tile: shop.tile, itemId: shop.itemId,
                        baseStock: shop.baseStock, shopDelta: shop.shopDelta },
                        () => Number(!equipped() && !sdk.getInventory().some(i => i.id === shop.itemId)), {
                            reserveCoins: options.funding?.reserveCoins,
                            fund: options.funding?.fund ?? (target => ensureCoins(ctx, target, { ...bank, slots: 2 },
                                undefined, { reserveBread: true, protectFood: true })),
                        });
                    await gear(ctx, options).equipAvailable(report);
                },
                recover: error => error instanceof ShopSupplyError,
            })),
        });
        if (result.shortage) throw new Error(goal + ' unavailable: ' + result.blocker);
    }
}
