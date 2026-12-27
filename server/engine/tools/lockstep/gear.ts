// Worn items indexed by equipment slot and one inventory switch.
export type Kit = { worn: Record<number, number>; spare: number; tribrid?: boolean };
export function daggerKit(kit?: Kit) {
    return kit?.spare === 1231 || kit?.worn[3] === 1231;
}
export type Pair = [Kit, Kit];

export function saveName(side: number, kit: Kit) {
    const ids = Object.entries(kit.worn)
        .flatMap(([k, v]) => [Number(k), v])
        .concat(kit.spare);
    if (!ids.every(n => Number.isSafeInteger(n) && n >= 0) || !kit.worn[3] || !kit.spare)
        throw Error('Invalid equipment');
    return (kit.tribrid ? 'tri-' : 'kit-') + side + '-' + ids.join('-') + '.sav';
}

// Rune darts leave the book equipped. Supply Charge and 197 Flames casts.
export const triInventory = [
    { id: 811, count: 500 },
    { id: 2417, count: 1 },
    { id: 4091, count: 1 },
    { id: 4093, count: 1 },
    { id: 554, count: 800 },
    { id: 565, count: 400 },
    { id: 556, count: 200 }
];
