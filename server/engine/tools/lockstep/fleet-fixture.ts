// Run the browser controller on the same visible masks and game handlers as
// mixedFighter. Never expose private server targeting, pending damage or logout time.
import type Player from '#/engine/entity/Player.js';
import type { Model, Threat } from './assistant.js';
import { duelCombat } from './duel-combat.js';
import type { Game, Snapshot } from './duel-port.js';
import type { CombatMode, Terrain } from './full-combat.js';
import type { MobileAction, MobileView } from './tactics.js';

export function fleetFighter(mode: CombatMode, p: Player, other: Player, map: Terrain, model: Model, controller = duelCombat, duel = false, safety = 50) {
    const presence = {},
        key = other.slot + '/' + other.username;
    const cycles = [0, 0],
        foeCycles = [0];
    let current: Snapshot, session: ReturnType<typeof duelCombat> | undefined;
    let emit: (a: MobileAction) => void;
    let stopped = false;
    const stats = {
        policySafety: -1,
        confirmed: 0,
        blocked: 0,
        delayed: 0,
        rescue: 0,
        stopped: 0,
        contact: -1,
        unconfirmed: 0,
        expired: 0,
        lost: 0,
        otherStop: 0
    };
    const game: Game = {
        ingame: true,
        pvpFrame: () => current,
        pvpLine: (sight, x, z, X, Z) => (sight ? map.sight : map.walk)(0, x, z, X, Z),
        interactPlayer(slot, option) {
            if (option !== 2) throw Error('Unexpected player action');
            emit({ attack: slot });
            return { success: true };
        },
        spellOnPlayer(slot, component, approach) {
            if (approach) throw Error('Unexpected spell route');
            emit({ cast: slot, component });
            return { success: true };
        },
        walkTo(x, z, _running, via) {
            emit({ walk: [x, z], via });
            return { moved: true };
        },
        setSpecialAttack(on) {
            if (!on) throw Error('Unexpected toggle');
            emit(current.weapon === 4153 ? { special: true, maul: true } : current.weapon === 4151 ? { special: true, whip: true } : current.weapon === 1305 ? { special: true, cleave: true } : { special: true });
            return { success: true };
        },
        clickComponent(id) {
            if (id === 1771 || id === 1756 || id === 4453) emit({ rapid: id });
            else if (id >= 5609 && id <= 5623) emit({ pray: id - 5609 });
            else throw Error('Unknown component ' + id);
            return true;
        },
        clickEquipmentSlot(slot) {
            const id = current.combat!.worn[slot];
            if (id < 0 || current.pack.length >= 28) return false;
            emit({ remove: id, slot });
            return true;
        },
        useInventoryItem(slot, option) {
            const id = current.pack.find(s => s[0] === slot)![1];
            if (option === 1) emit({ eat: slot, id });
            else if (option === 2) emit({ equip: id, slot });
            else throw Error('Unknown inventory option');
            return true;
        }
    };
    return (t: number, v: MobileView, visibleFoe: Threat, facing: boolean, selfFace: number, send: (a: MobileAction) => void) => {
        if (stopped) return stats;
        const foe = { ...visibleFoe, key };
        const seen = foe.distance <= 15;
        const hits = v.hits.filter(h => h.type === 'damage_taken').map(h => h.damage);
        hits.forEach((_, i) => cycles[i]++);
        if (v.targetDamage !== undefined) foeCycles[0]++;
        const ancient = p.getVarBit(357) === 1;
        current = {
            selfFace,
            threats: seen && facing ? [foe] : [],
            nearby: seen ? [foe] : [],
            visible: new Set(seen ? [key] : []),
            cycles: cycles.slice(),
            types: [1, 1],
            hp: v.hp,
            maxHp: v.maxHp,
            prayer: v.points,
            basePrayer: p.baseLevels[5],
            active: v.active,
            weapon: v.weapon ?? -1,
            pack: v.pack as [number, number, number][],
            x: v.x,
            z: v.z,
            npc: false,
            blocked: false,
            surface: !duel,
            duel: duel ? { slot: other.slot, opponent: key, started: true, noFood: false, noPrayer: false } : undefined,
            native: p.getVar(172) === 0,
            attack: p.levels[0],
            ranged: p.levels[4],
            magic: p.levels[6],
            ancient,
            autoSpell: '',
            special: !!v.armed,
            wilderness:
                !duel && seen && (facing || session?.watchSlot === other.slot) ? { slot: other.slot, opponent: key, presence } : undefined,
            combat: {
                level: p.level,
                magicTab: p.tabs[6],
                selfSlot: p.slot,
                rules: 0,
                base: Array.from(p.baseLevels),
                quest: id => id === 440 ? Number(p.getVar(440)) : undefined,
                x: v.x,
                z: v.z,
                foeX: v.foeX!,
                foeZ: v.foeZ!,
                worn: v.worn!,
                foeHp: v.foe.hp,
                foeWorn: v.foeWorn,
                foeMax: v.foe.maxHp,
                foeDamage: [v.targetDamage ?? 0],
                foeCycles: foeCycles.slice(),
                damage: hits,
                animation: v.signals?.animation,
                impact: v.signals?.impact ?? (v.iceCaught === 24 ? 367 : v.iceCaught === 32 ? 369 : v.caught ? 179 : undefined),
                energy: v.energy ?? 0,
                rapid: p.getVar(43) === 1
            }
        };
        session ??= controller(game, model, current, mode, safety);
        stats.policySafety = session.policySafety ?? -1;
        emit = a => {
            if (a && ('attack' in a || 'cast' in a) && (duel ? session!.contact < 0 : !session!.confirmed)) stats.unconfirmed++;
            send(a);
        };
        const state = session.step(current);
        if (state.off) {
            if (state.off.startsWith('Contact expired')) stats.expired++;
            else if (state.off.startsWith('Wilderness contact lost')) stats.lost++;
            else stats.otherStop++;
            stopped = true;
            session.stop();
        }
        if (state.off === undefined && state.record?.includes('(blocked)')) stats.blocked++;
        if (stats.contact < 0 && session.contact >= 0) stats.contact = t;
        return Object.assign(stats, {
            confirmed: +session.confirmed,
            delayed: +session.delayed,
            rescue: +session.rescue,
            stopped: +stopped
        });
    };
}
