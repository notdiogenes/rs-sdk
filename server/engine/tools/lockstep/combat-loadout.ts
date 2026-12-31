import { fits } from './loadout.js';
import data from './combat-data.js';
import { items, spells } from './combat-items.js';
import { food } from './assistant.js';
import { weaponStyle, type Style } from './combat-read.js';
import type { MobileView } from './tactics.js';

export type Limits = {
    noMagic?: boolean;
    noRanged?: boolean;
    noMelee?: boolean;
    noFood?: boolean;
    noPrayer?: boolean;
    noMovement?: boolean;
    noSpecial?: boolean;
    noEquipment?: boolean;
    noWeapons?: boolean;
    noArmour?: boolean;
    noJewelry?: boolean;
};
export type Capabilities = {
    ancient: boolean;
    magic: number;
    prayerLevel: number;
    allowArea: boolean;
    loadout?: boolean;
    canWear: (id: number) => boolean;
    rapid?: boolean;
    rules: Limits;
    // Only supply this when inventory information is explicitly available.
    opponentHealing?: number;
};
export type Option = 'reversal' | 'contact' | 'distance' | 'control' | 'burst';
export type Family = 'melee' | 'ranged' | 'standard' | 'ancient' | 'hybrid' | 'bare';
export type Table = Record<Family, Option>;
export type Spell = (typeof spells)[number];
const costs = data.spells as Record<string, { level: number; runes: number[][]; area: boolean }>;
const free = data.free as Record<number, number[]>;
export const dagger = (id: number) => [1215, 1231].includes(id);

export function supplies(v: MobileView, cap: Capabilities) {
    const pack = v.pack!,
        worn = v.worn!,
        current = v.weapon ?? -1;
    const count = new Map<number, number>();
    for (const [, id, n] of pack) count.set(id, (count.get(id) ?? 0) + n);
    const rules = cap.rules;
    const available = [
        current,
        ...pack
            .map(s => s[1])
            .filter(
                id =>
                    items[id]?.[0] === 3 &&
                    !rules.noEquipment &&
                    cap.canWear(id) &&
                    !(items[id][9] && worn[5] >= 0 && pack.length >= 28)
            )
    ];
    const rank = (index: number) => (a: number, b: number) => (items[b][index] as number) - (items[a][index] as number);
    const by = (style: Style, index: number) => available.filter(id => items[id] && weaponStyle(id) === style).sort(rank(index));
    const melee = rules.noMelee ? [] : by('melee', 5);
    const staff = by('magic', 6);
    const ranged = rules.noRanged
        ? []
        : by('ranged', 7).filter(id => {
              const [, category, , , level] = items[id];
              const ammo = worn[13];
              if (category !== 'bow' && category !== 'crossbow') return true;
              if (data.weapons[id as keyof typeof data.weapons]?.[1].startsWith('Crystal bow')) return true;
              if (cap.loadout) return fits(id, ammo) || pack.some(([, k]) => fits(id, k) && cap.canWear(k));
              const row = items[ammo];
              if (!row || row[0] !== 13 || row[4] > level) return false;
              if (category === 'crossbow') return row[1] === 'bolts' && (ammo === 4740) === (id === 4734);
              return row[1] === (id === 2883 ? 'ogre_arrows' : 'arrows');
          });

    const magic: { spell: Spell; weapon: number }[] = [];
    if (!rules.noMagic)
        for (const spell of spells) {
            const def = costs[spell.name];
            if (spell.ancient !== cap.ancient || !def || cap.magic < def.level || (def.area && !cap.allowArea)) continue;
            // A Standard hold is illegal during immunity or in a stationary duel.
            // Ancient ice may still deal damage. Apply the same filter to residual switches.
            if (v.freezeLeft !== undefined && !spell.ancient && spell.freeze && (rules.noMovement || v.freezeLeft >= -5)) continue;
            const weapon = [...staff, current].find(id =>
                def.runes.every(([r, n]) => free[id]?.includes(r) || (count.get(r) ?? 0) >= n)
            );
            if (weapon !== undefined) magic.push({ spell, weapon });
        }
    magic.sort((a, b) => b.spell.hit - a.spell.hit || b.spell.freeze - a.spell.freeze);
    const meals = rules.noFood ? [] : pack.filter(s => food.has(s[1])).sort((a, b) => food.get(b[1])! - food.get(a[1])!);
    const healing = meals.reduce((s, [, id, n]) => s + food.get(id)! * n, 0);
    const family: Family =
        ranged.length && (melee.length || magic.length)
            ? 'hybrid'
            : magic.length
              ? cap.ancient
                  ? 'ancient'
                  : 'standard'
              : ranged.length
                ? 'ranged'
                : melee.length
                  ? 'melee'
                  : 'bare';
    return { melee, ranged, staff, magic, healing, meals, family };
}
