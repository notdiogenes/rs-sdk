import { readFileSync } from 'node:fs';
import { countItems } from '../sdk/action-quantity';
import type { ScriptContext } from '../sdk/runner';
import type { BankItem } from '../sdk/types';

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

const metalRequirements: Record<string, number> = {
    bronze: 1, iron: 1, steel: 5, black: 10, mithril: 20, adamant: 30, rune: 40, granite: 50, dragon: 60,
};

const metalLevel = (name: string) => metalRequirements[name.toLowerCase().split(' ')[0]!] ?? 1;

function stat(page: string, name: string) {
    return Number(new RegExp(`^\\| ${name} \\| ([+-]?\\d+) \\|`, 'm').exec(page)?.[1] ?? 0);
}

export function meleeWeaponScore(name: string, attackLevel: number): number | undefined {
    const page = itemPage(name);
    if (!/\*\*Equipable\*\*\s*\|\s*Yes — Weapon/.test(page)) return;
    const strength = stat(page, 'Strength Bonus');
    const accuracy = Math.max(stat(page, 'Stab Attack'), stat(page, 'Slash Attack'), stat(page, 'Crush Attack'));
    if (strength <= 0 || accuracy <= 0 || attackLevel < metalLevel(name)) return;
    // Compare offensive bonuses and attack speed without assuming a particular opponent's defence.
    return (64 + strength) * (64 + accuracy) / (stat(page, 'Attack Speed') || 4);
}

const weaponSlot = 3;
const shieldSlot = 5;
const armourSlots: Readonly<Record<string, number>> = { Head: 0, Back: 1, Body: 4, Shield: shieldSlot, Legs: 7, Hands: 9, Feet: 10 };
const twoHanded = /\b(?:2h sword|halberd|spear|claws|longbow|shortbow|ogre bow|greataxe|scythe|sled|banner)\b/i;
const equipmentOption = /^(?:wear|wield|equip)$/i;

function armourRating(name: string) {
    const page = itemPage(name);
    if (!/\*\*Type\*\*\s*\|\s*Armour\s*\|/.test(page)) return;
    const wearSlot = /\*\*Equipable\*\*\s*\|\s*Yes — (\w+)\s*\|/.exec(page)?.[1];
    const slot = wearSlot === undefined ? undefined : armourSlots[wearSlot];
    if (slot === undefined) return;
    // Prioritize protection against melee. Use Strength as a tiebreaker.
    const defence = stat(page, 'Stab Defence') + stat(page, 'Slash Defence') + stat(page, 'Crush Defence');
    return { slot, score: defence * 100 + stat(page, 'Strength Bonus') };
}

export function meleeEquipmentUpgrades({ sdk, bot }: ScriptContext) {
    const rejected = new Map<number, string>();
    const level = (skill: string) => sdk.getSkill(skill)?.baseLevel ?? 0;
    const eligibility = () => ['Attack', 'Defence', 'Ranged', 'Magic'].map(level).join(':');

    function upgrade(item: { id: number; name: string }) {
        if (rejected.get(item.id) === eligibility()) return;
        const weapons = meleeWeaponScore(item.name, level('Attack'));
        const armour = weapons === undefined ? armourRating(item.name) : undefined;
        if (armour && level('Defence') < metalLevel(item.name)) return;
        const rating = weapons === undefined ? armour : { slot: weaponSlot, score: weapons };
        if (!rating) return;
        const equipment = sdk.getEquipment();
        if (rating.slot === shieldSlot && equipment.some(entry => entry.slot === weaponSlot && twoHanded.test(entry.name))) return;
        const previous = equipment.find(entry => entry.slot === rating.slot);
        const previousScore = previous ? rating.slot === weaponSlot
            ? meleeWeaponScore(previous.name, 99)
            : armourRating(previous.name)?.score : 0;
        // Preserve equipment whose melee stats are unknown.
        if (previousScore === undefined || rating.score <= previousScore) return;
        return { ...rating, previous };
    }

    function bestCarried() {
        return sdk.getInventory().flatMap(item => {
            if (!item.optionsWithIndex.some(option => equipmentOption.test(option.text))) return [];
            const rating = upgrade(item);
            if (!rating) return [];
            // Equipping a two-handed weapon can return both the weapon and shield to the backpack.
            if (rating.slot === weaponSlot && twoHanded.test(item.name) && rating.previous &&
                sdk.getInventory().length >= 28 && sdk.getEquipment().some(entry => entry.slot === shieldSlot)) return [];
            return [{ item, ...rating }];
        }).sort((a, b) => Number(b.slot === weaponSlot) - Number(a.slot === weaponSlot) || b.score - a.score)[0];
    }

    function bestBanked(items: readonly BankItem[]) {
        const best = new Map<number, { item: BankItem; score: number }>();
        for (const item of items) {
            if (item.count <= 0) continue;
            const rating = upgrade(item);
            if (rating && rating.score > (best.get(rating.slot)?.score ?? 0)) {
                best.set(rating.slot, { item, score: rating.score });
            }
        }
        if (twoHanded.test(best.get(weaponSlot)?.item.name ?? '')) best.delete(shieldSlot);
        return [...best.values()].map(({ item }) => item);
    }

    async function equipAvailable(report: (result: {
        equipped: boolean; slot: number; item: string; previous?: string; message: string;
    }) => void) {
        for (let candidate = bestCarried(); candidate; candidate = bestCarried()) {
            const { item, slot, previous } = candidate;
            const before = sdk.getEquipment().map(entry => ({
                ...entry, returnedCount: entry.count + countItems(sdk.getInventory(), entry.id),
            }));
            const result = await bot.equipItem(item);
            const after = sdk.getEquipment();
            const equipped = after.some(entry => entry.slot === slot && entry.id === item.id);
            if (equipped) {
                const displaced = before.filter(old => !after.some(entry => entry.slot === old.slot && entry.id === old.id));
                if (displaced.length) await sdk.waitForCondition(state =>
                    displaced.every(old => countItems(state.inventory, old.id) >= old.returnedCount), 4000);
            } else {
                rejected.set(item.id, eligibility());
            }
            report({ equipped, slot, item: item.name, previous: previous?.name, message: result.message });
        }
    }

    return { upgrade, bestCarried, bestBanked, equipAvailable };
}
