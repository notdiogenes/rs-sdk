import { meleeFoodNames, meleeFoodTripTarget, cookedSharkId as shark } from './combat-food-policy';
import type { ScriptContext } from '../sdk/runner';
import { provisionCombatFood, hasPendingCombatFood } from './tasks/combat-food';
import type { TaskCheckpoint } from './tasks/update-checkpoint';
import { resolveItemSupply } from './tasks/supply-sources';

export function meleeFood(context: ScriptContext, checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = context;
    const target = meleeFoodTripTarget(sdk.getSkill('Defence')?.baseLevel ?? 0);
    const foodNames: readonly string[] = meleeFoodNames;
    const carried = () => sdk.getInventory().filter(item => foodNames.includes(item.name.toLowerCase()) &&
        item.optionsWithIndex.some(option => /^eat$/i.test(option.text)));
    const banked = (name: string) => sdk.getBankItems().find(entry => entry.name.toLowerCase() === name && entry.count > 0);

    return {
        target,
        carried,
        /** Evaluate the trip against the latest open-bank stock, preferring
         * the existing food order and keeping carried food ahead of equivalent
         * banked food. Do this after banking noted supplies and loot. */
        retainedForTrip() {
            const retained = new Map<number, number>();
            let remaining = target;
            for (const name of foodNames) {
                for (const item of carried().filter(row => row.name.toLowerCase() === name)) {
                    const keep = Math.min(remaining, item.count);
                    if (keep) retained.set(item.id, (retained.get(item.id) ?? 0) + keep);
                    remaining -= keep;
                }
                remaining = Math.max(0, remaining - (banked(name)?.count ?? 0));
                if (!remaining) break;
            }
            return retained;
        },
        next() {
            const items = carried();
            return items.find(item => item.id === shark) ?? items[0];
        },
        needsHealing({ hp, maxHp }: { hp: number; maxHp: number }) {
            return hp <= Math.min(maxHp - 1, Math.max(10, Math.ceil(maxHp / 2)));
        },
        async withdraw() {
            const missing = Math.max(0, target - carried().length);
            if (missing || hasPendingCombatFood()) await provisionCombatFood(context, {
                missing, acceptable: item => foodNames.includes(item.name.toLowerCase()), checkpoint,
            });
            await resolveItemSupply(context, {
                name: 'combat food', target, count: () => carried().length,
                sources: foodNames.map(name => ({
                    id: `bank-${name.replace(/[^a-z0-9]+/g, '-')}`,
                    unavailable: () => banked(name) ? undefined : 'No matching food in the bank',
                    async acquire(missing) {
                        const item = banked(name);
                        if (!item) return;
                        const result = await bot.withdrawItem(item, Math.min(item.count, missing), { asNote: false });
                        if (!result.success) throw new Error(result.message);
                    },
                })),
            });
        },
    };
}
