// Worn items indexed by equipment slot and one inventory switch.
export type Kit = { worn: Record<number, number>; spare: number };
export function daggerKit(kit?: Kit) {
    return kit?.spare === 1231 || kit?.worn[3] === 1231;
}
export type Pair = [Kit, Kit];

export function saveName(side: number, kit: Kit) {
    const ids = Object.entries(kit.worn)
        .flatMap(([k, v]) => [Number(k), v])
        .concat(kit.spare);
    if (!ids.every(n => Number.isSafeInteger(n) && n >= 0) || !kit.worn[3] || !kit.spare) throw Error('Invalid equipment');
    return 'kit-' + side + '-' + ids.join('-') + '.sav';
}
