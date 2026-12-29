// Shared by the browser and local lockstep. Only visible opponent cues belong here.
import data from './combat-data.js';
import type { Reading, Threat } from './assistant.js';

export type Style = 'magic' | 'ranged' | 'melee';
export const protection = { magic: 12, ranged: 13, melee: 14 } as const;
type Spell = { name: string; level: number; runes: number[][]; menus: string[]; area: boolean };
const spells = new Map<string, Spell>(Object.entries(data.spells));
const weapons = data.weapons as Record<number, string[]>;
const free = data.free as Record<number, number[]>;
const animations = data.animations as Record<number, string>;
const projectiles = data.projectiles as Record<number, string>;
const casting = data.casting as Record<number, string>;

export function weaponStyle(id: number) {
    return weapons[id]?.[0] as Style | undefined;
}

export function meleeLoadout(id: number) {
    // Keep skilling tools on their trained Escape route.
    return weaponStyle(id) === 'melee' && !data.tools.includes(id);
}

export function autocastProblem(v: Pick<Reading, 'autoSpell' | 'weapon' | 'ancient' | 'magic' | 'pack'>) {
    if (!v.autoSpell) return;
    const name = v.autoSpell.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^air /, 'wind ');
    const spell = spells.get(name);
    if (!spell) return 'Unknown autocast';
    if (spell.area) return 'Area autocast · choose a single-target spell';
    if (!spell.menus.length) return spell.name + ' needs manual casting';
    const ancient = v.weapon === data.ancientStaff;
    const menu = ancient ? 'zaros_staff_spells' : v.weapon === data.slayerStaff ? 'slayer_staff_spells' : 'staff_spells';
    if (weaponStyle(v.weapon) !== 'magic' || ancient !== v.ancient || !spell.menus.includes(menu))
        return 'Check staff and spellbook for ' + spell.name;
    if (v.magic < spell.level) return spell.name + ' needs ' + spell.level + ' Magic';
    for (const [id, need] of spell.runes) {
        if (id === undefined || need === undefined) return 'Check spell requirements';
        if (free[v.weapon]?.includes(id)) continue;
        const count = v.pack.reduce((total, [, item, n]) => total + (item === id ? n : 0), 0);
        if (count < need) return 'Check runes for ' + spell.name;
    }
}

export type Evidence = { style: Style; source: string };
export function attackCue(foe: Threat): Evidence | undefined {
    const cast = casting[foe.castEffect ?? -1];
    if (cast) return { style: 'magic', source: cast + ' cast' };
    const anim = animations[foe.animation ?? -1] as Style | undefined;
    if (anim) return { style: anim, source: 'attack animation' };
    const shot = projectiles[foe.projectile ?? -1] as Style | undefined;
    if (shot) return { style: shot, source: 'incoming projectile' };
}

export function equippedCue(foe: Threat): Evidence | undefined {
    const style = weaponStyle(foe.weapon);
    if (style) return { style, source: weapons[foe.weapon]![1]! + ' equipped' };
}
