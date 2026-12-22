import { readFileSync } from 'node:fs';
import { countItems } from '../sdk/action-quantity';
import type { ScriptContext } from '../sdk/runner';
import type { BankItem, CombatStyleState } from '../sdk/types';
import { defaultBlockedRangedAmmo, rangedAmmoKey } from './ranged-training-ammo';
import { resolveItemSupply } from './tasks/supply-sources';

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

type EquipmentReport = (result: {
    equipped: boolean; slot: number; item: string; previous?: string; message: string;
}) => void;

export function meleeEquipmentUpgrades({ sdk, bot }: ScriptContext, ranged = false, protectedSlots: readonly number[] = []) {
    const rejected = new Map<number, string>();
    const level = (skill: string) => sdk.getSkill(skill)?.baseLevel ?? 0;
    const eligibility = () => ['Attack', 'Defence', 'Ranged', 'Magic'].map(level).join(':');

    function upgrade(item: { id: number; name: string }) {
        if (rejected.get(item.id) === eligibility()) return;
        const weapons = ranged ? undefined : meleeWeaponScore(item.name, level('Attack'));
        const armour = weapons === undefined ? armourRating(item.name) : undefined;
        if (armour && level('Defence') < metalLevel(item.name)) return;
        const rating = weapons === undefined ? armour : { slot: weaponSlot, score: weapons };
        if (!rating || protectedSlots.includes(rating.slot)) return;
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
            if (!item.optionsWithIndex?.some(option => equipmentOption.test(option.text))) return [];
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

    async function equipAvailable(report: EquipmentReport) {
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

export async function equipBankedMeleeGear(context: ScriptContext, options: {
    equipment: ReturnType<typeof meleeEquipmentUpgrades>;
    equipBest: () => Promise<void>;
    depositBackpack: () => Promise<void>;
    beforeWithdraw?: () => void;
    beforeReturn?: () => void;
    onWithdrawalFailure?: (item: BankItem, message: string) => void;
}) {
    const { sdk, bot } = context;
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const attempted = new Set<number>();
    const requireSuccess = (result: { success: boolean; message: string }) => {
        if (!result.success) throw new Error(result.message);
    };
    for (;;) {
        const candidates = options.equipment.bestBanked(sdk.getBankItems().filter(item => !attempted.has(item.id)));
        if (!candidates.length) return;
        options.beforeWithdraw?.();
        const initial = new Map(candidates.map(item => [item.id, count(item.id)]));
        const result = await resolveItemSupply(context, {
            name: 'banked combat upgrades', target: candidates.length,
            count: () => candidates.filter(item => count(item.id) > initial.get(item.id)!).length,
            sources: candidates.map(item => ({
                id: `bank-gear-${item.id}`,
                async acquire() {
                    attempted.add(item.id);
                    const withdrawal = await bot.withdrawItem(item, 1, { asNote: false });
                    if (!withdrawal.success) options.onWithdrawalFailure?.(item, withdrawal.message);
                },
            })),
        });
        if (!result.count) continue;
        requireSuccess(await bot.closeBank());
        await options.equipBest();
        options.beforeReturn?.();
        requireSuccess(await bot.openBank());
        await options.depositBackpack();
    }
}

const ammoSlot = 13;
type RangedItem = Pick<BankItem, 'id' | 'name' | 'count'>;
type RangedLoadout = { weapon: RangedItem; ammo: RangedItem; thrown: boolean; score: number };

function ammoFamily(name: string) {
    if (/^ogre arrows?$/i.test(name)) return 'ogre';
    if (/\bbolts?(?:\(p\))?$/i.test(name)) return 'bolts';
    if (/\barrows?(?:\(p\))?$/i.test(name)) return 'arrows';
}

function weaponFamily(name: string) {
    if (/^ogre bow$/i.test(name)) return 'ogre';
    if (/\bcrossbow$/i.test(name)) return 'bolts';
    if (/\b(?:shortbow|longbow)$/i.test(name)) return 'arrows';
    if (/\b(?:dart|knife|javelin|thrownaxe)(?:\(p\))?$/i.test(name)) return 'thrown';
}

export function rangedLoadouts(items: readonly RangedItem[], level: number, blockedAmmo: readonly string[] = defaultBlockedRangedAmmo,
    allowedAmmo?: readonly string[]): RangedLoadout[] {
    const blocked = new Set(blockedAmmo);
    const allowed = allowedAmmo && new Set(allowedAmmo);
    const permitted = (item: RangedItem) => {
        const key = rangedAmmoKey(item.name);
        return allowed ? allowed.has(key) : !blocked.has(key);
    };
    const stock = new Map<number, RangedItem>();
    for (const item of items) {
        if (item.count <= 0) continue;
        stock.set(item.id, { ...item, count: item.count + (stock.get(item.id)?.count ?? 0) });
    }
    const ammo = [...stock.values()].flatMap(item => {
        if (!permitted(item)) return [];
        const family = ammoFamily(item.name);
        const page = family && itemPage(item.name);
        return page && /\*\*Equipable\*\*\s*\|\s*Yes — Ammo/.test(page)
            ? [{ item, family, requirement: stat(page, 'Level Requirement'), bonus: stat(page, 'Range Bonus') }]
            : [];
    });
    return [...stock.values()].flatMap(weapon => {
        const family = weaponFamily(weapon.name);
        const page = family && itemPage(weapon.name);
        if (!page || !/\*\*Equipable\*\*\s*\|\s*Yes — Weapon/.test(page)) return [];
        const requirement = stat(page, 'Level Requirement') || 1;
        if (requirement > level) return [];
        const accuracy = stat(page, 'Range Attack');
        const speed = stat(page, 'Attack Speed') || 4;
        const score = (bonus: number) => (64 + accuracy) * (64 + bonus) / speed;
        if (family === 'thrown') {
            return permitted(weapon) ? [{ weapon, ammo: weapon, thrown: true, score: score(stat(page, 'Range Bonus')) }] : [];
        }
        return ammo.filter(entry => entry.family === family && entry.requirement <= requirement)
            .map(entry => ({ weapon, ammo: entry.item, thrown: false, score: score(entry.bonus) }));
    }).sort((a, b) => b.score - a.score || b.ammo.count - a.ammo.count);
}

export function rangedTrainingStyle(combat: CombatStyleState | undefined) {
    const styles = combat?.styles.filter(style => style.trainsSkills.includes('Ranged'));
    return styles?.find(style => style.type === 'Rapid') ?? styles?.[0];
}

export function rangedEquipment({ sdk, bot }: ScriptContext, blockedAmmo: readonly string[] = defaultBlockedRangedAmmo,
    allowedAmmo?: readonly string[]) {
    const level = () => sdk.getSkill('Ranged')?.baseLevel ?? 0;
    const equipped = () => sdk.getEquipment().filter(item => item.slot === weaponSlot || item.slot === ammoSlot);
    const usable = () => sdk.getInventory().filter(item => item.optionsWithIndex.some(option => equipmentOption.test(option.text)));
    const held = () => [...equipped(), ...usable()];
    const loadout = (bank: readonly RangedItem[] = []) => rangedLoadouts([...held(), ...bank], level(), blockedAmmo, allowedAmmo)[0];
    const projectile = () => rangedLoadouts(equipped(), level(), blockedAmmo, allowedAmmo)[0]?.ammo;

    function upgrade(item: RangedItem) {
        const current = loadout();
        return rangedLoadouts([...held(), item], level(), blockedAmmo, allowedAmmo).some(candidate =>
            (candidate.weapon.id === item.id || candidate.ammo.id === item.id) && candidate.score > (current?.score ?? 0));
    }

    async function equip(report: EquipmentReport) {
        const kit = loadout();
        if (!kit) return;
        const slots = kit.thrown ? [[weaponSlot, kit.weapon]] as const
            : [[ammoSlot, kit.ammo], [weaponSlot, kit.weapon]] as const;
        for (const [slot, choice] of slots) {
            const previous = equipped().find(item => item.slot === slot);
            const item = usable().find(entry => entry.id === choice.id);
            if (!item || (previous?.id === item.id && slot === weaponSlot && !kit.thrown)) continue;
            const before = countItems(sdk.getInventory(), item.id);
            const result = await bot.equipItem(item);
            const confirmed = equipped().some(entry => entry.id === item.id && entry.slot === slot) &&
                countItems(sdk.getInventory(), item.id) < before;
            report({ equipped: confirmed, slot, item: item.name, previous: previous?.name, message: result.message });
        }
    }

    const canUse = (items: readonly RangedItem[]) => rangedLoadouts(items, level(), blockedAmmo, allowedAmmo).length > 0;
    return { loadout, projectile, upgrade, equip, canUse };
}

