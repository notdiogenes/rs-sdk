import { iceEffect } from './ice.js';
import type Player from '#/engine/entity/Player.js';
import { PlayerInfoProt } from '#/network/rsbuf/index.js';
import { SHARK, HUMAN_DEATH, type View } from './duel.js';
import { daggerKit, type Kit } from './gear.js';
import { TRI_PRAYERS, PRAYERS, SCIMITAR, TWO_HAND, type MobileAction } from './tactics.js';
import ClientSocket from '#/server/ClientSocket.js';
import ClientGameProt from '#/network/game/client/ClientGameProt.js';

export class MemoryClient extends ClientSocket {
    remoteAddress = '127.0.0.1';
    send() {} // no network publication in this mode
    close() {
        this.state = -1;
    }
    terminate() {
        this.close();
    }
}

// Snapshot the same damage masks used by PLAYER_INFO, before entity cleanup.
// Never refresh an opponent's health from its private stat update after a meal.
export function observe(self: Player, other: Player, mobile: boolean, kit?: Kit, detailed = false) {
    const inv = self.getInventory(93)!;
    const weapons = kit ? [kit.worn[3], kit.spare] : [SCIMITAR, TWO_HAND];
    let visibleUntil = -1;
    let hp: number | null = null;
    let maxHp: number | null = null;
    let facing = -1;
    return (tick: number): View => {
        if (self.masks & PlayerInfoProt.FACE_ENTITY) facing = self.faceEntity;
        const hits: View['hits'] = [];
        if (self.masks & PlayerInfoProt.DAMAGE) hits.push({ type: 'damage_taken', damage: self.hitmarkDamage });
        if (self.masks & PlayerInfoProt.DAMAGE2) hits.push({ type: 'damage_taken', damage: self.hitmark2Damage });
        if (other.masks & (PlayerInfoProt.DAMAGE | PlayerInfoProt.DAMAGE2)) {
            hp = other.levels[3];
            maxHp = other.baseLevels[3];
            visibleUntil = tick + 20; // Lite's 400 client cycles at 20 cycles per game tick
            if (facing === 32768 + other.slot) {
                if (other.masks & PlayerInfoProt.DAMAGE)
                    hits.push({ type: 'damage_dealt', damage: other.hitmarkDamage });
                if (other.masks & PlayerInfoProt.DAMAGE2)
                    hits.push({ type: 'damage_dealt', damage: other.hitmark2Damage });
            }
        }
        const slot = mobile ? inv.items.findIndex(item => item && weapons.includes(item.id)) : -1;
        const food = [];
        for (let s = 0; s < inv.items.length; s++) if (inv.items[s]?.id === SHARK) food.push(s);
        return {
            ...(mobile
                ? {
                      ...(kit
                          ? {
                                ...(detailed || daggerKit(kit)
                                    ? {
                                          energy: Math.floor(Number(self.getVar(300)) / 10),
                                          armed: self.getVar(301) === 1
                                      }
                                    : {}),
                                worn: Array.from({ length: 14 }, (_, i) => self.invGetSlot(94, i)?.id ?? -1),
                                shield: kit.worn[5] ?? 0,
                                shieldSlot: inv.items.findIndex(item => item?.id === kit.worn[5] && !!item)
                            }
                          : {}),
                      ...(detailed ? { signals: {
                          impact: self.masks & PlayerInfoProt.SPOT_ANIM ? self.spotanimId : undefined,
                          animation: self.masks & PlayerInfoProt.ANIM ? self.animId : undefined,
                          foeAnimation: other.masks & PlayerInfoProt.ANIM ? other.animId : undefined,
                          castEffect: other.masks & PlayerInfoProt.SPOT_ANIM ? other.spotanimId : undefined
                      } } : {}),
                      x: self.x,
                      z: self.z,
                      slot,
                      spare: inv.items[slot]?.id ?? -1,
                      points: self.levels[5],
                      ...(kit?.deep && !kit.deathmatch ? { breakContact: true } : {}),
                      ...(kit?.studyLevel ? { shoved: !!(self.masks & PlayerInfoProt.SPOT_ANIM) && self.spotanimId === 254 } : {}),
                      ...(kit?.field
                          ? {
                                // The visible target can receive a delayed projectile after we
                                // stop facing it. Keep source attribution in hits unchanged.
                                ...(other.masks & (PlayerInfoProt.DAMAGE | PlayerInfoProt.DAMAGE2) ? {
                                    targetDamage: (other.masks & PlayerInfoProt.DAMAGE ? other.hitmarkDamage : 0) +
                                        (other.masks & PlayerInfoProt.DAMAGE2 ? other.hitmark2Damage : 0)
                                } : {}),
                                foeX: other.x,
                                foeZ: other.z,
                                ...(other.masks & PlayerInfoProt.ANIM && [711, 727, 1162, 1167].includes(other.animId)
                                    ? { elementalCast: true } : {}),
                                incoming: !!(other.masks & PlayerInfoProt.ANIM) && [710, 1161].includes(other.animId),
                                ...(other.masks & PlayerInfoProt.SPOT_ANIM && iceEffect(other.spotanimId)
                                    ? { iceImpact: iceEffect(other.spotanimId) } : {}),
                                ...(self.masks & PlayerInfoProt.SPOT_ANIM && iceEffect(self.spotanimId)
                                    ? { iceCaught: iceEffect(self.spotanimId) } : {}),
                                impact: !!(other.masks & PlayerInfoProt.SPOT_ANIM) && other.spotanimId === 179,
                                ...(self.masks & PlayerInfoProt.ANIM && (self.animId === 1658 || self.animId === 929)
                                    ? { swing: self.animId === 1658 ? 4151 as const : 811 as const } : {}),
                                ...(self.masks & PlayerInfoProt.ANIM && self.animId === 401 ? { staffSwing: true } : {}),
                                caught: !!(self.masks & PlayerInfoProt.SPOT_ANIM) && (self.spotanimId === 179 || !!iceEffect(self.spotanimId))
                            }
                          : {}),
                      ...(kit?.tribrid
                          ? {
                                pack: inv.items.flatMap((it, s) => (it ? [[s, it.id, it.count]] : [])),
                                foeWorn: Array.from({ length: 12 }, (_, i) => [0,1,2,3,4,5,7,9,10].includes(i) ? other.invGetSlot(94, i)?.id ?? -1 : -1),
                                overhead: other.headicons & 56
                            }
                          : {}),
                      active: (kit?.tribrid ? TRI_PRAYERS : PRAYERS).filter(n => self.getVar(83 + n) === 1)
                  }
                : {}),
            dead: self.levels[3] === 0 || (!!(self.masks & PlayerInfoProt.ANIM) && self.animId === HUMAN_DEATH),
            hp: self.levels[3],
            maxHp: self.baseLevels[3],
            weapon: self.invGetSlot(94, 3)?.id ?? null,
            food,
            foe: {
                index: other.slot,
                distance: Math.max(Math.abs(other.x - self.x), Math.abs(other.z - self.z)),
                weapon: other.invGetSlot(94, 3)?.id ?? null,
                hp: tick < visibleUntil ? hp : null,
                maxHp: tick < visibleUntil ? maxHp : null
            },
            hits
        };
    };
}

const keepAlive = Buffer.from([ClientGameProt.NO_TIMEOUT.id]);
export function bufferAction(c: ClientSocket, a: MobileAction, spear = false) {
    if (a && 'walk' in a) {
        const [x, z] = a.walk;
        c.buffer(Buffer.from([ClientGameProt.MOVE_GAMECLICK.id, 5, 1, x >> 8, x & 255, z >> 8, z & 255]));
    }
    if (a && 'rapid' in a)
        c.buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, a.rapid >> 8, a.rapid & 255]));
    if (a && ('pray' in a || 'special' in a)) {
        const button = 'special' in a ? (a.maul ? 7462 : a.whip ? 12311 : a.cleave ? 7587 : spear ? 7662 : 7562) : 5609 + a.pray;
        c.buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, button >> 8, button & 255]));
    }
    if (a && 'remove' in a)
        c.buffer(Buffer.from([ClientGameProt.INV_BUTTON1.id, a.remove >> 8, a.remove & 255, 0, a.slot, 1688 >> 8, 1688 & 255]));
    if (a && 'equip' in a)
        c.buffer(
            Buffer.from([
                ClientGameProt.OPHELD2.id,
                a.equip >> 8,
                a.equip & 255,
                0,
                a.slot,
                3214 >> 8,
                3214 & 255
            ])
        );
    if (a && 'eat' in a)
        c.buffer(
            Buffer.from([
                ClientGameProt.OPHELD1.id,
                (a.id ?? SHARK) >> 8,
                (a.id ?? SHARK) & 255,
                0,
                a.eat,
                3214 >> 8,
                3214 & 255
            ])
        );
    if (a && 'charge' in a) c.buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, 1193 >> 8, 1193 & 255]));
    if (a && 'cast' in a)
        c.buffer(
            Buffer.from([ClientGameProt.OPPLAYERT.id, 0, a.cast, a.component >> 8, a.component & 255])
        );
    const target = a && 'attack' in a ? a.attack : null;
    if (target !== null) c.buffer(Buffer.from([ClientGameProt.OPPLAYER2.id, 0, target]));
    c.buffer(keepAlive);
}
