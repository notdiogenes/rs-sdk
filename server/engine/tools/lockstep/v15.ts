import { sequencePolicy, V15_AGENCY_SIZE, V15_ROLE_SIZE, V15_FOUR_SIZE, V15_INTENT_SIZE, V15_SEQUENCE_SIZE, type SequenceTrace } from './v15-sequence.js';
// One outcome-trained action scorer. No incumbent action or match seed is an input.
import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';
import type { MobileAction } from './tactics.js';
import { dagger, supplies } from './combat-loadout.js';
import { weaponStyle } from './combat-read.js';
import { items } from './combat-items.js';
import { DEEP, EDGE_Z } from './arena-map.js';

export function v15Audit() {
    return { steps: 0, choices: 0, hash: 0, adjacentSnare: 0, selectedSnare: 0, selectedAdjacentSnare: 0, counts: { attack: 0, cast: 0, eat: 0, walk: 0, wait: 0 } };
}
export type V15Audit = ReturnType<typeof v15Audit> & SequenceTrace;
// Shared context for primary orders and concurrent protection, boost and gear choices.
// The last ten coefficients score action attributes. Every coefficient is trainable.
const WIDTH = 20;
export const V15_SIZE = 14 * WIDTH + 10;
export function autonomous(config: CombatConfig, w: number[]) {
    if ((w.length !== V15_SIZE && w.length !== V15_SEQUENCE_SIZE && w.length !== V15_FOUR_SIZE && w.length !== V15_INTENT_SIZE && w.length !== V15_ROLE_SIZE && w.length !== V15_AGENCY_SIZE) || !w.every(Number.isFinite) || config.weights || config.backbone) throw Error('Invalid standalone v15');
    const { opponent, duel, map, audit } = config;
    if (config.pursuit && (duel || config.mode !== 'deathmatch' || w.length !== V15_ROLE_SIZE)) throw Error('Invalid pursuit role');
    const sequence = w.length !== V15_SIZE ? sequencePolicy(w, config.explore, audit, config.fork, config.pursuit) : undefined;
    let stopped = false,
        last = -1,
        lastMeal = -Infinity,
        impact = -Infinity,
        prev = 'wait';
    const blank = (): Orders => ({ primary: null, extras: [] });
    function step(t: number, v: CombatFrame): Orders {
        if (
            stopped ||
            !v.authorized ||
            v.dead ||
            v.hp <= 0 ||
            !Number.isInteger(opponent) ||
            opponent < 0 ||
            opponent !== v.foe.index ||
            !v.pack ||
            !v.worn ||
            !Number.isInteger(t) ||
            t < 0 ||
            (last >= 0 && t !== last + 1) ||
            !Number.isInteger(v.foeX) ||
            !Number.isInteger(v.foeZ) ||
            (duel && (!duel.inside(v.x, v.z) || !duel.inside(v.foeX!, v.foeZ!)))
        ) {
            stopped = true;
            return blank();
        }
        last = t;
        const gap = v.foe.distance,
            kit = supplies(v, v),
            rules = v.rules,
            current = v.weapon ?? -1;
        const style = v.incomingStyle ?? weaponStyle(v.foe.weapon ?? -1);
        if (v.impact || v.iceImpact) impact = t;
        const ctx = [
            1,
            config.mode === 'escape' && !duel ? 1 : -1,
            v.hp / v.maxHp,
            (v.foe.hp ?? 99) / (v.foe.maxHp || 99),
            Math.min(gap / 12, 1),
            +(gap === 1),
            +!!v.caught,
            +v.ancient,
            v.points / 99,
            Math.min(kit.healing / 80, 1),
            +(style === 'melee'),
            +(style === 'magic'),
            +(style === 'ranged'),
            +(v.overhead === 8),
            +(v.overhead === 16),
            +(v.overhead === 32),
            Math.min((t - impact) / 32, 1),
            +(prev === 'walk'),
            +(prev === 'cast'),
            (config.safety ?? 50) / 100
        ];
        const score = (row: number) => {
            let sum = 0;
            for (let i = 0; i < WIDTH; i++) sum += ctx[i]! * w[row * WIDTH + i]!;
            return sum;
        };
        const attr = (i: number) => w[14 * WIDTH + i]!;
        const out = blank();
        let best = score(0),
            equip = current,
            count = 1,
            snare = false;
        const offer = (value: number, action: NonNullable<MobileAction>, id = current) => {
            count++;
            if (value > best) {
                best = value;
                out.primary = action;
                equip = id;
            }
        };
        const menu = sequence?.(v, ctx, !!duel);
        menu?.offer(0, null, current, 0);
        const sight = map.sight(0, v.x, v.z, v.foeX!, v.foeZ!);
        const weaponValue = (id: number) => attr(0) * +(id === current) + (attr(1) * (items[id]?.[5] ?? 0)) / 100;
        if (gap >= 1 && (!v.armed || !rules.noSpecial)) {
            const melee = score(1),
                ranged = score(2);
            if (!rules.noMelee && ((gap === 1 && sight) || (!rules.noMovement && !v.caught))) {
                const ids = new Set(kit.melee);
                if (weaponStyle(current) !== 'ranged') ids.add(current);
                for (const id of ids) {
                    offer(melee + weaponValue(id), { attack: opponent }, id);
                    menu?.offer(1, { attack: opponent }, id, weaponValue(id));
                }
            }
            for (const id of kit.ranged)
                if (sight && gap <= items[id]![3]) {
                    offer(ranged + weaponValue(id), { attack: opponent }, id);
                    menu?.offer(2, { attack: opponent }, id, weaponValue(id));
                }
        }
        if (gap >= 1 && gap <= 9 && sight) {
            const magic = score(3),
                hold = score(4);
            for (const { spell, weapon } of kit.magic) {
                if (spell.freeze && rules.noMovement) continue;
                if (spell.name === 'snare' && gap === 1) snare = true;
                menu?.offer(spell.freeze ? 4 : 3, { cast: opponent, component: spell.component }, weapon, (attr(2) * spell.hit) / 30 + (attr(3) * spell.freeze) / 32 + attr(0) * +(weapon === current));
                offer((spell.freeze ? hold : magic) + (attr(2) * spell.hit) / 30 + (attr(3) * spell.freeze) / 32 + attr(0) * +(weapon === current), { cast: opponent, component: spell.component }, weapon);
            }
        }
        if (t - lastMeal >= 3 && v.hp < v.maxHp)
            for (const [eat, id] of kit.meals) {
                offer(score(5), { eat, id });
                menu?.offer(5, { eat, id }, current, 0);
            }
        if (!rules.noMovement && !v.caught) {
            const walk = score(6);
            for (const length of [1, 4, 8])
                for (let i = -1; i <= 1; i++)
                    for (let j = -1; j <= 1; j++) {
                        if (!i && !j) continue;
                        const x = v.x + i * length,
                            z = v.z + j * length;
                        // Stay inside the loaded collision map and the current match.
                        if (duel ? !duel.inside(x, z) : x < 3073 || x > 3197 || z > DEEP.z + 4 || z < (config.mode === 'escape' ? EDGE_Z - 1 : EDGE_Z)) continue;
                        const d = Math.max(Math.abs(x - v.foeX!), Math.abs(z - v.foeZ!));
                        const value = walk + attr(4) * i + attr(5) * j + (attr(6) * length) / 8 + (attr(7) * (d - gap)) / 8;
                        if ((menu || value > best) && map.walk(0, v.x, v.z, x, z)) {
                            offer(value, { walk: [x, z] });
                            menu?.offer(6, { walk: [x, z] }, current, 0, [i, j, length / 8, (d - gap) / 8]);
                        }
                    }
        }
        if (menu) {
            const selected = menu.choose();
            out.primary = selected.action;
            equip = selected.id;
        }
        const equipItem = (id: number) => {
            const item = v.pack!.find(s => s[1] === id);
            if (item && out.extras.length < 4) out.extras.push({ equip: id, slot: item[0] });
        };
        if (equip !== current) equipItem(equip);
        if (!rules.noPrayer && v.points > 0) {
            let winner = -1,
                value = 0;
            for (let p = 12; p <= 14; p++)
                if (v.prayerLevel >= 37 + 3 * (p - 12) && score(p - 5) > value) {
                    value = score(p - 5);
                    winner = p;
                }
            if (winner >= 0 && !v.active.includes(winner)) out.extras.push({ pray: winner });
            for (const p of [10, 11]) if (v.prayerLevel >= 31 + 3 * (p - 10) && !v.active.includes(p) && score(p) > 0) out.extras.push({ pray: p });
        }
        if (!rules.noSpecial && !rules.noMelee && dagger(current) && current === equip && !v.armed && (v.energy ?? 0) >= 25 && score(12) > 0 && out.extras.length < 4) out.extras.push({ special: true });
        if (!rules.noEquipment)
            for (const slot of [4, 7]) {
                const rank = (id: number) => attr(8) * (items[id]?.[6] ?? 0) + attr(9) * (items[id]?.[8] ?? 0);
                let value = rank(v.worn[slot] ?? -1),
                    id = -1;
                for (const [, item] of v.pack)
                    if (items[item]?.[0] === slot && v.canWear(item) && rank(item) + score(13) > value) {
                        value = rank(item) + score(13);
                        id = item;
                    }
                if (id >= 0) equipItem(id);
            }
        const a = out.primary;
        const key = !a ? 'wait' : 'cast' in a ? 'cast' : 'walk' in a ? 'walk' : 'attack' in a ? 'attack' : 'eat';
        if (key === 'eat') lastMeal = t;
        prev = key;
        if (audit) {
            audit.steps++;
            audit.choices += count;
            audit.counts[key]++;
            if (snare) audit.adjacentSnare++;
            if (a && 'cast' in a && a.component === 1582) {
                audit.selectedSnare++;
                if (snare) audit.selectedAdjacentSnare++;
            }
            for (const ch of JSON.stringify([t, a, out.extras])) audit.hash = (Math.imul(audit.hash, 31) + ch.charCodeAt(0)) >>> 0;
        }
        return out;
    }
    return {
        step,
        stop() {
            stopped = true;
        }
    };
}
