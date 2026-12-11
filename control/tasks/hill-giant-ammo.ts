import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import type { rangedEquipment } from '../melee-equipment';
import { buyShopSupply, ShopSupplyError } from './shop-supply';
import { resolveItemSupply } from './supply-sources';
import { smithThrowingKnives, throwingKnifeRecipes } from './throwing-knives';
import type { TaskCheckpoint } from './update-checkpoint';

const catherbyArcheryShop = [2822, 3442] as const;
const bronzeArrow = { id: 882, name: 'Bronze arrow', count: 1 };
const coinId = 995;
const maxTrainingArrowPurchase = 100;
const trainingArrowBudget = 1000;
const trainingKnifeBatch = 100;
const weaponSlot = 3;

type RangedGear = ReturnType<typeof rangedEquipment>;

type Options = {
    phase: (name: string, label: string) => void;
    reportEquipment: Parameters<RangedGear['equip']>[0];
    keep?: RegExp;
    checkpoint?: TaskCheckpoint;
};

/** Restock from the caller’s open bank, then try purchasing and smithing eligible ammunition. */
export async function restockHillGiantAmmo(ctx: ScriptContext, ranged: RangedGear, options: Options) {
    const { sdk, bot } = ctx;
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const ready = () => Number(!!ranged.projectile());
    const required = (result: { success: boolean; message: string }) => {
        if (!result.success) throw new Error(result.message);
    };
    const hasWeapon = (id: number) => count(id) > 0 || sdk.getEquipment()
        .some(item => item.slot === weaponSlot && item.id === id && item.count > 0);

    async function withdrawWeapon(id: number) {
        const weapon = sdk.getBankItems().find(item => item.id === id && item.count > 0);
        if (!hasWeapon(id) && weapon) required(await bot.withdrawItem(weapon, 1, { asNote: false }));
    }

    async function withdrawTrainingGear() {
        try {
            const stock = sdk.getBankItems();
            const kit = ranged.loadout(stock);
            if (kit) {
                if (!kit.thrown) await withdrawWeapon(kit.weapon.id);
                const ammo = sdk.getBankItems().find(item => item.id === kit.ammo.id && item.count > 0);
                if (ammo) required(await bot.withdrawItem(ammo, -1, { asNote: false }));
            } else {
                // Include banked bows when deciding whether a shop purchase would make a working kit.
                const prospective = ranged.loadout([...stock, bronzeArrow]);
                if (prospective?.ammo.id === bronzeArrow.id) {
                    await withdrawWeapon(prospective.weapon.id);
                    const coins = sdk.getBankItems().find(item => item.id === coinId && item.count > 0);
                    const amount = Math.min(coins?.count ?? 0, trainingArrowBudget - count(coinId));
                    if (coins && amount > 0) required(await bot.withdrawItem(coins, amount, { asNote: false }));
                }
            }
        } finally {
            if (sdk.isBankOpen()) {
                required(await bot.closeBank());
                if (sdk.isBankOpen()) throw new Error('Training bank is still open after restocking.');
            }
        }
        await ranged.equip(options.reportEquipment);
    }

    async function buyTrainingArrows() {
        options.phase('hill-giant-ammo', 'Restocking Bronze arrows at Hickton’s Archery Emporium');
        const { acquired } = await buyShopSupply(ctx, {
            id: 'hickton-training-arrows', npc: /^hickton$/i, tile: catherbyArcheryShop,
            itemId: bronzeArrow.id, stackable: true,
        }, () => maxTrainingArrowPurchase, { budget: trainingArrowBudget });
        auditEvent('milestone', 'hill-giant-ammo-purchased', { item: bronzeArrow.name, quantity: acquired });
        await ranged.equip(options.reportEquipment);
    }

    // A food or loot bank visit also tops up equipment already in use.
    if (ready()) {
        await withdrawTrainingGear();
        if (ready()) return;
    }

    const permittedKnives = throwingKnifeRecipes.filter(recipe => ranged.canUse([{ ...recipe, count: 1 }])).map(recipe => recipe.id);
    const outcome = await resolveItemSupply(ctx, {
        name: 'Hill Giant Ranged loadout', count: ready, checkpoint: options.checkpoint,
        sources: [
            { id: 'bank-ammo', acquire: withdrawTrainingGear, unavailable: () => !sdk.isBankOpen() ? 'Bank already checked' : undefined },
            { id: 'buy-hickton-bronze-arrows', acquire: buyTrainingArrows, recover: error => error instanceof ShopSupplyError,
                unavailable() {
                    if (ranged.loadout([bronzeArrow])?.ammo.id !== bronzeArrow.id) return 'No eligible bow with permitted Bronze arrows';
                    if (!count(coinId)) return 'No coins available for Hickton';
                } },
            { id: 'smith-training-knives', unavailable: () => !permittedKnives.length ? 'No permitted throwing knife recipe' : undefined,
                async acquire() {
                    await smithThrowingKnives(ctx, trainingKnifeBatch, {
                        ids: permittedKnives, keep: options.keep, checkpoint: options.checkpoint,
                        phase: label => options.phase('hill-giant-ammo', label),
                    });
                    await ranged.equip(options.reportEquipment);
                } },
        ],
    });
    if (outcome.shortage) {
        const reasons = outcome.failures.map(({ source, reason }) => source + ' · ' + reason).join(', ');
        throw new Error('Hill Giant Ranged training could not equip a weapon with usable ammunition.' + (reasons ? ' ' + reasons : ''));
    }
}
