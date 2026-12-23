import type { ScriptContext } from '../sdk/runner';
import { provisionCombatFood, hasPendingCombatFood } from './tasks/combat-food';
import type { TaskCheckpoint } from './tasks/update-checkpoint';
import { resolveItemSupply } from './tasks/supply-sources';

const foodNames = ['Shark', 'Manta ray', 'Sea turtle', 'Swordfish', 'Lobster', 'Salmon', 'Tuna', 'Trout',
    'Cake', '2/3 cake', 'Slice of cake', 'Cooked meat', 'Cooked chicken', 'Shrimps', 'Shrimp', 'Bread']
    .map(name => name.toLowerCase());
const shark = 385;

export function meleeFood(context: ScriptContext, checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = context;
    const target = (sdk.getSkill('Defence')?.baseLevel ?? 0) >= 40 ? 4 : 6;
    const carried = () => sdk.getInventory().filter(item => foodNames.includes(item.name.toLowerCase()) &&
        item.optionsWithIndex.some(option => /^eat$/i.test(option.text)));
    const banked = (name: string) => sdk.getBankItems().find(entry => entry.name.toLowerCase() === name && entry.count > 0);

    return {
        target,
        carried,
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
