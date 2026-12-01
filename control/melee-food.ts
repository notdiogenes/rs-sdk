import type { ScriptContext } from '../sdk/runner';

const foodNames = ['Shark', 'Manta ray', 'Sea turtle', 'Swordfish', 'Lobster', 'Salmon', 'Tuna', 'Trout',
    'Cake', '2/3 cake', 'Slice of cake', 'Cooked meat', 'Cooked chicken', 'Shrimps', 'Shrimp', 'Bread']
    .map(name => name.toLowerCase());
const shark = 385;

export function meleeFood({ sdk, bot }: ScriptContext) {
    const target = (sdk.getSkill('Defence')?.baseLevel ?? 0) >= 40 ? 4 : 6;
    const carried = () => sdk.getInventory().filter(item => foodNames.includes(item.name.toLowerCase()) &&
        item.optionsWithIndex.some(option => /^eat$/i.test(option.text)));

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
            for (const name of foodNames) {
                const remaining = target - carried().length;
                if (remaining <= 0) break;
                const item = sdk.getBankItems().find(entry => entry.name.toLowerCase() === name);
                if (!item) continue;
                const result = await bot.withdrawItem(item, Math.min(item.count, remaining), { asNote: false });
                if (!result.success) throw new Error(result.message);
            }
        },
    };
}
