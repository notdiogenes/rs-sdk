// Referee for the level-30 tribrid fixture. Never called by an actor.
import { createHash } from 'node:crypto';
import DbRowType from '#/cache/config/DbRowType.js';
import type Player from '#/engine/entity/Player.js';
import { ScriptOpcode } from '#/engine/script/ScriptOpcode.js';
import ScriptRunner from '#/engine/script/ScriptRunner.js';
import World from '#/engine/World.js';
import type { MobileAction, MobileView } from './tactics.js';

// The pack assigns DB rows independently of spell IDs on each fresh build.
const ordinarySpells = [
    ...['strike', 'bolt', 'blast', 'wave'].flatMap(tier => ['wind', 'water', 'earth', 'fire'].map(element => element + '_' + tier)),
    'bind', 'snare', 'entangle'
].map(name => 'magic_spell_' + name);

type Roll = {
    tick: number;
    side: number;
    style: 'melee' | 'maul' | 'whip' | 'cleave' | 'dagger' | 'ranged' | 'elemental' | 'strike' | 'flames' | 'bind' | 'wave' | 'rush' | 'burst' | 'blitz' | 'barrage';
    attack: number;
    defence: number;
    accurate: boolean;
    max: number;
    hp: number;
    protected: boolean;
    robes: boolean;
    damage?: number;
};

// Observe the two inclusive draws in pvp_hit_roll and the separate special attack
// procedure. Read bounds even on misses. Never sample or rewind the RNG.
export function combatAudit(players: Player[], side: number, compact = false) {
    const rolls: Roll[] = [];
    const commands: MobileAction[][] = [];
    const frames: number[][] = [];
    const rejected: number[] = [];
    const meals: number[][] = [];
    // Kept separate from Frame so old reports retain their column layout.
    // Only sample the candidate's first visible impact and its next 24 ticks.
    const window: number[][] = [];
    let impact: number | undefined;
    const history = createHash('sha256');
    let prefix: string | undefined;
    let tick = 0;
    let first: [number, number] | undefined;
    let error = '';
    const ops = ScriptRunner.HANDLERS;
    const random = ops[ScriptOpcode.RANDOMINC];
    const ret = ops[ScriptOpcode.RETURN];
    const draw: typeof random = s => {
        const bound = Number(s.intStack[s.isp - 1]);
        random(s);
        const name = s.script.info.scriptName;
        const value = Number(s.intStack[s.isp - 1]);
        const dagger = name === '[proc,pvp_dragon_dagger_spec_hit]';
        const cleave = name === '[label,pvp_dragon_longsword_sa]';
        const maul = name === '[label,pvp_granite_maul_sa]';
        const whip = name === '[label,pvp_abyssal_whip_sa]';
        if (dagger || cleave || maul || whip || name === '[proc,pvp_hit_roll]') {
            if (!first) {
                first = [bound, value];
                return;
            }
            const [attack, a] = first;
            first = undefined;
            const i = players.indexOf(s._activePlayer!);
            if (i < 0) {
                error = 'Unknown attacker';
                return;
            }
            const source = players[i],
                target = players[1 - i];
            const kind = dagger || cleave || maul || whip ? 0 : s.intLocals[0];
            const magic = kind === 4;
            const spell = s.frames[s.fp - 1];
            const ancient = magic && spell.script.info.scriptName === '[proc,pvp_ancient_strike]';
            // Resolve against this pack. Repacking can renumber Ancient spell rows.
            const iceName = ancient ? DbRowType.get(spell.intLocals[0])?.debugname : undefined;
            const ice = iceName === 'magic_spell_ice_rush' ? 'rush' : iceName === 'magic_spell_ice_burst' ? 'burst' :
                iceName === 'magic_spell_ice_blitz' ? 'blitz' : iceName === 'magic_spell_ice_barrage' ? 'barrage' : undefined;
            if (ancient && !ice) error = 'Unexpected ancient spell row ' + spell.intLocals[0];
            const ordinary = magic && spell.script.info.scriptName === '[proc,pvp_default_spell]';
            // pvp_default_spell receives a spell ID, then resolves its DB row into $spell_data.
            const row = ordinary ? ordinarySpells.indexOf(DbRowType.get(spell.intLocals[1])?.debugname ?? '') : -1;
            const wave = row === 15; // Fire Wave, even with a whip
            const elemental = row >= 0 && row < 15;
            const bind = ordinary && row >= 16 && row <= 18;
            // Indices 0..15 are Wind Strike through Fire Wave, then the three binds.
            const power = [2,4,6,8,9,10,11,12,13,14,15,16,17,18,19,20,0,2,5][row];
            if (ordinary && power === undefined) error = 'Unexpected ordinary spell row ' + spell.intLocals[1];
            const strike = magic && spell.script.info.scriptName === '[proc,pvp_saradomin_strike]';
            const charged = Number(source.getVar(272)) > 0 && source.invGetSlot(94, 1)?.id === (strike ? 2412 : 2414) &&
                source.invGetSlot(94, 3)?.id === (strike ? 2415 : 2417);
            const normal = Number(source.getVar(57));
            const max = ice ? ({ rush: 16, burst: 22, blitz: 26, barrage: 30 }[ice]) : magic ? (ordinary ? power : charged ? 30 : 20) : cleave ? Math.floor((normal * 125) / 100) : dagger ? Math.floor((normal * 115) / 100) : normal;
            rolls.push({
                tick,
                side: i,
                style: ice ? ice : maul ? 'maul' : whip ? 'whip' : cleave ? 'cleave' : dagger ? 'dagger' : bind ? 'bind' : elemental ? 'elemental' : wave ? 'wave' : strike ? 'strike' : magic ? 'flames' : kind === 3 ? 'ranged' : 'melee',
                attack,
                defence: bound,
                accurate: a > value,
                max,
                hp: target.levels[3],
                protected: target.getVar(83 + (magic ? 12 : kind === 3 ? 13 : 14)) === 1,
                robes: target.invGetSlot(94, 4)?.id === 4091 || target.invGetSlot(94, 4)?.id === 3387 || target.invGetSlot(94, 7)?.id === 4093
            });
        } else if (name === '[proc,pvp_melee_damage]' || name === '[proc,pvp_ranged_damage]' || name === '[proc,pvp_magic_damage]' || name === '[proc,pvp_ancient_strike]') {
            const r = rolls.at(-1);
            if (!r || r.tick !== tick || !r.accurate || r.damage !== undefined || bound !== (r.protected ? Math.floor((6 * r.max) / 10) : r.max)) {
                error = 'Unexpected PvP damage roll ' + JSON.stringify({ name, bound, r });
            } else r.damage = Math.min(value, r.hp);
        }
    };
    const heal = ops[ScriptOpcode.STAT_HEAL];
    const healed: typeof heal = s => {
        const p = players[side];
        const before = p.levels[3];
        const shark = s.activePlayer === p && s.intStack[s.isp - 3] === 3 && s.intStack[s.isp - 2] === 20;
        heal(s);
        if (shark) meals.push([tick, p.levels[3] - before]);
    };
    const returned: typeof ret = s => {
        // Whip specials take the returned (prayer-adjusted) maximum without a damage draw.
        if (s.script.info.scriptName === '[proc,pvp_melee_maxhit]') {
            const r = rolls.at(-1);
            if (r?.style === 'whip' && r.tick === tick && r.accurate && r.damage === undefined)
                r.damage = Math.min(Number(s.intStack[s.isp - 1]), r.hp);
        }
        if (s.script.info.scriptName === '[proc,pvp_freeze_allowed]' && s._activePlayer === players[side] && s.intStack[s.isp - 1] === 0) rejected.push(tick);
        ret(s);
    };
    return {
        record(t: number, views: MobileView[], actions: MobileAction[], offer?: number) {
            tick = t;
            if (compact) return;
            const v = views[side];
            const count = (id: number) => v.pack!.find(it => it[1] === id)?.[2] ?? 0;
            const gap = v.foe.distance;
            const canBind = !v.armed && (v.foe.hp ?? 0) > 0 && gap >= 1 && gap <= 9 && count(561) >= 4 && count(557) >= 5 && count(555) >= 5;
            const p = players[side];
            const ready = Number(p.getVar(58)) <= World.currentTick;
            const max = Number(p.getVar(57));
            const melee = v.weapon === 1231 || v.weapon === 4151;
            const special = gap === 1 && v.weapon === 1231 && v.energy! >= 25;
            const cap = v.armed && special ? Math.floor((max * 115) / 100) : max;
            const lethal = melee && gap === 1 && v.foe.hp !== null && v.foe.hp > 0 && v.foe.hp <= (v.overhead === 8 ? Math.floor((cap * 6) / 10) : cap);
            frames.push([+ready, +canBind, gap, v.hp, v.food.length, v.points, v.z, views[1 - side].z, +special, +lethal, v.energy!, +!!v.impact, +!!v.armed, +(v.weapon === 1231), Math.max(0, Number(p.getVar(58)) - World.currentTick)]);
            if (v.impact) impact ??= t;
            if (impact !== undefined && t <= impact + 24) {
                const foe = players[1 - side];
                const left = Math.max(0, Number(foe.getVar(42)) - World.currentTick);
                window.push([t, +ready, +(Number(foe.getVar(58)) <= World.currentTick), left, p.x, foe.x]);
            }
            if (!prefix) {
                history.update(JSON.stringify([v, canBind]));
                if (t === offer) prefix = history.digest('hex');
                else history.update(JSON.stringify(actions));
            }
            commands.push(actions);
        },
        // The private browser Arena schedules its own cycles. Observe only
        // its combat rolls between the first live frame and the terminal one.
        listen() {
            ops[ScriptOpcode.RETURN] = returned;
            ops[ScriptOpcode.RANDOMINC] = draw;
            return () => {
                ops[ScriptOpcode.RETURN] = ret;
                ops[ScriptOpcode.RANDOMINC] = random;
                return { rolls, valid: !error && !first && rolls.every(r => r.accurate === (r.damage !== undefined)) };
            };
        },
        cycle() {
            // Only the synchronous, isolated direct world. Always restore handlers.
            ops[ScriptOpcode.RANDOMINC] = draw;
            ops[ScriptOpcode.RETURN] = returned;
            ops[ScriptOpcode.STAT_HEAL] = healed;
            try {
                World.cycle();
            } finally {
                ops[ScriptOpcode.RANDOMINC] = random;
                ops[ScriptOpcode.RETURN] = ret;
                ops[ScriptOpcode.STAT_HEAL] = heal;
            }
            if (error || first) throw Error(error || 'Unpaired accuracy roll');
        },
        finish() {
            // Bind has no maxhit. pvp_spell_success returns before the damage RNG.
            const invalid = rolls.find(r => (r.accurate && !(r.style === 'bind' && r.max === 0)) !== (r.damage !== undefined));
            if ((!compact && !rolls.length) || invalid) throw Error('Missing combat rolls ' + JSON.stringify(invalid));
            return { rolls, frames, commands, prefix, rejected, meals, window };
        }
    };
}
