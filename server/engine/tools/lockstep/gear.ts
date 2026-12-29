import { DEEP, EDGE_START } from './arena-map.js';

// Worn items indexed by equipment slot and one inventory switch.
export type Kit = {
    worn: Record<number, number>;
    spare: number;
    tribrid?: boolean;
    deep?: boolean;
    studyLevel?: 1 | 22 | 30;
    midReplay?: boolean;
    goondelf?: boolean;
    field?: boolean;
    deathmatch?: boolean;
};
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
    return (
        (kit.midReplay ? 'replay22-' : kit.studyLevel ? 'study-' + kit.studyLevel + '-' : '') +
        (kit.goondelf ? 'sara-' : '') +
        (kit.deep ? 'deep-' : '') +
        (kit.field ? 'field-' : '') +
        (kit.tribrid ? 'tri-' : 'kit-') +
        side +
        '-' +
        ids.join('-') +
        '.sav'
    );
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

export const MID_START = { x: 3099, z: 3689 };

export function spawn(kit: Kit | undefined, side: number) {
    const start = (kit?.midReplay || kit?.studyLevel === 22) ? MID_START : kit?.deep ? DEEP : EDGE_START;
    return { x: start.x + 3 * side, z: start.z };
}

export function supplies(kit: Kit) {
    // The sole spare weapon, Saradomin staff, occupies inventory slot 2.
    if (kit.goondelf) return [
        { id: 3387, count: 1 }, { id: 4093, count: 1 },
        { id: 554, count: 800 }, { id: 565, count: 400 }, { id: 556, count: 800 },
        { id: 561, count: 200 }, { id: 555, count: 250 }, { id: 557, count: 250 }
    ];
    const base = kit.field
        ? [...triInventory, { id: 561, count: 200 }, { id: 555, count: 250 }, { id: 557, count: 250 }]
        : triInventory;
    return kit.studyLevel ? [...base, { id: 1249, count: 1 }] : base;
}
