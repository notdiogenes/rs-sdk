// Inference only. Keep feature and tie order aligned with the frozen Referee.
import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';
import type { Spell } from './combat-loadout.js';
import { equipment } from './equipment-data.js';
import { supplies, dagger } from './combat-loadout.js';
import { items } from './combat-items.js';
import { weaponStyle } from './combat-read.js';

type Node = { id: number } | { split: [number, number, Node, Node] };
type Head = { w: number[]; intent?: boolean };
export type Selector = { tree: Node; heads: (Head | null)[] };

export function openingHead(model: Selector, v: CombatFrame, duel: boolean) {
    const all = [...v.worn!, ...v.pack!.filter(r => r[2] > 0).map(r => r[1])].filter(id => id > 0);
    const kinds = all.filter(id => equipment[id]?.[0] === 3).map(weaponStyle);
    const stock = [
        +duel,
        +!!v.ancient,
        v.worn!.filter(id => id > 0).length,
        ...['melee', 'ranged', 'magic'].map(style => kinds.filter(k => k === style).length),
        v.food.length
    ];
    let node = model.tree;
    while ('split' in node) {
        const [feature, threshold, left, right]: [number, number, Node, Node] = node.split;
        node = stock[feature] <= threshold ? left : right;
    }
    return node.id;
}

// One closure per fight. A null leaf preserves every inherited order.
export function deathmatchSelector(model: Selector): NonNullable<CombatConfig['selectOrder']> {
    let selected: Head | null | undefined;
    return (v, o, config) => {
        if (config.mode !== 'deathmatch' || !v.worn || !v.pack) return o;
        if (selected === undefined) selected = model.heads[openingHead(model, v, !!config.duel)];
        if (!selected) return o;
        return score(selected, v, o, config);
    };
}
function score(policy: Head, v: CombatFrame, o: Orders, config: CombatConfig) {
    const a = o.primary,
        held = v.weapon ?? -1;
    if (
        (a && !('attack' in a || 'cast' in a || 'walk' in a)) ||
        v.dead ||
        !v.authorized ||
        v.armed ||
        v.rules.noEquipment ||
        o.extras.some(e => e && !('equip' in e || 'pray' in e || 'special' in e || 'rapid' in e))
    )
        return o;
    const gap = v.foe.distance;
    if (gap < 1 || gap > 9 || !config.map.sight(0, v.x, v.z, v.foeX!, v.foeZ!)) return o;
    const kit = supplies(v, v);
    const swap = o.extras.find(e => e && 'equip' in e && equipment[e.equip]?.[0] === 3);
    const draft = swap && 'equip' in swap ? swap.equip : held;
    const orig = o.extras.some(e => e && 'special' in e);
    const spell = kit.magic.find(x => a && 'cast' in a && x.spell.component === a.component)?.spell;
    if (a && 'cast' in a && !spell) return o;
    const state = [
        1,
        +(gap === 1),
        +((v.freezeLeft ?? 0) > 0),
        +(v.overhead === 8),
        +(v.overhead === 16),
        +(v.overhead === 32),
        +v.ancient,
        v.hp / v.maxHp,
        (v.foe.hp ?? 99) / Math.max(1, v.foe.maxHp ?? 99),
        (v.energy ?? 0) / 100,
        +!!config.duel
    ];
    function row(id: number, magic: Spell | null | undefined, special: boolean, keep: boolean, orders: Orders) {
        const style = magic ? 'magic' : weaponStyle(id);
        const d = items[id],
            s = equipment[id]?.[5] ?? [];
        const x = [
            +keep,
            +(id === held),
            +(style === 'melee'),
            +(style === 'ranged'),
            +!!magic,
            +((magic?.freeze ?? 0) > 0),
            (magic?.hit ?? 0) / 30,
            +special,
            +(id === 1305 || dagger(id)),
            (d?.[2] ?? 0) / 5,
            (d?.[5] ?? 0) / 150,
            (s[3] ?? 0) / 80,
            (s[4] ?? 0) / 15,
            (s[5] ?? 0) / 60,
            +!!equipment[id]?.[4][0]
        ];
        return { id, component: magic?.component ?? 0, special, x, orders };
    }
    const passive = !a || 'walk' in a;
    if (passive && !policy.intent) return o;
    const choices = [row(draft, spell, orig, true, o)];
    if (passive) {
        choices[0].id = -2;
        choices[0].x = choices[0].x.map((x, i) => +(i === 0));
    }
    function add(id: number, magic: Spell | null = null, special = false) {
        if (choices.some(c => c.id === id && c.component === (magic?.component ?? 0) && c.special === special)) return;
        const extras = o.extras.filter(e => e && ('pray' in e || ('equip' in e && equipment[e.equip]?.[0] !== 3)));
        if (id !== held) {
            const item = v.pack!.find(([, k, n]) => k === id && n > 0);
            if (!item || !v.canWear(id)) return;
            extras.push({ equip: id, slot: item[0] });
        }
        if (special) extras.push(id === 1305 ? { special: true, cleave: true } : { special: true });
        if (extras.length > 4) return;
        choices.push(
            row(id, magic, special, false, {
                extras,
                primary: magic ? { cast: config.opponent, component: magic.component } : { attack: config.opponent }
            })
        );
    }
    if (gap === 1 || (config.duel && policy.intent && !v.rules.noMovement))
        for (const id of kit.melee) {
            add(id);
            if (gap === 1 && id === held && !v.rules.noSpecial && (v.energy ?? 0) >= 25 && (id === 1305 || dagger(id))) add(id, null, true);
        }
    for (const id of kit.ranged) if (gap <= Math.max(1, items[id][3])) add(id);
    for (const cast of kit.magic) add(cast.weapon, cast.spell);
    if (choices.length < 2) return o;
    if (config.duel && policy.intent) state.push(+passive, +((a && 'walk' in a) || false), gap / 9);
    const features = (c: (typeof choices)[number]) => state.flatMap(z => c.x.map(y => y * z));
    let best = 0,
        high = -Infinity;
    if (policy.w)
        for (let i = 0; i < choices.length; i++) {
            const value = features(choices[i]).reduce((s, x, k) => s + x * policy.w[k], 0);
            if (value > high) {
                high = value;
                best = i;
            }
        }
    return choices[best].orders;
}
