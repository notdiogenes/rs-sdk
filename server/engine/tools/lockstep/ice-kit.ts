import type Player from '#/engine/entity/Player.js';

// Apply only to a fresh Goondelf save. Leave the other seat unchanged.
export function equipAncients(p: Player) {
    // Same equipment, two sharks, manual casts and no standard spellbook.
    p.setVarBit(358, 15);
    p.setVarBit(357, 1);
    const inventory = p.getInventory(93)!;
    inventory.items.forEach((item, slot) => {
        if (item && [554, 555, 556, 557, 561].includes(item.id)) p.invDelSlot(93, slot);
    });
    p.invAdd(93, 560, 800);
    p.invAdd(93, 555, 1200);
}

export function verifyAncients(p: Player) {
    if (p.getVarBit(357) !== 1 || p.getVarBit(358) !== 15 || p.levels[6] < 94 ||
        p.invTotal(93, 560) !== 800 || p.invTotal(93, 555) !== 1200 || p.invTotal(93, 565) !== 400)
        throw Error('Ancient spellbook or rune supply mismatch');
}
