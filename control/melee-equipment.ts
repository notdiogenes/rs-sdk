import { readFileSync } from 'node:fs';
import { countItems } from '../sdk/action-quantity';
import type { ScriptContext } from '../sdk/runner';

const itemPages = new Map<string, string>();

function itemPage(name: string) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    let page = itemPages.get(slug);
    if (page === undefined) {
        try {
            page = readFileSync(new URL(`../wiki/items/${slug}.md`, import.meta.url), 'utf8');
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
            page = '';
        }
        itemPages.set(slug, page);
    }
    return page;
}

export function stackableLoot({ name, count }: { name: string; count: number }) {
    return count > 1 || /\*\*Stackable\*\*\s*\|\s*Yes/i.test(itemPage(name));
}

const attackRequirements: Record<string, number> = {
    bronze: 1, iron: 1, steel: 5, black: 10, mithril: 20, adamant: 30, rune: 40, granite: 50, dragon: 60,
};

function stat(page: string, name: string) {
    return Number(new RegExp(`^\\| ${name} \\| ([+-]?\\d+) \\|`, 'm').exec(page)?.[1] ?? 0);
}

export function meleeWeaponScore(name: string, attackLevel: number): number | undefined {
    const page = itemPage(name);
    if (!/\*\*Equipable\*\*\s*\|\s*Yes — Weapon/.test(page)) return;
    const strength = stat(page, 'Strength Bonus');
    const accuracy = Math.max(stat(page, 'Stab Attack'), stat(page, 'Slash Attack'), stat(page, 'Crush Attack'));
    if (strength <= 0 || accuracy <= 0 || attackLevel < (attackRequirements[name.toLowerCase().split(' ')[0]!] ?? 1)) return;
    // Compare offensive bonuses and attack speed without assuming a particular opponent's defence.
    return (64 + strength) * (64 + accuracy) / (stat(page, 'Attack Speed') || 4);
}

export function meleeWeaponUpgrades({ sdk, bot }: ScriptContext) {
    const rejectedAtLevel = new Map<number, number>();
    const wielded = () => sdk.getEquipment().find(item => item.slot === 3);
    const attack = () => sdk.getSkill('Attack')?.baseLevel ?? 0;
    const score = (item: { id: number; name: string }, level: number) =>
        rejectedAtLevel.get(item.id) === level ? undefined : meleeWeaponScore(item.name, level);
    function upgradeScore(item: { id: number; name: string }) {
        const level = attack();
        const current = wielded();
        // An equipped weapon with an unknown rating is preserved until it can be compared.
        const currentScore = current ? meleeWeaponScore(current.name, 99) : 0;
        const candidate = score(item, level);
        return currentScore !== undefined && candidate !== undefined && candidate > currentScore ? candidate : 0;
    }
    function bestCarried() {
        return sdk.getInventory().filter(item => upgradeScore(item) > 0)
            .sort((a, b) => upgradeScore(b) - upgradeScore(a))[0];
    }
    async function equipBest() {
        const item = bestCarried();
        if (!item || sdk.getInventory().length >= 28) return;
        const previous = wielded();
        const previousCount = previous ? countItems(sdk.getInventory(), previous.id) : 0;
        const result = await bot.equipItem(item);
        const equipped = wielded()?.id === item.id;
        if (!equipped) {
            rejectedAtLevel.set(item.id, attack());
        } else if (previous) {
            await sdk.waitForCondition(state => countItems(state.inventory, previous.id) > previousCount, 4000);
        }
        return { equipped, item: item.name, previous: previous?.name, message: result.message };
    }
    return { upgradeScore, bestCarried, equipBest };
}
