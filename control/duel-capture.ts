import type { DuelCapture, Snapshot } from '../server/engine/tools/lockstep/duel-port';

export const versions = {
    stride: 'v15', guided: 'v15.1', loadout: 'v15.2', switches: 'v15.3',
    v16: 'v16', v161: 'v16.1', v164: 'v16.4', v165: 'v16.5', 'break-contact': 'v14'
} as const;
export type BrowserModel = keyof typeof versions;
export function browserModel(id: string): BrowserModel {
    return Object.hasOwn(versions, id) ? id as BrowserModel : 'stride';
}
export const maxFrames = 6000;
export const partBytes = 4000;
export const maxParts = 512;

type Result = Parameters<DuelCapture['result']>[0] | 'unknown';
type Role = 'escape' | 'deathmatch' | 'pursuit';
type Settings = { mode: string; model: string; safety: number; policy?: Role };
type Frame = ReturnType<typeof observe> & {
    orders: { action: Parameters<DuelCapture['order']>[0]; result: string; reason?: string }[];
    manual: [string, ...number[]][];
    record?: string;
    readout?: string;
};
export type Duel = {
    id: string; start: number; player: string; opponent: string; revision: string;
    wilderness?: true;
    result: Result; gaps: number; truncated: boolean; frames: Frame[];
};

// Only copy combat fields. Snapshot may also contain bystanders, functions and live entities.
function observe(v: Snapshot, tick: number, elapsed: number, settings: Settings) {
    const c = v.combat!;
    const target = v.duel ?? v.wilderness!;
    const foe = v.nearby?.find(p => p.key === target.opponent);
    return {
        tick, elapsed, ...settings, rules: c.rules, blocked: v.blocked, npc: v.npc,
        self: {
            slot: c.selfSlot, x: c.x, z: c.z, level: c.level, face: v.selfFace, hp: v.hp, maxHp: v.maxHp,
            prayer: v.prayer, basePrayer: v.basePrayer, active: v.active, base: c.base, effective: c.effective,
            attack: v.attack, ranged: v.ranged, magic: v.magic, ancient: v.ancient, magicTab: c.magicTab,
            autocast: !!v.autoSpell, native: v.native, rapid: c.rapid, energy: c.energy, special: v.special,
            weapon: v.weapon, worn: c.worn, pack: v.pack, quest440: c.quest?.(440) ?? null,
            animation: c.animation, impact: c.impact, effect: v.effect, cycles: v.cycles, types: v.types, damage: c.damage
        },
        foe: {
            slot: target.slot, x: c.foeX, z: c.foeZ, hp: c.foeHp, maxHp: c.foeMax,
            targeting: v.threats.some(t => t.key === target.opponent), weapon: foe?.weapon,
            worn: c.foeWorn, overhead: foe?.overhead, animation: foe?.animation,
            castEffect: foe?.castEffect, projectile: foe?.projectile, distance: foe?.distance,
            cycles: c.foeCycles, types: c.foeTypes, damage: c.foeDamage
        }
    };
}

// Exact server messages from skill_combat/scripts/pvp/pvp_combat.rs2.
// Never store game chat or infer a win from a vanished opponent.
function victory(message: string, name: string) {
    return [
        `You have defeated ${name}.`, `${name} was no match for you.`,
        `With a crushing blow you finish ${name}.`, `Can anyone defeat you? Certainly not ${name}.`,
        `${name} regrets the day they met you in combat.`, `It's all over for ${name}.`,
        `${name} didn't stand a chance against you.`, `A humiliating defeat for ${name}.`,
        `${name} falls before your might.`, `${name} has won a free ticket to Lumbridge.`,
        `You were clearly a better fighter than ${name}.`
    ].some(line => line.toLowerCase() === message.toLowerCase());
}

export function duelCapture(player: string, revision: string, save: (fight: Duel) => void,
    status: (message: string) => void = () => {}): DuelCapture {
    let settings = { mode: 'manual', model: '', safety: 50 };
    let duel: Duel | undefined;
    let current: Frame | undefined;
    let key = '', missing = 0, index = 0, openingGaps = 0;
    let ended = false;
    let fieldTarget: Snapshot['wilderness'];
    let selected = false;
    let released = false;
    let previous: Snapshot | null = null;
    let policy: Role | undefined;
    let idle = 0;
    function finish() {
        const completed = duel;
        duel = current = undefined;
        ended = !completed?.wilderness;
        fieldTarget = undefined;
        selected = released = false;
        previous = null;
        idle = missing = 0;
        if (completed?.frames.length) save(completed);
    }
    function append(v: Snapshot, options: Settings) {
        if (!duel) return;
        if (missing) { duel.gaps += missing; index += missing; missing = 0; }
        if (duel.frames.length >= maxFrames) { duel.truncated = true; return; }
        current = { ...observe(v, index++, Math.max(0, Date.now() - duel.start), options), manual: [], orders: [] };
        duel.frames.push(current);
    }
    function field(v: Snapshot | null, before?: number[], manualStart = false) {
        const prior = previous;
        previous = v;
        const target = v?.wilderness;
        const c = v?.combat;
        if (!v || !target || !c || !target.opponent || target.slot === c.selfSlot) {
            // Leave time for the server's delayed death and kill messages.
            if (duel && ++missing >= 8) finish();
            return;
        }
        const same = prior?.wilderness?.presence === target.presence && prior?.wilderness?.opponent === target.opponent;
        const incoming = before ?? prior?.cycles;
        const hit = incoming && v.cycles.some((n, i) => n > (incoming[i] ?? 0) && (v.types[i] === 0 || v.types[i] === 1));
        const dealt = same && c.foeCycles.some((n, i) => n > (prior?.combat?.foeCycles[i] ?? 0) &&
            (c.foeTypes?.[i] === 0 || c.foeTypes?.[i] === 1));
        const attacking = v.selfFace === 32768 + target.slot;
        const threatened = v.threats.length === 1 && v.threats[0]!.key === target.opponent;
        const ambiguous = v.npc || (!selected && !manualStart && v.threats.some(t => t.key !== target.opponent));
        if (fieldTarget && (fieldTarget.presence !== target.presence || key !== target.opponent ||
            fieldTarget.slot !== target.slot || ambiguous)) {
            if (!released) duel!.gaps++;
            finish();
        }
        if (!duel) {
            if (ambiguous || !(manualStart || (hit && threatened) || (dealt && attacking))) return;
            key = target.opponent;
            fieldTarget = target;
            released = false;
            const start = Date.now();
            index = idle = missing = 0;
            duel = { id: start + '-' + crypto.randomUUID(), start, player, revision, wilderness: true,
                opponent: key.slice(key.indexOf('/') + 1), frames: [], gaps: 0, truncated: false, result: 'unknown' };
            status('Recording Wilderness fight');
        }
        if (hit || dealt) idle = 0;
        else if (++idle >= 18) return finish();
        // The selector names the Duel policy. Record the controller actually used in the field.
        const model = settings.model === 'v16.4' || (settings.model === 'v16.5' && policy === 'escape')
            ? 'v15' : settings.model;
        append(v, { ...settings, model, policy });
    }
    return {
        get active() { return !!duel || ended; },
        // Keep the previous result eligible for a delayed kill message until the next fight.
        releaseTarget() { released = true; selected = false; },
        get watchSlot() { return released ? undefined : fieldTarget?.slot; },
        settings(mode, model, safety, role) {
            settings = { mode, model: mode === 'full' ? versions[browserModel(model)] : '', safety };
            policy = mode === 'full' || mode === 'retaliate' ? role ?? 'escape' : undefined;
        },
        message(message) {
            if (duel?.wilderness && victory(message, duel.opponent)) {
                duel.result = 'victory';
                finish();
            }
        },
        tick(v, before) {
            current = undefined;
            if (duel?.wilderness && v?.duel) finish();
            if (!v?.duel && (!duel || duel.wilderness)) {
                ended = false;
                openingGaps = 0;
                return field(v, before);
            }
            previous = null;
            // Result packets and the hint reset may straddle a PLAYER_INFO boundary.
            if (!v?.duel?.started) {
                ended = false;
                openingGaps = 0;
                if (duel && (duel.result !== 'unknown' || ++missing >= 5)) finish();
                return;
            }
            if (ended) return;
            const d = v.duel;
            if (duel && d.opponent && d.opponent !== key) {
                duel.gaps++;
                finish();
                return;
            }
            if (!d.opponent || !v.combat) {
                if (duel) { duel.gaps++; index++; }
                else openingGaps++;
                return;
            }
            if (!duel) {
                key = d.opponent;
                const start = Date.now();
                index = openingGaps;
                missing = 0;
                duel = { id: start + '-' + crypto.randomUUID(), start, player, revision,
                    opponent: key.slice(key.indexOf('/') + 1), frames: [], gaps: openingGaps, truncated: false, result: 'unknown' };
                status('Recording in-game duel');
            }
            if (v.combat.rules !== duel.frames[0]?.rules && duel.frames.length) {
                duel.gaps++;
                finish();
                return;
            }
            append(v, settings);
        },
        result(kind) {
            if (!duel || (duel.wilderness && kind !== 'death' && kind !== 'disconnect')) return;
            if (duel.result === 'unknown') duel.result = kind;
            // Game result messages follow the last combat update. Never sample restored lobby stats.
            finish();
        },
        selectTarget(v, component) {
            const target = v.wilderness;
            if (!target || !v.combat || v.duel || (duel && !duel.wilderness)) return;
            if (duel && (released || fieldTarget?.presence !== target.presence || key !== target.opponent)) finish();
            idle = 0;
            if (!current) field(v, undefined, true);
            if (!fieldTarget) return;
            selected = true;
            if (component === undefined) this.manual('fight', target.slot);
            else this.manual('cast', target.slot, component);
        },
        manual(kind, ...args) {
            if (!current || !duel) return;
            if (current.manual.length >= 64) { duel.truncated = true; return; }
            current.manual.push([kind, ...args]);
        },
        decision(record, readout) {
            if (current) { current.record = record; current.readout = readout; }
        },
        order(action, result, reason) { current?.orders.push({ action, result, reason }); }
    };
}
