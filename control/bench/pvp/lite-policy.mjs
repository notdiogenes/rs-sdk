import { ClientProt } from '../../../server/webclient/src/io/ClientProt.ts';
import { SHARK, HUMAN_DEATH } from '../../../server/engine/tools/lockstep/duel.ts';
import { TRI_PRAYERS, PRAYERS, SCIMITAR, TWO_HAND } from '../../../server/engine/tools/lockstep/tactics.ts';
function spareWeapon(inventory, kit) {
    const item = inventory.find(it => it.id === (kit?.worn[3] ?? SCIMITAR) || it.id === (kit?.spare ?? TWO_HAND));
    return { slot: item?.slot ?? -1, spare: item?.id ?? -1 };
}

// Lite retains spot graphics across frames. Publish just the leading edge,
// as the direct observer does on the PLAYER_INFO update.
const last = new WeakMap();
function impacts(kit, player, foe) {
    const prev = last.get(kit);
    last.set(kit, [player.spotanimId, foe.spotanimId, foe.animId, player.animId]);
    return { foeX: foe.x, foeZ: foe.z,
        ...([1658, 929].includes(player.animId) && prev?.[3] !== player.animId
            ? { swing: player.animId === 1658 ? 4151 : 811 } : {}),
        ...(player.animId === 401 && prev?.[3] !== 401 ? { staffSwing: true } : {}),
        ...([711, 727, 1162, 1167].includes(foe.animId) && prev?.[2] !== foe.animId ? { elementalCast: true } : {}),
        incoming: [710, 1161].includes(foe.animId) && prev?.[2] !== foe.animId,
        impact: foe.spotanimId === 179 && prev?.[1] !== 179,
        caught: player.spotanimId === 179 && prev?.[0] !== 179 };
}
export function policyView(
    { player, foe, equipment, inventory, combatEvents, prayers, energy, armed },
    current,
    mobile,
    kit
) {
    return {
        ...(mobile
            ? {
                  x: player.worldX,
                  z: player.worldZ,
                  ...spareWeapon(inventory, kit),
                  ...(kit
                      ? {
                            ...(energy === undefined ? {} : { energy, armed }),
                            worn: Array.from({ length: 14 }, (_, slot) => equipment.find(it => it.slot === slot)?.id ?? -1),
                            shield: kit.worn[5] ?? 0,
                            shieldSlot: inventory.find(it => it.id === kit.worn[5])?.slot ?? -1
                        }
                      : {}),
                  points: prayers.prayerPoints,
                  ...(kit?.deep && !kit.deathmatch ? { breakContact: true } : {}),
                  ...(kit?.field ? impacts(kit, player, foe) : {}),
                  ...(kit?.tribrid ? {
                      pack: inventory.map(it => [it.slot, it.id, it.count]),
                      overhead: foe.headicons & 56
                  } : {}),
                  active: (kit?.tribrid ? TRI_PRAYERS : PRAYERS).filter(n => prayers.activePrayers[n])
              }
            : {}),
        dead: player.isDead || player.animId === HUMAN_DEATH,
        hp: player.hp,
        maxHp: player.maxHp,
        weapon: equipment.find(e => e.slot === 3)?.id ?? null,
        food: inventory.filter(item => item.id === SHARK).map(item => item.slot),
        foe: { index: foe.index, distance: foe.distance, weapon: foe.weaponId, hp: foe.hp, maxHp: foe.maxHp },
        hits: combatEvents.filter(e => e.tick === current).map(({ type, damage }) => ({ type, damage }))
    };
}
export function dispatch(client, obs, a, plan) {
    if (!a) return null;
    if ('special' in a) return { ...a, result: client.setSpecialAttack(true) };
    if ('walk' in a && plan?.chase) {
        // Match the packaged Arena's single waypoint in duel-client.bufferAction.
        // The normal Lite pathfinder can choose a different first step on a diagonal.
        client.writeOpcode(ClientProt.MOVE_GAMECLICK);
        client.out.p1(5);
        client.out.p1(1);
        client.out.p2(a.walk[0]);
        client.out.p2(a.walk[1]);
        // The packet was queued. mobile_compare checks movement on the next frame.
        return { ...a, result: { success: true } };
    }
    if ('walk' in a) return { walk: a.walk, result: { success: client.walkTo(...a.walk, true).moved } };
    if ('pray' in a) return { pray: a.pray, result: { success: client.clickComponent(5609 + a.pray) } };
    if ('equip' in a) {
        const item = obs.inventory.find(it => it.slot === a.slot);
        if (
            item?.id !== a.equip ||
            !item.optionsWithIndex.some(op => op.opIndex === 2 && ['Wield', 'Wear'].includes(op.text))
        )
            throw Error('Missing gear action');
        return { ...a, result: { success: client.useInventoryItem(a.slot, 2) } };
    }
    if ('charge' in a) return { ...a, result: { success: client.clickComponent(1193) } };
    if ('cast' in a) return { ...a, result: client.spellOnPlayer(a.cast, a.component, false) };
    if ('attack' in a) return { target: a.attack, option: 2, result: client.interactPlayer(a.attack, 2, false) };
    const item = obs.inventory.find(item => item.slot === a.eat);
    if (!item?.optionsWithIndex.some(op => op.text === 'Eat' && op.opIndex === 1)) throw Error('Missing Eat');
    return { slot: a.eat, option: 1, result: { success: client.useInventoryItem(a.eat, 1) } };
}
